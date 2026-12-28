# Architecture

One server process serves the web application, the API and the live connections. PostgreSQL stores
everything except uploaded files, which are in a folder or, if the host has no lasting disk, in the
database too.

```mermaid
flowchart LR
    browser["Browser<br>Angular application"]
    subgraph server["ASP.NET Core"]
        api["API<br>/api"]
        hub["SignalR hub<br>/hubs/chat"]
    end
    db[("PostgreSQL")]
    files[("Upload folder")]

    browser -- "changes and queries" --> api
    hub -- "events" --> browser
    api -- "announces changes" --> hub
    api --> db
    api --> files
```

Every change goes through the API, and the hub only announces it. This way there is one place for
validation, permissions and errors, and a change works the same without a live connection. The only
thing that clients send through the hub is that somebody is typing, which is not worth storing.

## Backend

Dependencies point inwards:

```mermaid
flowchart LR
    Api --> Infrastructure --> Application --> Domain
    Api --> Application
```

| Project            | Contains                                                                         |
| ------------------ | -------------------------------------------------------------------------------- |
| **Domain**         | Entities that protect their own rules, such as "a group always has an owner"     |
| **Application**    | Interfaces, requests with their validators, responses and errors of each feature |
| **Infrastructure** | Implements them with Entity Framework Core, Identity and the file system         |
| **Api**            | Turns HTTP into calls of these interfaces, and results into responses            |

The services use the `DbContext` directly. Repositories around it would only hide the queries, and
those are where the interesting decisions are. That is also why the API is tested against a real
PostgreSQL instead of a replacement.

Expected failures are values (`Result`) and not exceptions. The API answers them with problem details
(RFC 9457) that have a stable `code`, such as `conversations.blocked`. The frontend translates the
code, so the server never has to know the language of the user.

## Messages

### Order

Clocks cannot order messages reliably. Each conversation therefore numbers its messages 1, 2, 3 and
so on. Sending locks the row of the conversation, so simultaneous messages wait for each other and
there are neither gaps nor duplicates. Other conversations are not affected.

Editing, deleting and reacting get a number from a second counter, the _change number_. A deleted
message keeps its place but loses its content.

### Sending exactly once

The device chooses an id for each message before it sends it, and repeats the request with the same id
until it gets an answer. If the first attempt did arrive, the server finds the message by this id and
returns it instead of creating another one.

Messages are sent one after the other, so they keep their order. Until the server has confirmed them,
they are kept in the browser tab and survive a reload.

### Coming back after an interruption

Events can be missed while a device is offline, so they are never the only source. After every new
connection, the device asks for what it does not know yet:

```mermaid
sequenceDiagram
    participant A as Device
    participant S as Server
    Note over A,S: The connection is lost and comes back
    A->>S: Messages after number 41?
    S-->>A: 42, 43
    A->>S: Changes after change number 7?
    S-->>A: Message 38 was edited, 40 was deleted
    A->>S: Sends the messages that were waiting
```

After a very long absence, it loads the newest messages instead of all that were missed. Attempts to
connect wait longer after each failure, with a random part, so that a server that restarts is not
flooded.

### Read and delivered

Each member has two numbers in a conversation: up to where messages have reached a device, and up to
where they were read. They only move forward. Unread counts and ticks are calculated from them, so
nothing has to be stored per message.

### Search

PostgreSQL stores a normalized copy of each text, without Arabic marks and with similar letters made
equal, and a trigram index finds parts of words in it. No separate search engine is needed.

## Sessions

- The **access token** is a JWT that is valid for 15 minutes. The application only keeps it in memory.
- The **refresh token** is in a cookie that scripts cannot read, and that is only sent to `/api/auth`
  from the same site. The database only stores its hash.

Each refresh token works once. If an old one is used again, somebody may have copied it, and the
session ends. Two tabs that refresh at the same moment are not mistaken for this: the tabs take turns,
and the server recognizes a token that was replaced only a moment ago.

A valid token alone is not enough. Each request also checks that the session still exists, so signing
out or suspending an account works at once, and open live connections are closed too. This costs a
small query for each request.

Administrators are only named in the settings. No endpoint can grant the role, so a stolen account
cannot spread it.

## Presence

The server counts the connections of each user in memory. Somebody only goes offline 10 seconds after
their last connection has closed, because short interruptions are normal. A background worker handles
one change at a time, stores when the user was last seen, and tells the people they share a
conversation with, except those who are blocked.

This, and SignalR without a backplane, is why the application runs as a single instance. More than one
would need a shared store for presence, such as Redis, which SignalR can use as its backplane too, and
shared storage for files.

## Files

Files are uploaded before the message, so that people can write while they wait. What was not sent
within a day is deleted. JPEG, PNG and WebP pictures are stored again as WebP, which makes them smaller and
removes hidden data such as the place where they were taken. Other files are only offered as downloads
and never opened by the browser on our address.

Attachments can only be loaded by members of the conversation. Profile pictures are public, but have
addresses that cannot be guessed.

`IFileStorage` is the only code that knows where files are, so another place needs one new class. There
are two: a folder, and a table for hosts whose disk is empty after a restart. The table is read in
parts of 1 MB, so that large downloads need little memory and a slow one does not occupy a database
connection. All files together have a limit there, because a full database could not store messages
either.

## Protection against misuse

- Limits per address for signing in, and per user for requests, messages, uploads and live connections
- A content security policy that only allows our own scripts, and Trusted Types
- Accounts are locked for some minutes after several wrong passwords
- An unknown user name takes as long to reject as a wrong password
- A report keeps a copy of the message, because its sender can still edit or delete it

## Frontend

The application uses signals for state and has no zone.js: a component is only updated when a signal
that it reads has changed.

- `core` knows nothing about chats. It has the session, the HTTP service with its interceptors, the
  live connection, languages and themes.
- `features` have pages, components, services and stores of their own. Services talk to the API, and
  stores keep what several components need.
- `Thread` is the heart of the chat: the messages of one conversation, what waits to be sent, and how
  to catch up. It does not know the page that shows it.

All requests go through one service. Interceptors sign them, renew an expired session once for all
requests that failed together, and turn every failure into the same kind of error.

Translations are JSON files. The English one defines the keys, and the compiler rejects a key that
does not exist. The layout uses logical directions (start and end), so one set of styles serves both
Arabic and English.

## Tests

| Kind        | What it is for                                                                     |
| ----------- | ---------------------------------------------------------------------------------- |
| Unit        | Rules of the domain, validation, and parts of the frontend that have logic         |
| Integration | The API with PostgreSQL and real live connections, including simultaneous requests |
| Component   | Pages of the frontend with a simulated server                                      |
| End-to-end  | The most important paths in a browser, including a lost connection                 |

GitHub Actions also checks that the migrations match the model, and starts the Docker image with an
empty database.

# Real-time Chat

[![Backend](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/backend.yml/badge.svg)](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/backend.yml)
[![Frontend](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/frontend.yml/badge.svg)](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/frontend.yml)
[![End-to-end](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/e2e.yml/badge.svg)](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/e2e.yml)
[![Docker](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/docker.yml/badge.svg)](https://github.com/mahmoudEwiis/Real-time-Chat/actions/workflows/docker.yml)

A chat application for the browser, in Arabic and English. Messages arrive live, and nothing gets
lost when the connection does.

<p>
  <img src="docs/images/chat-desktop.png" height="340" alt="A conversation on a computer, next to the list of chats">
  <img src="docs/images/chat-mobile-arabic.png" height="340" alt="A conversation on a phone, in Arabic and in dark mode">
</p>

## Features

- **Conversations** between two people, and groups with an owner, admins and members
- **Messages** with replies, editing, deleting, reactions, pictures and files
- **Live updates**: new messages, who is online, who is typing, and what was delivered and read
- **Lossless reconnecting**: unsent messages wait for the connection, and missed ones are loaded
- **Search** in all messages or one conversation, which ignores Arabic marks and forms of letters
- **Safety**: blocking and reporting, and a page where administrators handle reports and suspend
  accounts
- **Interface** in Arabic (right to left) and English, light and dark, for phones and computers

## Built with

| Part     | Technologies                                                                   |
| -------- | ------------------------------------------------------------------------------ |
| Backend  | .NET 10, ASP.NET Core, SignalR, Entity Framework Core, Identity, PostgreSQL 18 |
| Frontend | Angular 22 with signals and without zone.js, Tailwind CSS 4                    |
| Tests    | xUnit, Vitest, Playwright                                                      |
| Delivery | Docker, Docker Compose, GitHub Actions                                         |

[Architecture](docs/ARCHITECTURE.md) explains how the parts work together, and why.

## Try it with Docker

This only needs [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
git clone https://github.com/mahmoudEwiis/Real-time-Chat.git
cd Real-time-Chat
cp .env.example .env
```

Fill in the two secrets in `.env`, and start it:

```sh
docker compose up --build --detach
```

Open <http://localhost:8080>. To talk to yourself, register a second account in a private window.

[Deployment](docs/DEPLOYMENT.md) describes servers, free hosting, all settings, and how to become an
administrator.

## Develop

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download), [Node.js 24](https://nodejs.org)
and [PostgreSQL 18](https://www.postgresql.org/download/).

### Backend

In `backend`, store the secrets outside the repository. The key is any text of at least 32 random
characters.

```sh
dotnet user-secrets set "ConnectionStrings:Database" "Host=localhost;Database=realtimechat;Username=postgres;Password=<password>" --project src/RealTimeChat.Api
dotnet user-secrets set "Jwt:SigningKey" "<key>" --project src/RealTimeChat.Api
```

Create the database, and start the API on <http://localhost:5080>:

```sh
dotnet tool restore
dotnet ef database update --project src/RealTimeChat.Infrastructure --startup-project src/RealTimeChat.Api
dotnet run --project src/RealTimeChat.Api
```

The endpoints are documented at <http://localhost:5080/scalar>. `backend/.env.example` lists the
optional settings.

### Frontend

In `frontend`, start the application on <http://localhost:4200>. It passes requests on to the API.

```sh
npm ci
npm start
```

### Tests and checks

| Folder     | Command          | What it does                                                     |
| ---------- | ---------------- | ---------------------------------------------------------------- |
| `backend`  | `dotnet test`    | Unit tests, and tests of the API with a real, temporary database |
| `backend`  | `dotnet format`  | Formats the code                                                 |
| `frontend` | `npm test`       | Component and unit tests                                         |
| `frontend` | `npm run e2e`    | Builds everything, and uses it in Chrome like people do          |
| `frontend` | `npm run lint`   | Finds mistakes and accessibility problems                        |
| `frontend` | `npm run format` | Formats the code                                                 |

The tests use the database server from the user secrets. They create databases of their own there and
never touch the one for development. GitHub Actions runs all of these checks for every change.

## Structure

```
backend/
  src/
    RealTimeChat.Domain/          Rules of conversations, messages, sessions and reports
    RealTimeChat.Application/     Contracts of the features, and validation of requests
    RealTimeChat.Infrastructure/  Database, authentication, files and background work
    RealTimeChat.Api/             Endpoints, live connections and startup
  tests/
frontend/
  src/app/
    core/                         Session, requests, live connection, languages and themes
    features/                     One folder for each area, such as chats or profile
    layout/                       The frame around the pages
    shared/                       Components without knowledge of any feature
  e2e/                            Tests of the whole application
docs/                             Architecture and deployment
```

## Limits

- It runs as a single instance, because presence and live connections are kept in memory.
- Messages are encrypted on their way to the server, if it uses https, but not end to end.
- Email addresses are not confirmed, and forgotten passwords cannot be reset.
- Uploaded files are not checked for viruses, and there is no limit for all files of a user.

# Deployment

One container serves the web application and the API. They share an origin, which the refresh token
cookie depends on, so the frontend needs no address of the API and the API needs no CORS.

## Docker Compose

Runs the application together with its own PostgreSQL. It needs only
[Docker](https://docs.docker.com/get-started/get-docker/), no .NET, Node or database.

1. Copy `.env.example` to `.env` and fill in the two secrets.
2. Run `docker compose up --build --detach`. The first build takes several minutes.
3. Open <http://localhost:8080>.

`docker compose logs app` shows what the API reports, and `docker compose down` stops everything.
The database and the uploaded files are in volumes, so they survive that and every update.
`docker compose down --volumes` deletes them for good.

The variables in this `.env` have shorter names than the settings below; `compose.yaml` assigns
them. `ADMINISTRATORS` is always the complete list here: without it nobody is an administrator.

### On a server

Only the computer itself can connect to the port. For others, put a proxy with https on the same
computer, such as [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy). It has to pass on
WebSockets. Browsers do not keep people signed in without https. Set `CLIENT_ADDRESS_HEADER` to the
header in which the proxy sends the client's address; otherwise all people share the limit for
signing in.

Back up both volumes. A new major version of PostgreSQL cannot read the data of an older one, so it
has to be exported and imported again.

## Free hosting: Render and Neon

This is meant for trying the project out, not for real use; see the limits below.

1. Create a project on [Neon](https://neon.com) in a region near the one you choose on Render. Copy
   the connection details of the direct connection, not the pooled one, in this form:

   ```
   Host=<host>;Database=<database>;Username=<user>;Password=<password>;SSL Mode=VerifyFull
   ```

2. On [Render](https://render.com), choose **New > Blueprint** and connect this repository. Render
   reads `render.yaml` and asks for `ConnectionStrings__Database`: paste the value from step 1.
   It generates the key that signs the access tokens.
3. Wait for the build. The API creates its tables when it starts, and Render shows the address.

Every push to `main` is deployed automatically.

### Limits of the free plans

- The service sleeps after 15 minutes without traffic. The next visitor waits until it has started.
- Neon stores up to 1 GB for each project, and refuses changes above that. Render loses the files on
  its disk with every restart, so pictures and files are in the database too, and may take 500 MB of
  it together. After that, new files are refused, but messages still work.
- Run one instance only: presence and live messages are kept in memory.

## Settings

Environment variables; two underscores separate a section from its setting.

| Name                                | Meaning                                                               |
| ----------------------------------- | --------------------------------------------------------------------- |
| `ConnectionStrings__Database`       | PostgreSQL connection string. Required.                               |
| `Jwt__SigningKey`                   | At least 32 random characters. Required.                              |
| `Database__MigrateOnStart`          | `true` updates the database when the API starts.                      |
| `ReverseProxy__ClientAddressHeader` | Header with the client's address. Only for a proxy that overwrites it. |
| `Administration__UserNames`         | User names of all administrators, separated by commas. See below.     |
| `Storage__RootPath`                 | Folder for uploaded files. Put it on a volume to keep them.           |
| `Storage__Provider`                 | `Folder` (default) or `Database`. Changing it does not move files.    |
| `Storage__DatabaseLimitMegabytes`   | Space for all files together in the database. 500 by default.         |

`backend/.env.example` lists the optional ones.

### Administrators

Administrators read reports and suspend accounts. Register the account first, then add its user name
to `Administration__UserNames` and restart. Do not add a name that nobody has registered: whoever
takes it would become an administrator at the next start. The setting is the complete list, so
removing a name takes the role away and signs that user out. An empty value removes everybody, and
without the setting nothing changes.

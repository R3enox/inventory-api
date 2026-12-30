# Use better-sqlite3 as the SQLite driver

The API stores its data in a local SQLite file and accesses it through Drizzle ORM. We chose `better-sqlite3` because it is synchronous and simple, and a local file is all a small shop needs. The alternative, `@libsql/client`, is asynchronous and can also connect to a remote Turso database, which we do not need now.

## Consequences

- Queries are synchronous and block the event loop while they run.
- Switching to an asynchronous driver later means rewriting every query call and transaction to `await`.

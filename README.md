# Inventory API

Inventory API for a small shop. For now it is a project skeleton: a server, a database and `GET /health`.

Stack: TypeScript, Express, Drizzle ORM, SQLite (`better-sqlite3`).

## Getting started

Requires Node.js 24 or newer.

```sh
npm ci --ignore-scripts
npm run dev
```

`--ignore-scripts` skips compiling `better-sqlite3`, which already ships prebuilt binaries.

Then open <http://localhost:3000/health>. It returns:

- `200 {"status":"ok"}` when the server and the database work;
- `503 {"status":"error"}` when the database does not respond. The cause is in the server log.

## Configuration

Settings come from environment variables. To change them locally, copy `.env.example` to `.env`.

| Variable        | Default               | Meaning                    |
| --------------- | --------------------- | -------------------------- |
| `PORT`          | `3000`                | Port the server listens on |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite file    |

## Commands

| Command               | What it does                                           |
| --------------------- | ------------------------------------------------------ |
| `npm run dev`         | Start the server and restart it on changes             |
| `npm run build`       | Compile to `dist/`                                     |
| `npm start`           | Run the compiled server                                |
| `npm test`            | Run the tests                                          |
| `npm run typecheck`   | Check types                                            |
| `npm run check`       | Check lint rules and formatting                        |
| `npm run format`      | Fix formatting and safe lint problems                  |
| `npm run db:generate` | Generate a migration after changing `src/db/schema.ts` |

The server applies pending migrations on startup, before it opens the port.

## Structure

- `src/app.ts` creates the Express application; `src/server.ts` starts it.
- `src/db/` holds the database connection and schema; `drizzle/` holds the migrations.
- Each feature has its own directory, for example `src/health/`. Tests sit next to the code.
- `docs/adr/` records architectural decisions.

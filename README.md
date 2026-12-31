# Inventory API

Inventory API for a small shop. It does stock keeping: workers record receipts and write-offs of products, reverse mistaken ones, and see the current stock and its history. For now it also has worker authentication, adding workers, managing and viewing products, and `GET /health`.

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

## Authentication

Only `GET /health` and `POST /auth/login` are available without authentication. Every other address requires a valid session and otherwise returns `401`.

Create the first admin on the server:

1. Copy `.env.example` to `.env` if you have not done so yet.
2. Set `ADMIN_USERNAME` (3 to 32 Latin letters, digits, `.`, `_` and `-`) and `ADMIN_PASSWORD` (12 to 128 characters) in `.env`.
3. Run `npm run admin:create`. It fails if an admin already exists.
4. Remove both variables from `.env`. The server does not read them.

`npm run admin:create` needs the development dependencies. Without them, run the compiled command: `node --env-file-if-exists=.env dist/create-admin.js`.

To log in, send `{"username": "...", "password": "..."}` to `POST /auth/login`. The response sets the `session` cookie, which lasts seven days. For local work over HTTP, set `COOKIE_SECURE=false`: otherwise some clients do not send the cookie back.

To log out, send `POST /auth/logout` with the cookie. It ends only the current session; sessions on other devices keep working.

To add a worker, an admin sends `{"username": "...", "password": "...", "role": "storekeeper"}` to `POST /workers`. The role is `storekeeper` or `admin`, and the username and password follow the same rules as for the first admin. The new worker can log in right away. A storekeeper gets `403`.

## Products

| Request                | Who may use it | What it does                        |
| ---------------------- | -------------- | ----------------------------------- |
| `GET /products`        | all workers    | Returns all products, sorted by SKU |
| `GET /products/:id`    | all workers    | Returns one product                 |
| `POST /products`       | admins         | Adds a product                      |
| `PATCH /products/:id`  | admins         | Changes a product                   |
| `DELETE /products/:id` | admins         | Deletes a product without movements |

A storekeeper gets `403` for the requests that only admins may use. The requests with an `:id` return `404` if there is no such product.

To add a product, send `{"name": "Green tea", "sku": "tea-01", "unit": "g", "minimumStock": 500}`:

- `name` has 1 to 200 characters. Spaces around it are removed.
- `sku` has 1 to 64 Latin letters, digits, `.`, `_`, `-` and `/`. It is stored in uppercase. If it is taken, in any letter case, the response is `409`.
- `unit` is `pcs`, `g` or `ml`.
- `minimumStock` is a whole number from 1 to 1,000,000,000. It is optional and may be `null`.

A product looks like this:

```json
{
  "id": 1,
  "name": "Green tea",
  "sku": "TEA-01",
  "unit": "g",
  "minimumStock": 500,
  "stock": 0,
  "needsReordering": true
}
```

`stock` is the sum of the product's receipts minus the sum of its write-offs. `needsReordering` is `true` when the stock is lower than the minimum stock. Without a minimum stock it is always `false`.

To change a product, send any of `name`, `sku`, `unit` and `minimumStock`, at least one, for example `{"minimumStock": null}`. The rules are the same as for adding a product. Fields that you do not send stay the same, and `"minimumStock": null` removes the minimum stock. The response is the whole changed product. If the product has movements, its unit cannot change: the response is `409` and nothing is changed.

To delete a product, send `DELETE /products/:id`. The response is `204` without a body. A product with movements cannot be deleted: the response is `409`.

## Movements

A movement is a receipt, which adds to a product's stock, or a write-off, which removes from it. Recorded movements cannot be changed or deleted. A mistake is corrected with a reversal: an opposite movement of the same quantity. Both stay in the history.

| Request                        | Who may use it | What it does                                     |
| ------------------------------ | -------------- | ------------------------------------------------ |
| `GET /products/:id/movements`  | all workers    | Returns all movements of a product, newest first |
| `POST /products/:id/movements` | all workers    | Records a movement of a product                  |
| `POST /movements/:id/reversal` | all workers    | Reverses a movement                              |

They return `404` if there is no such product or movement.

To record a movement, send `{"type": "receipt", "quantity": 10, "comment": "Delivery"}`:

- `type` is `receipt` or `write_off`.
- `quantity` is a whole number from 1 to 1,000,000,000, in the product's unit. If a write-off has a higher quantity than the stock, the response is `409` and nothing is recorded.
- `comment` has 1 to 500 characters. Spaces around it are removed. It is optional and may be `null`.

A movement looks like this:

```json
{
  "id": 1,
  "productId": 1,
  "type": "receipt",
  "quantity": 10,
  "comment": "Delivery",
  "reversesId": null,
  "worker": { "id": 1, "username": "olena" },
  "createdAt": "2026-01-15T09:30:00.000Z"
}
```

`reversesId` is the id of the movement that this one reverses, or `null` for an ordinary movement. `worker` is the worker who recorded the movement. `createdAt` is in UTC.

To reverse a mistaken movement, send `{"comment": "Wrong quantity"}` to `POST /movements/:id/reversal`. The comment is required and follows the same rules as above, but cannot be `null`. The response is the new movement: a write-off for a receipt, or a receipt for a write-off.

Every movement, including a reversal, can be reversed only once: the second time the response is `409`. The response is also `409` when the receipt being reversed has a higher quantity than the stock. Reverse the mistaken write-offs first.

## Configuration

Settings come from environment variables. To change them locally, copy `.env.example` to `.env`.

| Variable         | Default               | Meaning                                                      |
| ---------------- | --------------------- | ------------------------------------------------------------ |
| `PORT`           | `3000`                | Port the server listens on                                   |
| `DATABASE_PATH`  | `./data/inventory.db` | Path to the SQLite file                                      |
| `COOKIE_SECURE`  | `true`                | `false` lets the session cookie travel over HTTP             |
| `ADMIN_USERNAME` | none                  | Username of the first admin, only for `npm run admin:create` |
| `ADMIN_PASSWORD` | none                  | Password of the first admin, only for `npm run admin:create` |

## Commands

| Command                | What it does                                           |
| ---------------------- | ------------------------------------------------------ |
| `npm run dev`          | Start the server and restart it on changes             |
| `npm run build`        | Compile to `dist/`                                     |
| `npm start`            | Run the compiled server                                |
| `npm run admin:create` | Create the first admin                                 |
| `npm test`             | Run the tests                                          |
| `npm run typecheck`    | Check types                                            |
| `npm run check`        | Check lint rules and formatting                        |
| `npm run format`       | Fix formatting and safe lint problems                  |
| `npm run db:generate`  | Generate a migration after changing `src/db/schema.ts` |

The server applies pending migrations on startup, before it opens the port.

## Structure

- `src/app.ts` creates the Express application; `src/server.ts` starts it; `src/create-admin.ts` creates the first admin.
- `src/db/` holds the database connection and schema; `drizzle/` holds the migrations.
- Each feature has its own directory, for example `src/auth/`. Tests sit next to the code.
- `docs/adr/` records architectural decisions.

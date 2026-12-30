# Worker authentication

Status: ready-for-agent

## Problem Statement

Anyone who can reach the API can call every endpoint. The shop needs only its own workers to have access before endpoints for goods and stock movements appear.

## Solution

Workers sign in with a username and password and get a session that lasts seven days. An admin adds other workers. The first admin is created by a command on the server.

**Without authentication, only `GET /health` and `POST /auth/login` are available. There is no open registration.** Every other endpoint, including any added later, requires authentication by default.

## User Stories

1. As a worker, I want to sign in with my username and password, so that I can use the API.
2. As a worker, I want the case of my username not to matter, so that `Olena` and `olena` both work.
3. As a worker, I want to stay signed in for seven days, so that I do not enter my password every day.
4. As a worker, I want to be signed in on several devices at once, so that signing in on one does not end the session on another.
5. As a worker, I want to log out, so that my current session stops working immediately.
6. As a worker, I want logout to leave my sessions on other devices alone, so that I can keep working there.
7. As a worker, I want signing in again from the same client to replace its old session, so that no forgotten session stays valid.
8. As an admin, I want to add a storekeeper, so that they can sign in.
9. As an admin, I want to add another admin, so that I am not the only one who can add workers.
10. As an admin, I want a clear error when a username is taken, so that I can choose another one.
11. As an admin, I want a clear error when the input is invalid, so that I can correct it.
12. As a storekeeper, I want a clear refusal when I try to add a worker, so that I know that my role does not allow it.
13. As the shop owner, I want to create the first admin with a command on the server, so that nobody can claim that role over the network.
14. As the shop owner, I want that command to refuse when an admin already exists, so that it cannot add a second one by mistake.
15. As the shop owner, I want strangers to be unable to register, so that only workers have access.
16. As the shop owner, I want a failed login not to reveal whether the username exists, so that usernames are harder to discover.
17. As the shop owner, I want a leaked database not to contain passwords or usable session tokens.
18. As a developer, I want new endpoints to require authentication by default, so that I cannot leave one open by accident.
19. As a developer, I want to turn off the `Secure` cookie attribute locally, so that I can test over HTTP on localhost.
20. As an operator, I want `GET /health` to work without authentication, so that monitoring needs no credentials.

## Implementation Decisions

### Access

- One authentication check runs after `GET /health` and `POST /auth/login` and before every other route and the not-found handler.
- A request without a valid session gets `401 UNAUTHENTICATED`, even for an unknown address. An authenticated request to an unknown address still gets `404 NOT_FOUND`.
- There are two roles: `admin` and `storekeeper`. For now the only difference is that only an admin may add workers.

### Schema

- `workers`: integer `id` (primary key), unique `username`, `password_hash`, `role` (`admin` or `storekeeper`), `created_at`.
- `sessions`: `token_hash` (primary key), `worker_id` (foreign key, cascade on delete), `expires_at`.

### Credentials

- A username has 3 to 32 characters: Latin letters, digits, `.`, `_` and `-`. It is stored in lowercase.
- A password has 12 to 128 characters, with no required character types.
- Passwords are hashed with the asynchronous `scrypt` from `node:crypto`, with a random salt per password.

### Sessions

- See ADR-0002 for why sessions live in the database.
- A token is 32 random bytes. The database stores only its SHA-256 hash.
- A session expires seven days after login and is never extended. Expiry is checked on every request.
- A worker may have any number of sessions.
- A successful login deletes all expired sessions. If the request carries the cookie of a valid session, it deletes that session too.
- Logout deletes the current session from the database.
- The cookie is named `session` and has `HttpOnly`, `SameSite=Strict`, `Path=/`, a seven-day lifetime and, by default, `Secure`.

### API contract

| Request             | Success                                              | Errors                                                                               |
| ------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `POST /auth/login`  | `200` with `{ id, username, role }`; sets the cookie | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`                                    |
| `POST /auth/logout` | `204`; clears the cookie                             | `401 UNAUTHENTICATED`                                                                |
| `POST /workers`     | `201` with `{ id, username, role }`                  | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `409 USERNAME_TAKEN` |

- Login takes `username` and `password`. Adding a worker takes `username`, `password` and a required `role`.
- Errors keep the existing format `{ error: { code, message } }`.
- An unknown username and a wrong password give the same response, and a password hash is computed in both cases.
- Malformed JSON gives `400 VALIDATION_ERROR` instead of the current `500`.
- Request bodies are validated by the project's own code, without a new dependency.

### Configuration

- `COOKIE_SECURE` is `true` by default; `false` turns off `Secure` for local work. Any other value stops startup with an error.
- `npm run admin:create` creates the first admin from `ADMIN_USERNAME` and `ADMIN_PASSWORD`, which it reads from `.env`. The username and password rules above apply.
- If an admin already exists, the command exits with code 1 and leaves the database unchanged.
- The server does not read the two admin variables, so they can be removed from `.env` after the command succeeds.
- `.env.example` and the README describe the new variables and the command.

## Testing Decisions

- Tests check external behavior: HTTP responses, cookies and whether a session still works. They do not check internal calls.
- The main seam is the existing one: HTTP requests to the application with an in-memory database, as in the health tests.
- Two checks need the database directly: that it holds no plain token or password, and that logout and login delete the expected sessions.
- `COOKIE_SECURE` is tested through the configuration loader, like `PORT`. The admin command is tested through the function it calls, with an in-memory database.
- Session expiry is tested with a controlled clock.
- The existing test for an unknown address changes: without authentication it expects `401`, and with a valid session `404`.

## Out of Scope

- Open registration and invitations.
- Changing and resetting passwords.
- Blocking and deleting workers.
- Protection against password guessing.
- `GET /auth/me`.
- CORS, a user interface and deployment.
- Permissions on goods and stock movements; the inventory feature will define them.

## Further Notes

Before the first deployment, these gaps must be closed:

- An admin knows the passwords of the workers they added.
- A worker who leaves can be removed only by hand in the database.
- The number of login attempts is unlimited.

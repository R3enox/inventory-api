# 01: Log in and protect endpoints by default

**What to build:** The shop owner creates the first admin with a command on the server. That admin logs in with a username and password and gets a session that lasts seven days. Without authentication, only `GET /health` and `POST /auth/login` are available; every other address, including endpoints added later, requires a valid session. The `workers` and `sessions` tables are part of this ticket. Details are in the [spec](../spec.md) and in ADR-0002.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] After `npm run admin:create`, `POST /auth/login` with the username and password from `.env` returns `200` with `{ "id", "username", "role": "admin" }` and sets the cookie `session` with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` and a seven-day lifetime.
- [ ] The same login with the username in a different letter case returns `200`.
- [ ] `POST /auth/login` with a wrong password returns `401` with code `INVALID_CREDENTIALS` and sets no cookie. An unknown username gives an identical response, and a password hash is computed in both cases.
- [ ] `POST /auth/login` with a missing or non-string `username` or `password` returns `400` with code `VALIDATION_ERROR`.
- [ ] `POST /auth/login` with malformed JSON returns `400` with code `VALIDATION_ERROR`, not `500`.
- [ ] `GET /health` without a cookie returns `200` with `{ "status": "ok" }`.
- [ ] `GET /unknown` without a cookie, or with an unknown token, returns `401` with code `UNAUTHENTICATED`.
- [ ] `GET /unknown` with a valid session cookie returns `404` with code `NOT_FOUND`.
- [ ] `GET /unknown` with a session cookie returns `401` with code `UNAUTHENTICATED` once seven days have passed since login, even if the session was used in between.
- [ ] After two logins from different clients, `GET /unknown` returns `404` with either cookie.
- [ ] After a successful `POST /auth/login` that carries a valid session cookie, `GET /unknown` returns `401` with the old cookie and `404` with the new one.
- [ ] With `COOKIE_SECURE=false`, a successful `POST /auth/login` returns `200` and a cookie without `Secure`.

Other checks:

- [ ] `npm run admin:create` exits with code 1 and leaves the database unchanged when an admin already exists, or when a variable is missing or breaks the username or password rules.
- [ ] The server starts without `ADMIN_USERNAME` and `ADMIN_PASSWORD`. It refuses to start when `COOKIE_SECURE` is neither `true` nor `false`.
- [ ] The database contains no plain password or token. A successful login deletes expired sessions.
- [ ] The existing test for an unknown address expects `401` without authentication and `404` with a valid session.
- [ ] The README and `.env.example` describe the command, the new variables, and which endpoints are available without authentication.

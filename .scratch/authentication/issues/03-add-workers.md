# 03: Add workers as an admin

**What to build:** An admin adds a storekeeper or another admin, and the new worker can log in right away. A storekeeper cannot add workers. There is no open registration. Details are in the [spec](../spec.md).

**Blocked by:** 01 (Log in and protect endpoints by default)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] `POST /workers` as an admin with a valid `username`, `password` and `"role": "storekeeper"` returns `201` with `{ "id", "username", "role": "storekeeper" }` and no password or hash.
- [ ] The same request with `"role": "admin"` returns `201` with `"role": "admin"`.
- [ ] `POST /workers` with the username `Olena` returns `201` with `"username": "olena"`.
- [ ] `POST /auth/login` with the new worker's username and password returns `200` with their `id`, `username` and `role`.
- [ ] `POST /workers` as a storekeeper returns `403` with code `FORBIDDEN`, and the worker is not added.
- [ ] `POST /workers` without a cookie returns `401` with code `UNAUTHENTICATED`, and the worker is not added.
- [ ] `POST /workers` with a username that is taken, in any letter case, returns `409` with code `USERNAME_TAKEN`.
- [ ] `POST /workers` returns `400` with code `VALIDATION_ERROR` when a field is missing or not a string, the username is not 3 to 32 allowed characters, the password is not 12 to 128 characters, or the role is neither `admin` nor `storekeeper`.

Other checks:

- [ ] The database contains no plain password of the new worker.

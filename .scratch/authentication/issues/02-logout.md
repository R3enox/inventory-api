# 02: Log out

**What to build:** A worker logs out, and their current session stops working immediately. Their sessions on other devices keep working. Details are in the [spec](../spec.md).

**Blocked by:** 01 (Log in and protect endpoints by default)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] `POST /auth/logout` with a valid session cookie returns `204` with no body and a `Set-Cookie` header that clears `session`.
- [ ] `GET /unknown` with the old cookie after logout returns `401` with code `UNAUTHENTICATED`.
- [ ] `POST /auth/logout` again with the old cookie returns `401` with code `UNAUTHENTICATED`.
- [ ] `POST /auth/logout` without a cookie returns `401` with code `UNAUTHENTICATED`.
- [ ] When the same worker has logged in from two clients and logs out on one, `GET /unknown` with the other cookie still returns `404` with code `NOT_FOUND`.

Other checks:

- [ ] Logout deletes the current session from the database and no other session.

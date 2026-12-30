# Keep sessions in the database instead of using JWT

Workers authenticate with a random token in an httpOnly cookie, and the database stores a session with the hash of that token. We chose this over a self-contained JWT because logout must end a session immediately, while a JWT stays valid until it expires unless the server also keeps a revocation list.

## Consequences

- Every protected request reads the database.
- A leaked database does not expose usable session tokens.

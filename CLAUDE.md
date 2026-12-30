## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

A feature is finished when every ticket in its `issues/` has `Status: done`; the status line in `spec.md` does not count. For how a finished feature works, rely on the code, tests, `README.md`, `GLOSSARY.md` and `docs/adr/`. Do not read its `spec.md` or tickets unless the user asks: they are history and may be out of date. Keep its folder.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `/implement`, the ticket waits for the user's review. Leave its status unchanged and its changes uncommitted.

Mark a ticket as done only when the user says the review has passed. Then, in this order:

1. Commit all uncommitted changes of the ticket.
2. Set `Status: done` in the ticket's markdown file and commit that change.
3. Push the commits.

Write commit messages in English, in the Conventional Commits format. In a ticket's commits, include its number and name, for example `feat: add worker registration (01-register)`.

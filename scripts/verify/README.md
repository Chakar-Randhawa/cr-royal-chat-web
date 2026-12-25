# Verification harnesses

Developer tooling used to check the app against things the unit tests cannot
reach. None of it ships with the app and none of it needs real Supabase, Ably or
AI credentials.

## `sql/` — migrations on a real PostgreSQL

Applies every file in `supabase/migrations` in order onto a scratch database
(with small stubs for the Supabase-only pieces: `auth.users`, `auth.uid()`,
`storage.*`, `net.http_post`, `cron.schedule`, roles) and then runs the
`*.test.sql` files — each in its own copy of the migrated database — which
assert on behaviour and RLS. A failing test makes the script exit non-zero.

```bash
PSQL="psql -U postgres -h localhost" npm run verify:sql
```

## `e2e/` — the real UI in a real browser

Builds the app against a tiny fake Supabase (`fake-supabase.mjs`), starts both and
drives headless Chromium through login, the shell on desktop and phone sizes,
every settings page, opening a conversation, quoted replies, message edit and
delete (including storage cleanup), logout (including cleanup of the outbox and
cached private pages), the sticker/GIF picker (against a fake GIPHY and a second,
key-less server instance), skeletons and empty states, the settings pages
(change password, privacy, blocked users, chat preferences), Contact info and the
full forgot-password flow. It fails on any uncaught page error.

Needs Python with `playwright` and a Chromium (`playwright install chromium`).

```bash
npm run verify:e2e            # builds first
SKIP_BUILD=1 npm run verify:e2e
```

What it deliberately does **not** cover: the real Supabase Auth/Realtime
servers, Ably, WebRTC calls, push delivery, and email delivery.

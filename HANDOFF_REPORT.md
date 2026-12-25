# CR Royal Chat — Handoff Report

Generated at the end of the original build chat. Upload this zip into a new
chat and say: **"Read HANDOFF_REPORT.md and continue from Section 6."**

## Progress log since this handoff

- **Phase 11a — DONE (this session).** Multi-key failover for AI (`AI_API_KEYS`),
  Ably (`ABLY_API_KEYS`, client-driven — see README "Phase 11a" for why the
  original server-side design could not work) and multi-server TURN
  (`NEXT_PUBLIC_TURN_SERVERS`). First automated tests added (`npm test`, mutation-checked; 137 tests after 11b). Re-verified from scratch: `tsc`, `next lint`,
  `next build` all clean (32 routes after 11b). Still **no live-service runtime test**.

- **Phase 11b — DONE.** App shell (icon rail + list/detail panes, phone tab bar),
  live chat list via `get_my_room_list()` (migration `0013`), Status/Calls/Settings
  panes, logout (with outbox + private-cache cleanup), forgot-password (6-digit
  code), notifications settings page. Verified with 137 unit tests, a real
  PostgreSQL run of all 13 migrations, and a 55-check headless-browser run (see
  `scripts/verify/`). **Manual steps:** run `supabase db push` for `0013`, and
  switch the Supabase "Reset Password" email template to `{{ .Token }}`.

- **Phase 11c — DONE.** Inline quoted-reply, message edit (15 min, own text/captions,
  Secret Chat aware) and delete-for-everyone (tombstone + public-bucket file
  removal), "edited" label; migration `0014`. Also fixed: **polls were impossible
  to create since 10c** (content constraint), voice-note waveform lost in outbox/
  forward, no composer length limit. Verified with 200 unit tests, real-PostgreSQL
  SQL tests (9 injected bugs caught) and an 86-check browser run. **Manual step:**
  `supabase db push` for `0014`. Not built: delete-for-me, edit/delete of thread
  replies, swipe-to-reply.

- **Phase 11d — DONE.** Sticker/GIF picker: 30 built-in original SVG stickers and
  GIPHY GIF search through a rate-limited, cached server proxy (Tenor's API was shut
  down on 30 June 2026); migration `0015` makes the database enforce where sticker /
  GIF / attachment urls may point. Verified with 312 unit tests, SQL tests on real
  PostgreSQL and a 118-check browser run. **Manual steps:** `supabase db push` for
  `0015`; set `GIPHY_API_KEY` (optional — stickers work without it) and test
  `GET /api/gifs` once with the real key (the real API could not be called while building).

- **Phase 11e — DONE.** **Security fix (migration `0016`):** any signed-in user could read
  every account's `display_email` and AI notes from `profiles` — now column-restricted, own
  data via `get_my_profile()`. Added: Settings → Account (change password, other devices
  signed out), Privacy (server-enforced "show when I'm online", blocked users), Chat
  (Enter-sends, text size), Contact info panel (shows the other person's bio), skeletons,
  `loading.tsx`, empty-state illustrations, error / 404 pages. Also fixed a hydration bug
  on every conversation page (Node 21+ `navigator.onLine`). Verified: 399 unit tests, SQL
  tests, 154 browser checks. **Manual step:** `supabase db push` for `0016`. Not built:
  profile photos, display names, read-receipts toggle, delete account, change e-mail.

## 0. Quick summary (Roman Urdu)

- Project **compile-level par poora clean hai**: `tsc`, `next lint`, `next build` teeno zero errors (24 routes at handoff; 32 after Phase 11b).
- 9 core phases + Phase 10 (3 sub-phases) **complete** hain. Zip = `cr-royal-chat-handoff.zip`.
- **Phase 11a aur 11b ab complete hain** (upar Progress log dekho).
- Abhi tak **live Supabase/Ably/Groq ke saath runtime test nahi hua** — sirf compile-level verification hui hai. Yeh sabse bada honest caveat hai.
- Groups, delete-for-me — **abhi missing** hain (Section 5). Quoted-reply, edit, delete (11c) aur stickers/GIF (11d) ho gaye.

## 1. Verification status (honest)

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `next lint` | 0 errors, 0 warnings |
| `next build` | 0 errors, 24 routes |
| Automated tests (unit/e2e) | **None exist** |
| Runtime test against real Supabase/Ably/Groq/TURN | **Never done** |
| Size | ~11.7k lines TS/TSX, ~2k lines SQL, 16 migrations |

Everything below marked "done" means: written, type-checked, linted, builds.
It does NOT mean exercised against live services. Expect some runtime bugs
on first real deploy (RLS edge cases, Realtime filters, Ably capabilities).

## 2. Tech stack

Next.js 14.2.35 (App Router, pinned) · React 18 · TypeScript strict · Tailwind
+ Radix primitives · Supabase (Postgres, Auth, Realtime, Storage, RLS) ·
Ably 2.24.0 (pinned exactly — 2.26+ ships a broken browser bundle) ·
`@supabase/ssr` ^0.12.4 (old versions break typing) · web-push · native
WebRTC (no PeerJS) · Web Crypto API · OpenAI/Groq (Chat Completions).

## 3. What is built (by phase)

**Phase 1 — Foundation/Auth**: 4-step registration (email+password+phone →
DOB → email OTP → username), isolated `private.user_security` (phone, DOB,
IP country), signed registration token, silent IP→country (GeoJS), rate
limiter (`private.check_rate_limit`), login page, security headers.

**Phase 2 — Identity/Themes**: 3 themes (AMOLED, Cyberpunk, Clean White) with
anti-flash script + server sync; real-time username availability (300ms
debounce, reserved names); profile page (bio, avatar color); column-level
UPDATE grants on `profiles`.

**Phase 3 — Messaging core**: 1:1 rooms, messages, cursor pagination, optimistic
send, delivered/read receipts (forward-only, recipient-only RPC), Ably
presence (online/away/offline/last seen), typing indicator, per-user send
rate limit, Supabase Realtime for message sync across tabs/devices.

**Phase 4 — Rich messaging**: hand-rolled sanitized Markdown (bold/italic/
code/code blocks with copy/lists), Slack-style thread sidebar, per-user labels
+ filter pills, quick replies (`/shortcut` popover + management page).

**Phase 5 — Media/Stories**: Canvas→WebP client compression, drag-drop upload
with full-screen overlay, attachments in bubbles, 24h stories (tray, viewer
with progress segments, creation page), storage buckets + RLS.

**Phase 6 — PWA/Sync**: manifest + generated icons, hand-written service worker
(cache versioning, offline shell, SWR/network-first), BroadcastChannel
cross-tab sync, offline outbox with exponential backoff, Web Push (VAPID,
pg_net trigger → webhook, expired-subscription cleanup).

**Phase 7 — Calling**: native RTCPeerConnection, signaling over Ably
(`call:{roomId}`), global CallingProvider, ringtone (synthesized), 30s
timeout, incoming modal, full-screen stage with draggable PiP, mute/camera/
screen-share (replaceTrack)/hangup, STUN + optional TURN.

**Phase 8 — E2EE/Self-destruct**: ECDH P-256 + AES-GCM (X25519 isn't in
SubtleCrypto), ephemeral per-session keys (no cache, by design),
per-message "Secret Mode", read-triggered self-destruct, RLS hides expired
rows, pg_cron + fallback cron route, instant cross-tab removal via Ably.

**Phase 9 — AI/Hardening**: AI Business Mode (pg_net trigger → `/api/ai/respond`,
idempotency ledger, loop prevention, skips encrypted msgs, 20 replies/hr
limit, "AI auto-reply" label), OTP-verify rate limiting (user+IP), CSP
hardening, COOP/CORP (COEP deliberately omitted).

**Phase 10a**: mute/pin(max 5, DB-enforced)/archive (auto-resurface), reactions
(6 emoji), global unread title badge, client-side chat search, dynamic
timestamps, call permission diagnostics, push respects mute.

**Phase 10b**: media lightbox (zoom/rotate/download), polls (2–5 options,
single-choice, live bars), message-status modal, block/unblock enforced in
RLS + room creation + Ably capability.

**Phase 10c**: voice notes (Opus via MediaRecorder + live waveform), forwarding
(not for encrypted/polls, "Forwarded" label), Markdown conversation export.

Migrations: `0001`–`0016` (see `supabase/migrations/`). Run `npx supabase db push`.

## 4. Setup

See README.md Quick Start (env table, migration table, Supabase OTP template
switch to `{{ .Token }}`, post-deploy `private.app_config` webhook rows for
push + AI, VAPID keys, optional TURN, optional Vercel cron).

## 5. NOT done / incomplete / known weaknesses

### 5a. Requested but not built
1. **Multi-key auto-failover (Ably / Groq / TURN)** — Phase 11a, lost in a
   container reset. Design is in Section 7.
2. ~~Multi-panel app shell~~ — **done in 11b.** Call *history* is still missing (needs a persisted table).
3. **Group chats** — schema is 1:1 only (`get_or_create_direct_room`, single
   `read_status` enum). Needs per-recipient read table + group calling.
4. ~~Inline quoted-reply~~ — **done in 11c** (swipe-to-reply not built).
5. ~~Message edit / delete~~ — **done in 11c.**
6. ~~Stickers / GIF picker~~ — **done in 11d** (reduced-motion still frames not built).
7. ~~Skeleton loading states, polished empty states/illustrations~~ — **done in 11e.**
8. **More profile options** — partly done in 11e (change password, online-status privacy, blocked users, chat prefs, contact info). Still missing: profile photos, display names, read-receipts toggle, delete account, change e-mail.
9. Calls history panel; Status/story improvements (story replies, seen-by).

### 5b. Basic product gaps (important)
- ~~No logout / no forgot-password / change-password~~ — done in 11b / 11e.
- No change-email / change-phone / delete-account / data export.
- No report-user / moderation / admin tooling; no Terms/Privacy pages.
- No notification preference screen beyond per-chat mute.
- Rich-text *toolbar* missing (renderer exists, no formatting buttons).
- Phone input does not auto-fill dial code (server detects country only).
- `/register` isn't redirected away for already-onboarded logged-in users.

### 5c. Technical debt / risks
- **Zero automated tests.** Zero runtime verification on live services.
- Room list loads *all* messages for all rooms to find last message (won't scale);
  unread badge recomputes on every message insert (unfiltered Realtime).
- Read receipts have status only, no timestamps ("read at 3:42").
- Blocked sender's failed insert gets retried by the offline outbox pointlessly.
- Thread sidebar: no reactions, attachments, voice, or polls.
- Thread replies don't trigger push notifications.
- Story "seen" state is session-only (not persisted); no story reply.
- Export covers top-level messages only; encrypted past-session messages exported as placeholders.
- Calls are 1:1 only; ICE failure shows generic failure.
- CSP still allows `unsafe-inline`/`unsafe-eval` (Next.js dev ergonomics) — tighten with nonces for real enterprise use.
- App icons are generated placeholders ("R" glyph); no real branding, no manifest screenshots.
- npm install prints transitive deprecation notices (eslint 8, glob, tar) — cosmetic, tied to Next 14 lint setup.
- Pinned versions that must NOT be casually bumped: `ably@2.24.0`, `next@14.2.35`, `@supabase/ssr@^0.12.4`.

### 5d. Cost reality (nothing is paywalled inside the app)
All features are unlocked in-app. External services have free tiers with
caps: Supabase, Ably, Groq/OpenAI (OpenAI is paid per use; Groq has a free
tier), TURN (Metered/Twilio free tiers). Check each provider's terms —
free-tier quotas are usually **per account/organization**, so extra keys
inside one account often do NOT add quota; and creating multiple accounts to
dodge limits may violate their terms.

## 6. Recommended roadmap for the next chat (small phases, verify each)

- **11a** ✅ DONE — Multi-key failover (Ably, AI) + multi-TURN list — see README Phase 11a (Section 7 is the original design; the Ably part was changed)
- **11b** ✅ DONE — App shell, logout, forgot-password (see README Phase 11b)
- **11c** ✅ DONE — Inline quoted-reply + message edit/delete + "edited" label (see README Phase 11c)
- **11d** ✅ DONE — Sticker/GIF picker (see README Phase 11d)
- **11e** ✅ DONE — Skeletons + empty-state illustrations + settings/privacy expansion (see README Phase 11e)
- **11f** Group chats (new schema: `message_receipts` per recipient, group roles, group calls)
- **11g** Full verification: tsc/lint/build + write real tests + live-service smoke test checklist

Rule that worked all along: restore from the last verified zip after any
container reset; never ship without tsc + lint + build.

## 7. Phase 11a design (re-implement from this)

- `lib/key-pool.ts`: `parseKeyPool(poolEnv, legacyEnv)` — split on newline/comma, trim, drop empties.
- `lib/failover-pool.ts`: `FailoverPool` (round-robin cursor, per-key
  `disabledUntil` with exponential cooldown 30s→30min, cooling keys moved to
  back not dropped) + `withKeyFailover(pool, name, isRetryable, attempt)`:
  try every key in the same request; retry only on quota/429-style errors;
  throw non-retryable errors immediately; throw `AllKeysExhaustedError` at the end.
- Ably: `ABLY_API_KEYS` (fallback `ABLY_API_KEY`); cache one `Ably.Rest` per key;
  retryable = HTTP 429, codes 429xx/409xx, or message contains quota/limit;
  use inside `/api/realtime/ably-token` around `createTokenRequest`.
  Caveat: clients with an already-issued token stay on that key's app until
  token renewal (1h) — keys must be in the same logical app family or accept this.
- AI: `AI_API_KEYS` (fallback `AI_API_KEY`), retry on HTTP 429 / `insufficient_quota`;
  keep `AI_PROVIDER` single.
- TURN: no switching needed — ICE tries all servers. Support
  `NEXT_PUBLIC_TURN_SERVERS` (JSON array of `{urls, username, credential}`) and
  put all of them in `iceServers`. (No CSP change is needed: ICE isn't governed by `connect-src` — verified in Chromium; the old `stun:`/`turn:` CSP tokens were invalid and have been removed.)
- Update `.env.local.example` + README with where to get keys
  (ably.com, console.groq.com, metered.ca / twilio).

## 8. Files to know

`HANDOFF_REPORT.md` (this) · `README.md` (setup + per-phase engineering log) ·
`.env.local.example` · `supabase/migrations/*` · `app/api/*` (auth, realtime
token, notifications, AI, cron) · `hooks/*` · `components/chat/*` ·
`context/calling-context.tsx` · `lib/crypto-e2ee.ts` · `public/sw.js`.

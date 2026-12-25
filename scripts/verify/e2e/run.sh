#!/usr/bin/env bash
# Builds the app against a local fake Supabase, starts both, and drives the real
# UI in headless Chromium (desktop + phone viewports). See scripts/verify/README.md.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
HERE="$ROOT/scripts/verify/e2e"
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export NEXT_PUBLIC_SUPABASE_ANON_KEY=anon
export SUPABASE_SERVICE_ROLE_KEY=service
export REGISTRATION_TOKEN_SECRET=verification-only-secret-verification-only
export ABLY_API_KEY=app.key:secret
export GIPHY_API_KEY=e2e-key
export GIPHY_API_BASE_URL=http://127.0.0.1:54321

cd "$ROOT"
if [ -z "${SKIP_BUILD:-}" ]; then rm -rf .next && npx next build || exit 1; fi

# Each server gets its own process group (setsid) so cleanup can kill the whole tree:
# `npx` spawns next-server as a child that otherwise outlives the wrapper and keeps
# serving a stale build to the next run.
setsid node "$HERE/fake-supabase.mjs" >/dev/null 2>&1 & FAKE=$!
setsid npx next start -p 3100 >/dev/null 2>&1 & NEXT=$!
# A second instance of the same build WITHOUT a GIPHY key, to see the "not set up" state.
# (The browser shares cookies across localhost ports, so the same login works on it.)
env -u GIPHY_API_KEY -u GIPHY_API_BASE_URL setsid npx next start -p 3101 >/dev/null 2>&1 & NEXT2=$!
cleanup() {
  kill -- "-$NEXT" "-$NEXT2" "-$FAKE" 2>/dev/null
  for port in 3100 3101 54321; do
    pid="$(ss -ltnp 2>/dev/null | grep ":$port " | sed -E 's/.*pid=([0-9]+).*/\1/' | head -1)"
    [ -n "$pid" ] && kill -9 "$pid" 2>/dev/null
  done
  true
}
trap cleanup EXIT

for _ in $(seq 1 40); do curl -s -o /dev/null localhost:3100/login && curl -s -o /dev/null localhost:3101/login && break; sleep 1; done
python3 "$HERE/e2e.py"

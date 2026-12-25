// Verification harness only — NOT part of the app. A tiny stand-in for the parts of Supabase the app calls,
// so the real production build can be exercised in a real browser without a Supabase project.
// Minimal stand-in for Supabase, just enough for the app to run end-to-end in a real browser.
import http from "node:http";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const USER = {
  id: "aaaaaaaa-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated",
  email: "alice@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z",
};
// Every session gets its own token, and a logout revokes only the token it was called with —
// like the real service, where closing one session leaves the user's other sessions alone.
let sessionCounter = 0;
const revokedTokens = new Set();
const bearerOf = (req) => (req.headers.authorization ?? "").replace(/^Bearer /i, "");
const session = () => ({
  access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", exp: 4102444800, sid: ++sessionCounter })}.sig`,
  token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "refresh", user: USER,
});
const PROFILE = {
  id: USER.id, username: "alice", avatar_color: "#7C3AED", theme: "amoled_dark", display_email: "alice@example.com",
  bio: "hello", onboarding_completed_at: "2026-01-02T00:00:00Z", ai_business_mode_enabled: false, ai_business_context: null,
};
// What the caller's own get_my_profile() returns (sensitive columns included) and what a public read shows.
const OTHER_PROFILES = {
  "u-bob": { id: "u-bob", username: "bob", avatar_color: "#0EA5E9", bio: "Bob likes hiking.\nAlways up for coffee." },
  "u-carol": { id: "u-carol", username: "carol", avatar_color: "#F97316", bio: "" },
  "u-dave": { id: "u-dave", username: "dave", avatar_color: "#10B981", bio: "dave's about" },
};
let blocked = [{ blocker_id: "aaaaaaaa-0000-0000-0000-000000000001", blocked_id: "u-dave", created_at: "2026-02-01T00:00:00Z" }];
let showPresence = true;
let presenceFails = false;
let roomListDelayMs = 0;
let roomListEmpty = false;
let participantsDelayMs = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ROOMS = [
  { room_id: "r1", other_user_id: "u-bob", other_username: "bob", other_avatar_color: "#0EA5E9", other_status: "online",
    last_content: "are you coming tonight?", last_created_at: new Date(Date.now() - 5 * 60000).toISOString(),
    last_sender_id: "u-bob", last_read_status: "sent", last_has_media: false, last_is_encrypted: false },
  { room_id: "r2", other_user_id: "u-carol", other_username: "carol", other_avatar_color: "#F97316", other_status: "offline",
    last_content: "see you", last_created_at: new Date(Date.now() - 3600e3).toISOString(),
    last_sender_id: USER.id, last_read_status: "read", last_has_media: false, last_is_encrypted: false },
  { room_id: "r3", other_user_id: "u-dave", other_username: "dave", other_avatar_color: "#10B981", other_status: "away",
    last_content: null, last_created_at: null, last_sender_id: null, last_read_status: null, last_has_media: false, last_is_encrypted: false },
];

// ---- messages for room r1 (the conversation the browser tests open)
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const MEDIA_URL = `http://127.0.0.1:54321/storage/v1/object/public/chat-attachments/${USER.id}/photo.png`;
const baseMsg = {
  room_id: "r1", read_status: "sent", parent_id: null, media_meta: null, is_encrypted: false, iv: null,
  self_destruct_seconds: null, expires_at: null, is_ai_generated: false, poll_id: null, is_forwarded: false,
  reply_to_id: null, edited_at: null, deleted_at: null,
};
let messages = [];
function seedMessages() {
  messages = [
    { ...baseMsg, id: "m-bob1", sender_id: "u-bob", content: "are you coming tonight?", created_at: ago(5 * 60e3) },
    { ...baseMsg, id: "m-me-old", sender_id: USER.id, content: "an old message", created_at: ago(40 * 60e3) },
    { ...baseMsg, id: "m-me1", sender_id: USER.id, content: "see you there", created_at: ago(4 * 60e3) },
    { ...baseMsg, id: "m-me-img", sender_id: USER.id, content: "my photo", created_at: ago(3 * 60e3),
      media_meta: { url: MEDIA_URL, type: "image/png", size: 10 } },
    { ...baseMsg, id: "m-bob2", sender_id: "u-bob", content: "yes, great", reply_to_id: "m-me1", created_at: ago(2 * 60e3) },
    { ...baseMsg, id: "m-bob3", sender_id: "u-bob", content: "quoting something long gone", reply_to_id: "m-gone", created_at: ago(60e3) },
  ];
}
seedMessages();
let insertCounter = 0;
const rpcError = (code) => ({ code: "P0001", details: null, hint: null, message: code });

const GIFS = [
  { id: "g1", title: "dancing cat" }, { id: "g2", title: "happy dog" },
  { id: "g3", title: "wow cat" }, { id: "g4", title: "party time" },
];
// Shaped like GIPHY's documented GIF object (numbers are strings, renditions under `images`).
const giphyItem = (g) => ({
  type: "gif", id: g.id, title: g.title, rating: "g",
  images: {
    fixed_height: { url: `https://media1.giphy.com/media/${g.id}/200.gif`, width: "300", height: "200", size: "5000" },
    fixed_height_small: { url: `https://media1.giphy.com/media/${g.id}/100.gif`, width: "150", height: "100", size: "2000" },
  },
});

let giphyFails = false;
const log = [];

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", async () => {
    const path = url.pathname;
    const entry = { method: req.method, path, query: url.search, body: body.slice(0, 900) };
    if (!path.startsWith("/__")) log.push(entry);

    const cors = {
      "access-control-allow-origin": req.headers.origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    };
    const send = (status, data, extra = {}) => {
      const payload = data === undefined ? "" : JSON.stringify(data);
      res.writeHead(status, { "content-type": "application/json", ...cors, ...extra });
      res.end(payload);
    };

    if (req.method === "OPTIONS") return send(204);
    if (path === "/__log") return send(200, log);
    if (path === "/__reset") { log.length = 0; revokedTokens.clear(); seedMessages(); showPresence = true; return send(200, { ok: true }); }

    // ---- auth
    if (path === "/auth/v1/token") {
      const attempt = body ? JSON.parse(body) : {};
      if (attempt.password === "Wr0ng!Passw0rd") {
        return send(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      return send(200, session());
    }
    if (path === "/auth/v1/user") return revokedTokens.has(bearerOf(req)) ? send(401, { msg: "no" }) : send(200, USER);
    if (path === "/auth/v1/logout") { if (url.searchParams.get("scope") !== "others") revokedTokens.add(bearerOf(req)); return send(204); }
    if (path === "/auth/v1/recover") return send(200, {});
    if (path === "/auth/v1/verify") {
      const parsed = body ? JSON.parse(body) : {};
      return parsed.token === "123456" ? send(200, session()) : send(403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
    }
    if (path.startsWith("/auth/v1/admin/users/")) return send(200, USER);

    // ---- a stand-in for the GIPHY API (the app's /api/gifs route calls this server-side)
    if (path === "/__giphy") { giphyFails = url.searchParams.get("fail") === "1"; return send(200, { giphyFails }); }
    if (path === "/v1/gifs/search" || path === "/v1/gifs/trending") {
      if (giphyFails) return send(500, { meta: { status: 500, msg: "boom" } });
      if (url.searchParams.get("api_key") !== "e2e-key") return send(401, { meta: { status: 401, msg: "Unauthorized" } });
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const all = q ? GIFS.filter((g) => g.title.includes(q)) : GIFS;
      const page = all.slice(offset, offset + 2);
      return send(200, {
        data: page.map(giphyItem),
        pagination: { total_count: all.length, count: page.length, offset },
        meta: { status: 200, msg: "OK" },
      });
    }

    // ---- rest
    if (path === "/rest/v1/rpc/check_rate_limit") return send(200, true);
    if (path === "/__rooms") {
      roomListDelayMs = Number(url.searchParams.get("delay") ?? 0);
      roomListEmpty = url.searchParams.get("empty") === "1";
      participantsDelayMs = Number(url.searchParams.get("participants") ?? 0);
      return send(200, { roomListDelayMs, roomListEmpty, participantsDelayMs });
    }
    if (path === "/__bio") { OTHER_PROFILES["u-bob"].bio = url.searchParams.get("value") ?? ""; return send(200, { ok: true }); }
    if (path === "/rest/v1/rpc/get_my_room_list") {
      if (roomListDelayMs) await sleep(roomListDelayMs);
      return send(200, roomListEmpty ? [] : ROOMS);
    }
    if (path === "/rest/v1/rpc/get_my_profile") return send(200, [{ ...PROFILE, show_presence: showPresence }]);
    if (path === "/rest/v1/rpc/set_presence_visibility") {
      if (presenceFails) return send(500, { code: "XX000", message: "boom" });
      showPresence = JSON.parse(body || "{}").p_visible;
      return send(200, null);
    }
    if (path === "/__presence-fail") { presenceFails = url.searchParams.get("fail") === "1"; return send(200, { presenceFails }); }
    if (path === "/rest/v1/rpc/edit_message") {
      const { p_message_id, p_content } = JSON.parse(body || "{}");
      const m = messages.find((x) => x.id === p_message_id);
      if (!m || m.sender_id !== USER.id) return send(400, rpcError("message_not_found"));
      if (m.deleted_at) return send(400, rpcError("message_deleted"));
      if (Date.now() - new Date(m.created_at).getTime() > 15 * 60e3) return send(400, rpcError("edit_window_expired"));
      if (p_content === "reject-me") return send(400, rpcError("blocked"));
      m.content = String(p_content).trim();
      m.edited_at = new Date().toISOString();
      return send(200, m);
    }
    if (path === "/rest/v1/rpc/delete_message") {
      const { p_message_id } = JSON.parse(body || "{}");
      const m = messages.find((x) => x.id === p_message_id);
      if (!m || m.sender_id !== USER.id) return send(400, rpcError("message_not_found"));
      const url = m.media_meta?.url ?? null;
      Object.assign(m, { content: "", media_meta: null, poll_id: null, is_encrypted: false, iv: null, deleted_at: new Date().toISOString() });
      return send(200, url);
    }
    if (path.startsWith("/rest/v1/rpc/")) return send(200, null);
    if (path.startsWith("/storage/v1/object/")) return send(200, []);
    if (path.startsWith("/rest/v1/")) {
      const table = path.split("/")[3];
      const wantsObject = (req.headers.accept ?? "").includes("pgrst.object");
      if (table === "messages" && req.method === "GET") {
        const q = url.searchParams;
        const idFilter = q.get("id");
        if (idFilter?.startsWith("in.(")) {
          const ids = idFilter.slice(4, -1).split(",");
          return send(200, messages.filter((m) => ids.includes(m.id)));
        }
        if (q.get("parent_id")?.startsWith("in.(")) return send(200, []);
        const top = messages.filter((m) => m.room_id === q.get("room_id")?.replace("eq.", "") && m.parent_id === null);
        return send(200, top.sort((a, b) => b.created_at.localeCompare(a.created_at)));
      }
      if (table === "messages" && req.method === "POST") {
        const row = { ...baseMsg, ...JSON.parse(body || "{}"), id: `m-new-${++insertCounter}`, created_at: new Date().toISOString() };
        row.edited_at = null; row.deleted_at = null;
        messages.push(row);
        return send(201, wantsObject ? row : [row]);
      }
      if (table === "blocked_users") {
        if (req.method === "GET") {
          const blocker = url.searchParams.get("blocker_id")?.replace("eq.", "");
          const blockedId = url.searchParams.get("blocked_id")?.replace("eq.", "");
          return send(200, blocked.filter((b) => b.blocker_id === blocker && (!blockedId || b.blocked_id === blockedId)));
        }
        if (req.method === "DELETE") {
          const target = url.searchParams.get("blocked_id")?.replace("eq.", "");
          if (target === "u-fail") return send(500, { message: "boom" });
          blocked = blocked.filter((b) => b.blocked_id !== target);
          return send(204);
        }
        if (req.method === "POST") {
          const row = JSON.parse(body || "{}");
          blocked.push({ ...row, created_at: new Date().toISOString() });
          return send(201, [row]);
        }
      }
      if (table === "profiles") {
        const idFilter = url.searchParams.get("id") ?? "";
        if (idFilter.startsWith("in.(")) {
          const ids = idFilter.slice(4, -1).split(",");
          return send(200, ids.map((id) => OTHER_PROFILES[id]).filter(Boolean));
        }
        if (idFilter.startsWith("eq.") && OTHER_PROFILES[idFilter.slice(3)]) {
          const p = OTHER_PROFILES[idFilter.slice(3)];
          return send(200, wantsObject ? p : [p]);
        }
        return send(200, wantsObject ? PROFILE : [PROFILE]);
      }
      if (table === "room_participants" && url.search.includes("last_seen_at")) {
        if (participantsDelayMs) await sleep(participantsDelayMs);
        return send(200, [
          { user_id: USER.id, profiles: { id: USER.id, username: "alice", avatar_color: "#7C3AED", status: "online", last_seen_at: new Date().toISOString() } },
          { user_id: "u-bob", profiles: { id: "u-bob", username: "bob", avatar_color: "#0EA5E9", status: "online", last_seen_at: new Date().toISOString() } },
        ]);
      }
      return send(200, []);
    }
    send(404, { error: "not found" });
  });
});
server.listen(54321, "127.0.0.1", () => console.log("fake supabase on 54321"));

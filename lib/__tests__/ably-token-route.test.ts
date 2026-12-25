import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Only Supabase is faked. The route, key selection and the REAL Ably
// SDK (createTokenRequest signs locally, no network) all run for real.
const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  rooms: [{ room_id: "room-a" }, { room_id: "room-b" }] as { room_id: string }[],
  dbError: false,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: state.dbError ? null : state.rooms,
          error: state.dbError ? { message: "db" } : null,
        }),
      }),
    }),
  }),
}));

import { POST } from "@/app/api/realtime/ably-token/route";

function req(body?: unknown, raw?: string): NextRequest {
  return new NextRequest("http://localhost/api/realtime/ably-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
}

describe("POST /api/realtime/ably-token", () => {
  beforeEach(() => {
    state.user = { id: "user-1" };
    state.rooms = [{ room_id: "room-a" }, { room_id: "room-b" }];
    state.dbError = false;
    process.env.ABLY_API_KEYS = "app1.keyA:secretA,app1.keyB:secretB";
    delete process.env.ABLY_API_KEY;
  });
  afterEach(() => {
    delete process.env.ABLY_API_KEYS;
    delete process.env.ABLY_API_KEY;
  });

  it("rejects unauthenticated callers", async () => {
    state.user = null;
    expect((await POST(req({}))).status).toBe(401);
  });

  it("mints a token from the first key and scopes capability to the user's rooms", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    const token = await res.json();
    expect(token.keyName).toBe("app1.keyA");
    expect(token.clientId).toBe("user-1");
    const capability = JSON.parse(token.capability) as Record<string, string[]>;
    const channels = Object.keys(capability);
    expect(channels.some((c) => c.includes("room-a"))).toBe(true);
    expect(channels.some((c) => c.includes("room-b"))).toBe(true);
    expect(channels.some((c) => c.includes("room-z"))).toBe(false);
  });

  it("works with no body at all (older clients)", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect((await res.json()).keyName).toBe("app1.keyA");
  });

  it("works with a malformed body", async () => {
    const res = await POST(req(undefined, "{not json"));
    expect(res.status).toBe(200);
    expect((await res.json()).keyName).toBe("app1.keyA");
  });

  it("hands out the next key when the client reports the first as failed", async () => {
    const res = await POST(req({ excludeKeyNames: ["app1.keyA"] }));
    expect((await res.json()).keyName).toBe("app1.keyB");
  });

  it("still returns a token (first key) when the client excluded every key", async () => {
    const res = await POST(req({ excludeKeyNames: ["app1.keyA", "app1.keyB"] }));
    expect(res.status).toBe(200);
    expect((await res.json()).keyName).toBe("app1.keyA");
  });

  it("ignores junk in excludeKeyNames", async () => {
    const res = await POST(req({ excludeKeyNames: [1, null, { x: 1 }, "nope"] }));
    expect((await res.json()).keyName).toBe("app1.keyA");
  });

  it("never leaks a key secret in the response", async () => {
    const text = await (await POST(req({}))).text();
    expect(text).not.toContain("secretA");
    expect(text).not.toContain("secretB");
  });

  it("works with only the legacy single ABLY_API_KEY", async () => {
    delete process.env.ABLY_API_KEYS;
    process.env.ABLY_API_KEY = "legacy.key1:legacysecret";
    const res = await POST(req({}));
    expect((await res.json()).keyName).toBe("legacy.key1");
  });

  it("returns a clean 500 when no Ably key is configured", async () => {
    delete process.env.ABLY_API_KEYS;
    const res = await POST(req({}));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("realtime_not_configured");
  });

  it("returns 500 when the room lookup fails", async () => {
    state.dbError = true;
    expect((await POST(req({}))).status).toBe(500);
  });
});

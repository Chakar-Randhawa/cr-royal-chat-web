import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  user: { id: "user-1", email: "alice@example.com" } as { id: string; email?: string } | null,
  rpc: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUserById: vi.fn(),
  adminSignOut: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }), getSession: mocks.getSession },
  }),
  createStatelessAnonSupabaseClient: () => ({ auth: { signInWithPassword: mocks.signInWithPassword } }),
  createAdminSupabaseClient: () => ({
    rpc: mocks.rpc,
    auth: { admin: { updateUserById: mocks.updateUserById, signOut: mocks.adminSignOut } },
  }),
}));

import { POST } from "@/app/api/auth/change-password/route";

const GOOD = { currentPassword: "Old!Passw0rd-x", newPassword: "New!Passw0rd-y" };

function post(body: unknown, raw?: string): NextRequest {
  return new NextRequest("http://localhost/api/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });
}
function blockBucket(bucket: string) {
  mocks.rpc.mockImplementation(async (_fn: string, args: { p_bucket: string }) => ({ data: args.p_bucket !== bucket, error: null }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user = { id: "user-1", email: "alice@example.com" };
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.signInWithPassword.mockResolvedValue({ data: { session: { access_token: "temp-token" } }, error: null });
  mocks.updateUserById.mockResolvedValue({ data: {}, error: null });
  mocks.adminSignOut.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "current-token" } } });
});

describe("POST /api/auth/change-password", () => {
  it("requires a signed-in user", async () => {
    mocks.user = null;
    expect((await POST(post(GOOD))).status).toBe(401);
    mocks.user = { id: "user-1" }; // no email on the account
    expect((await POST(post(GOOD))).status).toBe(401);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it.each([
    ["missing fields", {}],
    ["no current password", { newPassword: GOOD.newPassword }],
    ["a weak new password", { ...GOOD, newPassword: "short" }],
    ["a new password with no symbol", { ...GOOD, newPassword: "Alllowercase1x" }],
    ["the same password again", { currentPassword: GOOD.newPassword, newPassword: GOOD.newPassword }],
    ["an absurdly long current password", { ...GOOD, currentPassword: "x".repeat(201) }],
  ])("rejects %s before checking anything", async (_label, body) => {
    expect((await POST(post(body))).status).toBe(400);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.updateUserById).not.toHaveBeenCalled();
  });

  it("rejects malformed json", async () => {
    expect((await POST(post(null, "{bad"))).status).toBe(400);
  });

  it("limits attempts per user and per IP, and never checks the password when limited", async () => {
    blockBucket("password_change_user");
    expect((await POST(post(GOOD))).status).toBe(429);
    blockBucket("password_change_ip");
    expect((await POST(post(GOOD))).status).toBe(429);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("keys the user bucket on the caller's id", async () => {
    await POST(post(GOOD));
    const call = mocks.rpc.mock.calls.find(([, args]) => args.p_bucket === "password_change_user");
    expect(call?.[1].p_identifier).toBe("user-1");
  });

  it("refuses a wrong current password and changes nothing", async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { message: "Invalid login credentials" } });
    const res = await POST(post(GOOD));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("invalid_current_password");
    expect(mocks.updateUserById).not.toHaveBeenCalled();
    expect(mocks.adminSignOut).not.toHaveBeenCalled();
  });

  it("verifies the current password against the caller's own email", async () => {
    await POST(post(GOOD));
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "alice@example.com", password: GOOD.currentPassword });
  });

  it("changes the password, closes the temporary session, and signs out other devices", async () => {
    const res = await POST(post(GOOD));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    expect(mocks.updateUserById).toHaveBeenCalledWith("user-1", { password: GOOD.newPassword });
    expect(mocks.adminSignOut).toHaveBeenCalledWith("temp-token", "local"); // the verification session
    expect(mocks.adminSignOut).toHaveBeenCalledWith("current-token", "others"); // everyone else
  });

  it("maps a weak-password refusal to 400 and other failures to 500, revoking nothing", async () => {
    mocks.updateUserById.mockResolvedValueOnce({ data: null, error: { code: "weak_password" } });
    const weak = await POST(post(GOOD));
    expect(weak.status).toBe(400);
    expect((await weak.json()).error).toBe("weak_password");

    mocks.updateUserById.mockResolvedValueOnce({ data: null, error: { code: "unexpected" } });
    expect((await POST(post(GOOD))).status).toBe(500);
    expect(mocks.adminSignOut).not.toHaveBeenCalledWith("current-token", "others");
  });

  it("still succeeds if cleanup or revocation fails after the password changed", async () => {
    mocks.adminSignOut.mockRejectedValue(new Error("boom"));
    mocks.getSession.mockRejectedValue(new Error("no session"));
    expect((await POST(post(GOOD))).status).toBe(200);
  });

  it("never echoes either password back", async () => {
    const text = await (await POST(post(GOOD))).text();
    expect(text).not.toContain(GOOD.currentPassword);
    expect(text).not.toContain(GOOD.newPassword);
    mocks.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { message: "bad" } });
    const failure = await (await POST(post(GOOD))).text();
    expect(failure).not.toContain(GOOD.currentPassword);
  });
});

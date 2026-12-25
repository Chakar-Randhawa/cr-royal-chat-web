import { describe, expect, it } from "vitest";
import { joinBlockedUsers } from "@/lib/blocked-users";

const rows = [
  { blocked_id: "a", created_at: "2026-01-01T00:00:00Z" },
  { blocked_id: "b", created_at: "2026-03-01T00:00:00Z" },
  { blocked_id: "c", created_at: "2026-02-01T00:00:00Z" },
];
const profiles = [
  { id: "a", username: "alice", avatar_color: "#111111" },
  { id: "b", username: "bob", avatar_color: "#222222" },
  { id: "c", username: "carol", avatar_color: "#333333" },
];

describe("joinBlockedUsers", () => {
  it("lists the most recently blocked first", () => {
    expect(joinBlockedUsers(rows, profiles).map((u) => u.username)).toEqual(["bob", "carol", "alice"]);
  });

  it("carries the profile's name and colour and the time of the block", () => {
    expect(joinBlockedUsers([rows[0]!], profiles)).toEqual([
      { id: "a", username: "alice", avatarColor: "#111111", blockedAt: "2026-01-01T00:00:00Z" },
    ]);
  });

  it("keeps a block whose profile can no longer be read, so it can still be undone", () => {
    const out = joinBlockedUsers([{ blocked_id: "ghost", created_at: "2026-01-01T00:00:00Z" }], profiles);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "ghost", username: "unknown user" });
    expect(out[0]?.avatarColor).toMatch(/^#/);
  });

  it("ignores profiles that are not in the block list", () => {
    expect(joinBlockedUsers([rows[0]!], profiles).map((u) => u.id)).toEqual(["a"]);
  });

  it("handles empty input", () => {
    expect(joinBlockedUsers([], [])).toEqual([]);
    expect(joinBlockedUsers([], profiles)).toEqual([]);
  });

  it("does not modify its inputs", () => {
    const rowsCopy = JSON.parse(JSON.stringify(rows));
    joinBlockedUsers(rows, profiles);
    expect(rows).toEqual(rowsCopy);
  });
});

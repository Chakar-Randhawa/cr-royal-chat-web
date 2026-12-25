import { describe, expect, it } from "vitest";
import { resolveShellRoute } from "@/lib/shell-routes";

describe("resolveShellRoute", () => {
  it.each([
    ["/dashboard/chat", "chats", false],
    ["/dashboard/chat/", "chats", false],
    ["/dashboard/chat/6f1c-room", "chats", true],
    ["/dashboard/status", "status", false],
    ["/dashboard/stories/create", "status", true],
    ["/dashboard/calls", "calls", false],
    ["/dashboard/settings", "settings", false],
    ["/dashboard/settings/appearance", "settings", true],
    ["/dashboard/settings/notifications", "settings", true],
    ["/dashboard/profile", "settings", true],
    ["/dashboard/quick-replies", "settings", true],
  ] as const)("%s → %s (detail: %s)", (path, section, hasDetail) => {
    expect(resolveShellRoute(path)).toEqual({ section, hasDetail });
  });

  it("ignores query strings, hashes and trailing slashes", () => {
    expect(resolveShellRoute("/dashboard/chat/abc/?x=1#top")).toEqual({
      section: "chats",
      hasDetail: true,
    });
  });

  it("does not confuse look-alike prefixes", () => {
    // "/dashboard/chats" must not be treated as "/dashboard/chat".
    expect(resolveShellRoute("/dashboard/chatroom")).toEqual({ section: "chats", hasDetail: false });
    expect(resolveShellRoute("/dashboard/settingsX")).toEqual({ section: "chats", hasDetail: false });
  });

  it("falls back to the chat list for unknown paths", () => {
    expect(resolveShellRoute("/dashboard")).toEqual({ section: "chats", hasDetail: false });
    expect(resolveShellRoute("/")).toEqual({ section: "chats", hasDetail: false });
    expect(resolveShellRoute("")).toEqual({ section: "chats", hasDetail: false });
  });
});

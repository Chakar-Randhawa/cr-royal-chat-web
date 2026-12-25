import { afterEach, describe, expect, it, vi } from "vitest";
import { buildIceServers, parseTurnServers } from "@/lib/webrtc-config";

afterEach(() => vi.restoreAllMocks());

describe("parseTurnServers", () => {
  it("returns every valid server in order", () => {
    const servers = parseTurnServers(
      JSON.stringify([
        { urls: "turn:a.example.com:3478", username: "u1", credential: "c1" },
        { urls: ["turn:b.example.com", "turns:b.example.com:443"], username: "u2", credential: "c2" },
      ])
    );
    expect(servers).toEqual([
      { urls: "turn:a.example.com:3478", username: "u1", credential: "c1" },
      { urls: ["turn:b.example.com", "turns:b.example.com:443"], username: "u2", credential: "c2" },
    ]);
  });

  it("allows credential-less STUN entries but rejects credential-less TURN", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const servers = parseTurnServers(
      JSON.stringify([{ urls: "stun:s.example.com" }, { urls: "turn:t.example.com" }])
    );
    expect(servers).toEqual([{ urls: "stun:s.example.com" }]);
  });

  it("drops non-ICE urls and garbage entries without throwing", () => {
    const servers = parseTurnServers(
      JSON.stringify([null, 5, "x", { urls: "http://evil.example" }, { urls: [] }, {}])
    );
    expect(servers).toEqual([]);
  });

  it("never throws on invalid JSON or non-array JSON", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(parseTurnServers("{not json")).toEqual([]);
    expect(parseTurnServers('{"urls":"turn:x"}')).toEqual([]);
    expect(parseTurnServers(undefined)).toEqual([]);
    expect(parseTurnServers("   ")).toEqual([]);
  });
});

describe("buildIceServers", () => {
  it("always includes the STUN fallbacks", () => {
    const urls = buildIceServers({}).map((s) => s.urls);
    expect(urls).toContain("stun:stun.l.google.com:19302");
    expect(urls).toContain("stun:stun1.l.google.com:19302");
  });

  it("combines the JSON list with the legacy trio (comma-separated url)", () => {
    const servers = buildIceServers({
      turnServers: JSON.stringify([{ urls: "turn:a.example.com", username: "u", credential: "c" }]),
      turnUrl: "turn:b.example.com:3478, turns:b.example.com:443",
      turnUsername: "lu",
      turnCredential: "lc",
    });
    expect(servers).toContainEqual({ urls: "turn:a.example.com", username: "u", credential: "c" });
    expect(servers).toContainEqual({
      urls: ["turn:b.example.com:3478", "turns:b.example.com:443"],
      username: "lu",
      credential: "lc",
    });
  });

  it("ignores an incomplete legacy trio", () => {
    expect(buildIceServers({ turnUrl: "turn:x", turnUsername: "u" })).toHaveLength(2);
  });
});

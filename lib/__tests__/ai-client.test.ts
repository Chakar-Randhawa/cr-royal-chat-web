import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateBusinessReply } from "@/lib/ai/client";
import { AiProviderError, isKeyLevelAiError } from "@/lib/ai/errors";
import { AllKeysExhaustedError } from "@/lib/failover-pool";

const params = { systemPrompt: "sys", history: [{ role: "user" as const, content: "hi" }] };

function okResponse(text: string) {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
    status: 200,
  });
}

function authHeaderOf(call: unknown[]): string {
  const init = call[1] as { headers: Record<string, string> };
  return init.headers.Authorization ?? "";
}

describe("isKeyLevelAiError", () => {
  it("is true for quota / auth / billing statuses and quota bodies", () => {
    for (const status of [401, 402, 403, 429]) {
      expect(isKeyLevelAiError(new AiProviderError(status, ""))).toBe(true);
    }
    expect(isKeyLevelAiError(new AiProviderError(400, '{"code":"insufficient_quota"}'))).toBe(true);
  });
  it("is false for outages, bad requests and non-provider errors", () => {
    expect(isKeyLevelAiError(new AiProviderError(500, ""))).toBe(false);
    expect(isKeyLevelAiError(new AiProviderError(503, ""))).toBe(false);
    expect(isKeyLevelAiError(new AiProviderError(400, "bad request"))).toBe(false);
    expect(isKeyLevelAiError(new Error("timeout"))).toBe(false);
  });
});

describe("generateBusinessReply key failover", () => {
  beforeEach(() => {
    process.env.AI_PROVIDER = "groq";
    delete process.env.AI_MODEL;
    delete process.env.AI_API_KEY;
    process.env.AI_API_KEYS = "key-one\nkey-two,key-three";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.AI_API_KEYS;
    delete process.env.AI_API_KEY;
  });

  it("falls through a 429 to the next key within one call", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(okResponse("  hello  "));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateBusinessReply(params)).resolves.toBe("hello");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authHeaderOf(fetchMock.mock.calls[0]!)).not.toBe(authHeaderOf(fetchMock.mock.calls[1]!));
  });

  it("does not try other keys on a provider 500", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("down", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateBusinessReply(params)).rejects.toBeInstanceOf(AiProviderError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws AllKeysExhaustedError when every key is rate limited", async () => {
    // Fresh key set so cooldown state from earlier tests cannot interfere.
    process.env.AI_API_KEYS = "ex-1,ex-2";
    const fetchMock = vi.fn().mockResolvedValue(new Response("limit", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateBusinessReply(params)).rejects.toBeInstanceOf(AllKeysExhaustedError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("still works with only the legacy AI_API_KEY", async () => {
    delete process.env.AI_API_KEYS;
    process.env.AI_API_KEY = "legacy-key";
    const fetchMock = vi.fn().mockResolvedValue(okResponse("legacy ok"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateBusinessReply(params)).resolves.toBe("legacy ok");
    expect(authHeaderOf(fetchMock.mock.calls[0]!)).toBe("Bearer legacy-key");
  });

  it("reports missing configuration clearly", async () => {
    delete process.env.AI_API_KEYS;
    await expect(generateBusinessReply(params)).rejects.toThrow(/AI_API_KEYS/);
  });

  it("rejects an unsupported provider", async () => {
    process.env.AI_PROVIDER = "nope";
    await expect(generateBusinessReply(params)).rejects.toThrow(/Unsupported AI_PROVIDER/);
  });
});

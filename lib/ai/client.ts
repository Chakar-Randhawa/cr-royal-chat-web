import "server-only";
import { parseKeyPool } from "@/lib/key-pool";
import { FailoverPool, withKeyFailover } from "@/lib/failover-pool";
import { AiProviderError, isKeyLevelAiError } from "@/lib/ai/errors";

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateReplyParams {
  systemPrompt: string;
  history: ConversationTurn[];
}

const PROVIDER_ENDPOINTS: Record<string, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
};

const DEFAULT_MODELS: Record<string, string> = {
  openai: "gpt-4o-mini",
  groq: "llama-3.3-70b-versatile",
};

const MAX_REPLY_TOKENS = 300;
const REQUEST_TIMEOUT_MS = 15_000;

let cachedPool: { signature: string; pool: FailoverPool } | null = null;

/**
 * Returns the process-wide key pool. Keys come from AI_API_KEYS (one
 * per line or comma-separated), falling back to the original single
 * AI_API_KEY. The pool is rebuilt only if the configured keys change,
 * so cooldown state survives across requests on a warm instance.
 */
function getKeyPool(): FailoverPool {
  const keys = parseKeyPool(process.env.AI_API_KEYS, process.env.AI_API_KEY);
  const signature = keys.join("\n");
  if (!cachedPool || cachedPool.signature !== signature) {
    cachedPool = { signature, pool: new FailoverPool(keys) };
  }
  return cachedPool.pool;
}

/**
 * OpenAI and Groq both implement the same Chat Completions request/
 * response shape (Groq is explicitly OpenAI-API-compatible) — so
 * supporting "OpenAI or Groq" per the brief doesn't need two separate
 * client implementations, just a swapped base URL, model default, and
 * API key, selected by the AI_PROVIDER environment variable.
 *
 * With several keys configured, a key-level failure (HTTP 429 /
 * insufficient_quota / 401 / 402 / 403) transparently falls through to
 * the next key within the same call. Provider outages, timeouts and
 * empty completions are NOT retried across keys.
 */
export async function generateBusinessReply(params: GenerateReplyParams): Promise<string> {
  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  const model = process.env.AI_MODEL || DEFAULT_MODELS[provider];
  const endpoint = PROVIDER_ENDPOINTS[provider];

  const pool = getKeyPool();
  if (pool.size === 0) {
    throw new Error("Missing AI_API_KEYS / AI_API_KEY environment variable.");
  }
  if (!endpoint || !model) {
    throw new Error(`Unsupported AI_PROVIDER "${provider}" — expected "openai" or "groq".`);
  }

  return withKeyFailover(pool, "AI", isKeyLevelAiError, (apiKey) =>
    requestCompletion({ endpoint, model, apiKey, params })
  );
}

async function requestCompletion(args: {
  endpoint: string;
  model: string;
  apiKey: string;
  params: GenerateReplyParams;
}): Promise<string> {
  const { endpoint, model, apiKey, params } = args;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: params.systemPrompt },
          ...params.history.map((turn) => ({ role: turn.role, content: turn.content })),
        ],
        max_tokens: MAX_REPLY_TOKENS,
        temperature: 0.6,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      throw new AiProviderError(response.status, errorBody);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };

    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      throw new Error("AI provider returned an empty completion.");
    }

    return reply;
  } finally {
    clearTimeout(timeout);
  }
}

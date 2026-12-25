/**
 * Error type + classification for AI provider calls. Kept free of
 * `server-only` so the classification logic can be unit-tested.
 */
export class AiProviderError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body: string) {
    super(`AI provider returned ${status}: ${body.slice(0, 300)}`);
    this.name = "AiProviderError";
    this.status = status;
    this.body = body;
  }
}

/**
 * True when the failure is about THIS KEY (quota exhausted, rate
 * limited, key revoked / unauthorised, billing problem) — i.e. a
 * different key might succeed. False for everything else: provider
 * 5xx outages, malformed requests, timeouts, empty completions —
 * switching keys can't fix those, so the caller should surface them
 * immediately instead of burning through the whole pool.
 */
export function isKeyLevelAiError(error: unknown): boolean {
  if (!(error instanceof AiProviderError)) return false;
  if ([401, 402, 403, 429].includes(error.status)) return true;
  return /insufficient_quota|rate_limit_exceeded/i.test(error.body);
}

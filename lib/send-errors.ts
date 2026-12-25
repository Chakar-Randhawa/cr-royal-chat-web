/**
 * Postgres codes for inserts the database will refuse every time, so
 * retrying is pointless: 42501 row-level security (e.g. a block), 23514
 * check, 23503 foreign key, 22001 value too long. Anything else (network,
 * expired token, server error) stays retryable.
 */
const PERMANENT_CODES = new Set(["42501", "23514", "23503", "22001"]);

export function isPermanentSendError(error: { code?: string } | null): boolean {
  return PERMANENT_CODES.has(error?.code ?? "");
}

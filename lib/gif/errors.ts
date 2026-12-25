export type GifErrorKind = "not_configured" | "rate_limited" | "busy" | "failed";

/** Maps what /api/gifs answered (status + `error` code) to what the picker should say. */
export function classifyGifError(status: number, errorCode: string | undefined): GifErrorKind {
  if (status === 503 && errorCode === "gifs_not_configured") return "not_configured";
  if (status === 429) return "rate_limited";
  if (status === 503) return "busy";
  return "failed";
}

export const GIF_ERROR_MESSAGES: Record<GifErrorKind, string> = {
  not_configured: "GIF search isn’t set up on this server. Stickers still work.",
  rate_limited: "You’re searching too fast. Wait a moment and try again.",
  busy: "GIFs are busy right now. Try again in a little while.",
  failed: "Couldn’t load GIFs. Check your connection and try again.",
};

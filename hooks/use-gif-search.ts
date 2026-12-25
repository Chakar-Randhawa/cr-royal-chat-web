"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { classifyGifError, type GifErrorKind } from "@/lib/gif/errors";
import type { GifItem, GifPage } from "@/lib/gif/giphy";

interface UseGifSearchResult {
  items: GifItem[];
  /** First page is loading (the previous results are cleared). */
  isLoading: boolean;
  /** A further page is loading (results stay on screen). */
  isLoadingMore: boolean;
  error: GifErrorKind | null;
  hasMore: boolean;
  loadMore: () => void;
  retry: () => void;
}

async function fetchPage(query: string, offset: number, signal: AbortSignal): Promise<GifPage> {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (offset > 0) params.set("offset", String(offset));

  const response = await fetch(`/api/gifs?${params.toString()}`, { signal });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new GifRequestError(classifyGifError(response.status, body.error));
  }
  return (await response.json()) as GifPage;
}

class GifRequestError extends Error {
  constructor(readonly kind: GifErrorKind) {
    super(kind);
  }
}

/**
 * GIF results for `query` (trending when empty), loaded page by page.
 * Only fetches while `enabled`, so a closed picker costs nothing.
 * A newer query or a closed picker cancels the request in flight and
 * any answer that still slips through is ignored.
 */
export function useGifSearch(query: string, enabled: boolean): UseGifSearchResult {
  const [items, setItems] = useState<GifItem[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<GifErrorKind | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const controllerRef = useRef<AbortController | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const requestId = ++requestRef.current;

    setIsLoading(true);
    setIsLoadingMore(false);
    setError(null);
    setItems([]);
    setNextOffset(null);

    fetchPage(query, 0, controller.signal)
      .then((page) => {
        if (requestId !== requestRef.current) return;
        setItems(page.items);
        setNextOffset(page.nextOffset);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        setError(caught instanceof GifRequestError ? caught.kind : "failed");
      })
      .finally(() => {
        if (requestId === requestRef.current) setIsLoading(false);
      });

    return () => controller.abort();
  }, [query, enabled, retryToken]);

  const loadMore = useCallback(() => {
    if (nextOffset === null || isLoading || isLoadingMore) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    const requestId = ++requestRef.current;
    setIsLoadingMore(true);
    setError(null);

    fetchPage(query, nextOffset, controller.signal)
      .then((page) => {
        if (requestId !== requestRef.current) return;
        setItems((previous) => {
          const seen = new Set(previous.map((item) => item.id));
          return [...previous, ...page.items.filter((item) => !seen.has(item.id))];
        });
        setNextOffset(page.nextOffset);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        setError(caught instanceof GifRequestError ? caught.kind : "failed");
      })
      .finally(() => {
        if (requestId === requestRef.current) setIsLoadingMore(false);
      });
  }, [query, nextOffset, isLoading, isLoadingMore]);

  const retry = useCallback(() => setRetryToken((token) => token + 1), []);

  return { items, isLoading, isLoadingMore, error, hasMore: nextOffset !== null, loadMore, retry };
}

"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Loader2, Search, X } from "lucide-react";
import { GifIllustration } from "@/components/illustrations/illustrations";
import { GifGridSkeleton } from "@/components/skeletons/skeletons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useGifSearch } from "@/hooks/use-gif-search";
import { GIF_ERROR_MESSAGES } from "@/lib/gif/errors";
import { gifToMedia } from "@/lib/gif/giphy";
import { STICKER_SECTIONS, stickerToMedia } from "@/lib/stickers";
import type { MessageMedia } from "@/lib/chat-types";
import { cn } from "@/lib/utils";

type Tab = "stickers" | "gifs";

interface StickerGifPickerProps {
  onPick: (media: MessageMedia) => void;
  onClose: () => void;
  /** The button that opens the picker; clicks on it are the toggle's business, not "outside". */
  anchorRef: RefObject<HTMLElement>;
}

const SEARCH_DEBOUNCE_MS = 350;

export function StickerGifPicker({ onPick, onClose, anchorRef }: StickerGifPickerProps) {
  const [tab, setTab] = useState<Tab>("stickers");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  // Debounce so typing does not spend one request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [anchorRef, onClose]);

  // Escape closes the picker wherever the focus is (it usually stays on the
  // button that opened it). Listening in the capture phase and stopping the
  // event means that while a reply is being composed, the first Escape
  // closes only the picker — not the reply as well.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
      anchorRef.current?.focus();
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [anchorRef, onClose]);

  const gifs = useGifSearch(query, tab === "gifs");

  return (
    <div
      ref={panelRef}
      role="region"
      aria-label="Stickers and GIFs"
      className="mx-3 mb-2 flex h-72 max-h-[45vh] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lg"
    >
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <div role="tablist" aria-label="Picker" className="flex flex-1 gap-1">
          {(["stickers", "gifs"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                tab === name ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {name === "stickers" ? "Stickers" : "GIFs"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close stickers and GIFs"
          className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === "stickers" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" role="tabpanel" aria-label="Stickers">
          {STICKER_SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="px-1 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {section.title}
              </h3>
              <div className="grid grid-cols-5 gap-1 sm:grid-cols-6 md:grid-cols-8">
                {section.stickers.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => onPick(stickerToMedia(sticker))}
                    aria-label={`Send sticker: ${sticker.label}`}
                    className="rounded-lg p-1 transition-transform hover:scale-105 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVGs; the image optimiser adds nothing */}
                    <img src={`/stickers/${sticker.id}.svg`} alt="" width={64} height={64} loading="lazy" className="h-auto w-full" />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col" role="tabpanel" aria-label="GIFs">
          <div className="relative px-2 pt-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 mt-1 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search GIFs"
              aria-label="Search GIFs"
              maxLength={80}
              className="w-full rounded-lg border border-input bg-secondary py-1.5 pl-8 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {gifs.error && gifs.items.length === 0 ? (
              <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted-foreground">
                <p>{GIF_ERROR_MESSAGES[gifs.error]}</p>
                {gifs.error !== "not_configured" && (
                  <Button type="button" variant="outline" size="sm" onClick={gifs.retry}>
                    Try again
                  </Button>
                )}
              </div>
            ) : gifs.isLoading ? (
              <GifGridSkeleton />
            ) : gifs.items.length === 0 ? (
              <EmptyState compact illustration={<GifIllustration className="h-20 w-auto" />} title="No GIFs found." description="Try another word." />
            ) : (
              <>
                <div className="columns-2 gap-1 sm:columns-3">
                  {gifs.items.map((gif) => (
                    <button
                      key={gif.id}
                      type="button"
                      onClick={() => onPick(gifToMedia(gif))}
                      aria-label={`Send GIF: ${gif.title || "untitled"}`}
                      className="mb-1 block w-full break-inside-avoid overflow-hidden rounded-md bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      style={{ aspectRatio: `${gif.width} / ${gif.height}` }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- remote GIPHY CDN image, already optimised */}
                      <img
                        src={gif.previewUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                {gifs.error && (
                  <p role="alert" className="py-1 text-center text-xs text-destructive">
                    {GIF_ERROR_MESSAGES[gifs.error]}
                  </p>
                )}
                {gifs.hasMore && (
                  <div className="flex justify-center py-2">
                    <Button type="button" variant="outline" size="sm" onClick={gifs.loadMore} disabled={gifs.isLoadingMore}>
                      {gifs.isLoadingMore ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Loading more" /> : "Load more"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          <p className="border-t border-border px-3 py-1 text-center text-[10px] text-muted-foreground">
            Powered by GIPHY · GIFs load from GIPHY’s servers
          </p>
        </div>
      )}
    </div>
  );
}

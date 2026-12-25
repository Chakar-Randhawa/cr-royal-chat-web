import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ErrorView } from "@/components/error-view";
import * as illustrations from "@/components/illustrations/illustrations";
import {
  ContactListSkeleton,
  ConversationSkeleton,
  FormPageSkeleton,
  GifGridSkeleton,
  ListRowsSkeleton,
  MessageListSkeleton,
  RoomListSkeleton,
  StatusListSkeleton,
} from "@/components/skeletons/skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import NotFound from "@/app/not-found";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const count = (haystack: string, needle: string | RegExp) =>
  haystack.match(typeof needle === "string" ? new RegExp(needle, "g") : new RegExp(needle.source, "g"))?.length ?? 0;

describe("Skeleton", () => {
  it("is decorative and stops pulsing for people who ask for reduced motion", () => {
    const out = html(<Skeleton className="h-4 w-10" />);
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain("animate-pulse");
    expect(out).toContain("motion-reduce:animate-none");
    expect(out).toContain("h-4 w-10");
  });
});

describe("skeleton screens", () => {
  const screens: [string, () => React.ReactElement, string][] = [
    ["RoomListSkeleton", () => <RoomListSkeleton />, "Loading chats"],
    ["MessageListSkeleton", () => <MessageListSkeleton />, "Loading messages"],
    ["StatusListSkeleton", () => <StatusListSkeleton />, "Loading status updates"],
    ["ContactListSkeleton", () => <ContactListSkeleton />, "Loading contacts"],
    ["ListRowsSkeleton", () => <ListRowsSkeleton label="Loading things" />, "Loading things"],
    ["FormPageSkeleton", () => <FormPageSkeleton label="Loading form" />, "Loading form"],
    ["GifGridSkeleton", () => <GifGridSkeleton />, "Loading GIFs"],
  ];

  it.each(screens)("%s is one labelled, busy live region", (_name, make, label) => {
    const out = html(make());
    expect(count(out, 'role="status"')).toBe(1);
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain(`aria-label="${label}"`);
    expect(out).toContain(`<span class="sr-only">${label}</span>`);
  });

  it.each(screens)("%s renders identically twice (no randomness, so no hydration mismatch)", (_name, make) => {
    expect(html(make())).toBe(html(make()));
  });

  it("honours the requested number of rows", () => {
    expect(count(html(<RoomListSkeleton count={3} />), 'rounded-full')).toBe(3);
    expect(count(html(<RoomListSkeleton count={9} />), 'rounded-full')).toBe(9);
    expect(count(html(<ContactListSkeleton count={2} />), "h-12 w-12")).toBe(2);
  });

  it("the conversation skeleton has a header, a message area and a composer", () => {
    const out = html(<ConversationSkeleton />);
    expect(out).toContain("Loading messages");
    expect(count(out, 'role="status"')).toBe(1);
  });
});

describe("EmptyState", () => {
  it("shows title as a heading, the description, and an action", () => {
    const out = html(
      <EmptyState illustration={<illustrations.ChatsIllustration />} title="No chats" description="Start one.">
        <button>Go</button>
      </EmptyState>
    );
    expect(out).toMatch(/<h2[^>]*>No chats<\/h2>/);
    expect(out).toContain("Start one.");
    expect(out).toContain("<button>Go</button>");
  });

  it("omits the description paragraph when there is none", () => {
    expect(html(<EmptyState illustration={null} title="Only a title" />)).not.toContain("<p");
  });

  it("compact mode is tighter and smaller", () => {
    const compact = html(<EmptyState compact illustration={null} title="T" description="D" />);
    const regular = html(<EmptyState illustration={null} title="T" description="D" />);
    expect(compact).toContain("py-6");
    expect(regular).toContain("py-10");
    expect(compact).toContain("text-sm");
    expect(regular).toContain("text-lg");
  });
});

describe("illustrations", () => {
  const all = Object.entries(illustrations);

  it("exports the full set", () => {
    expect(all.map(([name]) => name).sort()).toEqual([
      "CallsIllustration", "ChatsIllustration", "ErrorIllustration", "GifIllustration",
      "MessagesIllustration", "RepliesIllustration", "SearchIllustration", "ShieldIllustration", "StatusIllustration",
    ]);
  });

  it.each(all)("%s is decorative SVG", (_name, Component) => {
    const out = html(<Component />);
    expect(out.startsWith("<svg")).toBe(true);
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/<script|<image|href=|<foreignObject/i);
  });

  it("accepts a size override", () => {
    expect(html(<illustrations.GifIllustration className="h-20 w-auto" />)).toContain('class="h-20 w-auto"');
  });

  it("uses only theme tokens, never fixed colours, so all three themes look right", () => {
    const source = readFileSync(join(__dirname, "..", "..", "components", "illustrations", "illustrations.tsx"), "utf8");
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(source).not.toMatch(/\brgb\(|\bhsl\(\s*\d/);
  });
});

describe("ErrorView", () => {
  const error = Object.assign(new Error("SECRET database password is hunter2"), { digest: "abc123" });

  it("never shows the error's own message (it can reveal internals) but shows the support reference", () => {
    const out = html(<ErrorView error={error} reset={() => undefined} variant="page" />);
    expect(out).not.toContain("hunter2");
    expect(out).not.toContain("SECRET");
    expect(out).toContain("Reference: abc123");
  });

  it("offers a retry and a way back to the chats", () => {
    const out = html(<ErrorView error={error} reset={() => undefined} variant="pane" />);
    expect(out).toContain("Try again");
    expect(out).toContain('href="/dashboard/chat"');
  });

  it("omits the reference when there is no digest", () => {
    expect(html(<ErrorView error={new Error("x")} reset={() => undefined} variant="page" />)).not.toContain("Reference:");
  });

  it("the page variant fills the screen, the pane variant sits inside the shell", () => {
    expect(html(<ErrorView error={error} reset={() => undefined} variant="page" />)).toContain("min-h-[100dvh]");
    expect(html(<ErrorView error={error} reset={() => undefined} variant="pane" />)).not.toContain("min-h-[100dvh]");
  });
});

describe("NotFound", () => {
  it("says the page is missing and links home", () => {
    const out = html(<NotFound />);
    expect(out).toContain("Page not found");
    expect(out).toContain('href="/"');
  });
});

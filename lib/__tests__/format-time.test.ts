import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "@/lib/format-time";
import { formatBadgeCount } from "@/components/shell/nav-items";

const NOW = Date.parse("2026-06-01T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("formatRelativeTime", () => {
  it.each([
    [0, "just now"],
    [59_999, "just now"],
    [60_000, "1m ago"],
    [59 * 60_000, "59m ago"],
    [60 * 60_000, "1h ago"],
    [23 * 3_600_000, "23h ago"],
    [24 * 3_600_000, "1d ago"],
    [3 * 86_400_000, "3d ago"],
    // Partial units must round DOWN, never up.
    [90_000, "1m ago"],
    [119_999, "1m ago"],
    [59 * 60_000 + 59_999, "59m ago"],
    [90 * 60_000, "1h ago"],
    [47 * 3_600_000 + 59 * 60_000, "1d ago"],
  ])("%i ms ago → %s", (ms, expected) => {
    expect(formatRelativeTime(ago(ms), NOW)).toBe(expected);
  });

  it("treats clock-skewed future timestamps as just now", () => {
    expect(formatRelativeTime(ago(-5 * 60_000), NOW)).toBe("just now");
  });

  it("returns an empty string for an invalid date", () => {
    expect(formatRelativeTime("not a date", NOW)).toBe("");
    expect(formatRelativeTime("", NOW)).toBe("");
  });
});

describe("formatBadgeCount", () => {
  it("caps large counts", () => {
    expect(formatBadgeCount(1)).toBe("1");
    expect(formatBadgeCount(99)).toBe("99");
    expect(formatBadgeCount(100)).toBe("99+");
    expect(formatBadgeCount(12345)).toBe("99+");
  });
});

import { formatLastSeen } from "@/lib/format-time";

describe("formatLastSeen", () => {
  const seen = (msAgo: number) => new Date(NOW - msAgo).toISOString();

  it("online and away ignore the timestamp", () => {
    expect(formatLastSeen("online", null, NOW)).toBe("Online");
    expect(formatLastSeen("away", seen(5 * 60_000), NOW)).toBe("Away");
  });

  it("says only 'Offline' when there is no last-seen time (a person who hides it)", () => {
    expect(formatLastSeen("offline", null, NOW)).toBe("Offline");
    expect(formatLastSeen("offline", "not a date", NOW)).toBe("Offline");
  });

  it.each([
    [10_000, "Last seen just now"],
    [5 * 60_000, "Last seen 5m ago"],
    [59 * 60_000, "Last seen 59m ago"],
    [60 * 60_000, "Last seen 1h ago"],
    [23 * 3_600_000, "Last seen 23h ago"],
    [24 * 3_600_000, "Last seen 1d ago"],
    [10 * 86_400_000, "Last seen 10d ago"],
  ])("offline %i ms ago → %s", (ms, expected) => {
    expect(formatLastSeen("offline", seen(ms), NOW)).toBe(expected);
  });

  it("treats a future timestamp (clock skew) as just now", () => {
    expect(formatLastSeen("offline", seen(-60_000), NOW)).toBe("Last seen just now");
  });
});

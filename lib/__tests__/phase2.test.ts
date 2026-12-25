import { describe, expect, it } from "vitest";
import { wrapSelection } from "../format-text";

describe("wrapSelection", () => {
  it("wraps the selected word and keeps it selected", () => {
    expect(wrapSelection("say hi now", 4, 6, "**")).toEqual({ value: "say **hi** now", start: 6, end: 8 });
  });
  it("places the cursor between markers with no selection", () => {
    expect(wrapSelection("", 0, 0, "`")).toEqual({ value: "``", start: 1, end: 1 });
  });
});

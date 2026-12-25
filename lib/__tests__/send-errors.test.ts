import { describe, expect, it } from "vitest";
import { isPermanentSendError } from "../send-errors";

describe("isPermanentSendError", () => {
  it("does not retry a row-level security refusal", () => {
    expect(isPermanentSendError({ code: "42501" })).toBe(true);
  });
  it("retries network, auth and unknown errors", () => {
    for (const error of [null, {}, { code: "" }, { code: "PGRST301" }]) {
      expect(isPermanentSendError(error)).toBe(false);
    }
  });
});

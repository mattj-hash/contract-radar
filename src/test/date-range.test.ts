import { describe, expect, it } from "vitest";
import { formatCheckbookEndDateRange, parseCheckbookEndDateRange } from "@/lib/checkbook/date-range";

describe("Checkbook snapshot end-date range", () => {
  it("parses optional one-sided and bounded YYYY-MM-DD ranges", () => {
    expect(parseCheckbookEndDateRange(undefined, undefined)).toBeUndefined();
    expect(parseCheckbookEndDateRange("2026-08-01", undefined)).toEqual({ from: "2026-08-01" });
    expect(parseCheckbookEndDateRange("2026-08-01", "2027-06-30")).toEqual({
      from: "2026-08-01",
      to: "2027-06-30",
    });
    expect(formatCheckbookEndDateRange({ from: "2026-08-01", to: "2027-06-30" })).toBe(
      "end dates 2026-08-01 to 2027-06-30",
    );
  });

  it("rejects malformed, impossible, and reversed ranges before a request", () => {
    expect(() => parseCheckbookEndDateRange("08/01/2026", undefined)).toThrow("YYYY-MM-DD");
    expect(() => parseCheckbookEndDateRange("2026-02-30", undefined)).toThrow("valid calendar date");
    expect(() => parseCheckbookEndDateRange("2027-01-01", "2026-12-31")).toThrow(
      "from must be on or before to",
    );
  });
});

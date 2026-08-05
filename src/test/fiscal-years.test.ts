import { describe, expect, it } from "vitest";
import { getCurrentNycFiscalYear, getNycFiscalYearOptions } from "@/lib/checkbook/fiscal-years";

describe("NYC fiscal-year options", () => {
  it("rolls over at midnight July 1 in New York", () => {
    expect(getCurrentNycFiscalYear(new Date("2026-07-01T03:59:59Z"))).toBe(2026);
    expect(getCurrentNycFiscalYear(new Date("2026-07-01T04:00:00Z"))).toBe(2027);
  });

  it("includes FY2027 and recent prior years in stable descending order in August 2026", () => {
    expect(getNycFiscalYearOptions(new Date("2026-08-04T16:00:00Z"), 6)).toEqual([
      "2027",
      "2026",
      "2025",
      "2024",
      "2023",
      "2022",
    ]);
  });

  it("rejects invalid dates and option counts", () => {
    expect(() => getCurrentNycFiscalYear(new Date("invalid"))).toThrow("invalid date");
    expect(() => getNycFiscalYearOptions(new Date("2026-08-04T16:00:00Z"), 0)).toThrow("1 to 20");
  });
});

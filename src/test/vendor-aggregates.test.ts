import { describe, expect, it } from "vitest";
import { buildVendorAggregateMap } from "@/lib/data/vendor-aggregates";

describe("vendor aggregates", () => {
  it("counts every supporting row without a 5,000-row ceiling", () => {
    const contracts = Array.from({ length: 5_001 }, () => ({
      prime_vendor_id: "vendor-1",
      current_amount: 2,
      end_date: "2026-12-01",
    }));
    const aggregates = buildVendorAggregateMap(
      ["vendor-1"],
      contracts,
      [{ sub_vendor_id: "vendor-1" }, { sub_vendor_id: "vendor-1" }],
      [
        { prime_vendor_id: "vendor-1", fit_score: 80 },
        { prime_vendor_id: "vendor-1", fit_score: 79 },
      ],
      new Date("2026-08-04T12:00:00Z"),
    );

    expect(aggregates.get("vendor-1")).toEqual({
      totalContracts: 5_001,
      totalCurrentAmount: 10_002,
      expiringContracts: 5_001,
      highScoreOpportunities: 1,
      subvendorCount: 2,
    });
  });

  it("ignores rows outside the visible vendor set", () => {
    const aggregates = buildVendorAggregateMap(
      ["visible"],
      [{ prime_vendor_id: "hidden", current_amount: 10, end_date: null }],
      [{ sub_vendor_id: "hidden" }],
      [{ prime_vendor_id: "hidden", fit_score: 100 }],
    );

    expect(aggregates.get("visible")?.totalContracts).toBe(0);
  });
});

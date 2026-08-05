import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { RadarDataset } from "@/lib/radar/types";

describe("packaged procurement radar", () => {
  it("contains qualified official records and no known semantic false positives", async () => {
    const compressed = await readFile(join(process.cwd(), "data", "procurement-radar.json.gz"));
    const dataset = JSON.parse(gunzipSync(compressed).toString("utf8")) as RadarDataset;
    const direct = dataset.opportunities.filter((item) => item.lane === "bid_now");
    const market = dataset.opportunities.filter((item) => item.lane === "market_watch");

    expect(dataset.opportunities.length).toBeGreaterThan(100);
    expect(new Set(dataset.sources.map((source) => source.id))).toEqual(
      new Set(["nyc_city_record", "passport_public", "mocs_procurement_plan"]),
    );
    expect(direct.map((item) => item.title)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Food Service Facility"),
        "N.Y.C. Groceries Operator(s)",
      ]),
    );
    expect(market.some((item) => item.title === "Catering Services" && item.incumbentVendor === "Make it Zesty LLC")).toBe(true);
    expect(dataset.opportunities.some((item) => item.title.includes("MAIL FULFILLMENT"))).toBe(false);
    expect(dataset.opportunities.some((item) => item.title.includes("Co-Digestion and Renewable Natural Gas"))).toBe(false);
    expect(dataset.opportunities.some((item) => item.title.includes("Advertising for Public Education"))).toBe(false);
  });
});

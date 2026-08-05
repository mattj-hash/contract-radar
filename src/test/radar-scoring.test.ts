import { describe, expect, it } from "vitest";
import { scoreRadarOpportunity, shouldIncludeRadarOpportunity } from "@/lib/radar/scoring";
import type { RadarInput } from "@/lib/radar/types";

const asOf = new Date("2026-08-05T12:00:00Z");

describe("procurement radar scoring", () => {
  it("puts an active food-service operating RFP in the bid-now lane", () => {
    const result = scoreRadarOpportunity(
      input({
        title: "Operation and maintenance of a food service facility",
        summary: "The selected operator will operate the food service facility and clubhouse.",
        agency: "Parks and Recreation",
        dueAt: "2026-08-21T15:00:00-04:00",
        procurementMethod: "Request for Proposals",
      }),
      asOf,
    );

    expect(result.lane).toBe("bid_now");
    expect(result.priority).toBe("critical");
    expect(result.confidence).toBe("high");
    expect(result.evidence.matchedFoodKeywords).toContain("food service");
  });

  it("treats a released shelter procurement as a prime-partner path, not proven food scope", () => {
    const result = scoreRadarOpportunity(
      input({
        kind: "passport_release",
        status: "released_no_deadline",
        title: "Shelter and Overnight Facilities for Homeless Families",
        summary: "PASSPort lists this shelter opportunity as Released.",
        agency: "Department of Homeless Services",
        dueAt: null,
      }),
      asOf,
    );

    expect(result.lane).toBe("partner_path");
    expect(result.confidence).toBe("medium");
    expect(result.evidence.directEvidence).toEqual([]);
    expect(result.evidence.inferences.join(" ")).toContain("does not prove");
  });

  it("keeps cafeteria construction adjacent instead of calling it a direct meal contract", () => {
    const result = scoreRadarOpportunity(
      input({
        title: "Job Order Contract for Cafeteria Experience Enhancement",
        summary: "Construction and renovation for cafeteria improvements supporting school meal programs.",
        agency: "Education",
        dueAt: "2026-08-19T14:00:00-04:00",
      }),
      asOf,
    );

    expect(result.lane).toBe("adjacent");
    expect(result.confidence).toBe("low");
    expect(result.evidence.matchedAdjacentKeywords).toContain("cafeteria experience");
  });

  it("does not match meal inside email or produce inside produced", () => {
    const mail = scoreRadarOpportunity(
      input({
        title: "Overflow Mail Fulfillment Services",
        summary: "The vendor will produce email newsletters for the City Council and distribute direct mail.",
        agency: "City Council",
      }),
      asOf,
    );
    const waste = scoreRadarOpportunity(
      input({
        title: "Co-Digestion and Renewable Natural Gas Advisory Services",
        summary: "Advisory work for food waste and renewable natural gas production.",
        agency: "Environmental Protection",
      }),
      asOf,
    );

    expect(mail.evidence.matchedFoodKeywords).toEqual([]);
    expect(waste.evidence.matchedFoodKeywords).toEqual([]);
    expect(shouldIncludeRadarOpportunity(mail)).toBe(false);
    expect(shouldIncludeRadarOpportunity(waste)).toBe(false);
  });

  it("keeps an unknown contact unknown while recommending only a role", () => {
    const result = scoreRadarOpportunity(
      input({
        title: "Citywide prepared meal delivery services",
        summary: "A vendor will provide prepared meals and meal delivery.",
        contact: null,
      }),
      asOf,
    );

    expect(result.contact).toBeNull();
    expect(result.recommendedTargetRole).toBe("Agency procurement lead");
    expect(JSON.stringify(result)).not.toContain("@example");
  });

  it("puts a future meal procurement plan in capture-ahead", () => {
    const result = scoreRadarOpportunity(
      input({
        kind: "forecast",
        status: "forecast",
        title: "Breakfast, Lunch and Dinner Meals at NSCC",
        summary: "The official plan forecasts breakfast, lunch, and dinner meal service.",
        dueAt: null,
        anticipatedStartAt: "2027-01-01",
      }),
      asOf,
    );

    expect(result.lane).toBe("capture_ahead");
    expect(result.priority).toBe("high");
    expect(result.evidence.inferences.join(" ")).toContain("forecast");
  });
});

function input(overrides: Partial<RadarInput>): RadarInput {
  return {
    id: "test-record",
    source: "nyc_city_record",
    sourceRecordId: "test-record",
    sourceUrl: "https://data.cityofnewyork.us/resource/dg92-zbpx.json?request_id=test-record",
    kind: "solicitation",
    status: "open",
    title: "Test procurement",
    agency: "Department of Homeless Services",
    summary: "",
    category: null,
    program: null,
    procurementMethod: null,
    pin: null,
    publishedAt: "2026-08-01",
    dueAt: "2026-10-01T14:00:00-04:00",
    anticipatedStartAt: null,
    anticipatedEndAt: null,
    amount: null,
    incumbentVendor: null,
    contact: null,
    documentUrls: [],
    ...overrides,
  };
}

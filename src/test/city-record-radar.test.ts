import { describe, expect, it } from "vitest";
import {
  buildCurrentSolicitationsQuery,
  buildRecentAwardsQuery,
  CITY_RECORD_CURRENT_SOLICITATIONS_VIEW_ID,
  CITY_RECORD_DATASET_ID,
  toRadarInput,
} from "@/lib/radar/city-record";

describe("NYC City Record radar client", () => {
  it("builds bounded official solicitations and award queries", () => {
    const asOf = new Date("2026-08-05T12:00:00Z");
    const solicitations = buildCurrentSolicitationsQuery(asOf);
    const awards = buildRecentAwardsQuery(asOf);

    expect(solicitations.hostname).toBe("data.cityofnewyork.us");
    expect(solicitations.pathname).toBe(`/resource/${CITY_RECORD_CURRENT_SOLICITATIONS_VIEW_ID}.json`);
    expect(solicitations.searchParams.get("$where")).toContain("due_date >= '2026-08-05");
    expect(solicitations.searchParams.get("$where")).toContain("due_date <= '2028-01-27");
    expect(awards.pathname).toBe(`/resource/${CITY_RECORD_DATASET_ID}.json`);
    expect(awards.searchParams.get("$where")).toContain("type_of_notice_description in ('Award','Intent to Award')");
  });

  it("normalizes missing fields and preserves only an official notice contact", () => {
    const result = toRadarInput({
      request_id: 123,
      short_title: "Prepared Meals",
      agency_name: "Homeless Services",
      type_of_notice_description: "Solicitation",
      additional_description_1: "<p>Fresh &amp; culturally responsive meals.</p>",
      due_date: "2026-09-10T14:00:00.000",
      contact_name: "Official Buyer",
      email: "buyer@agency.nyc.gov",
      contract_amount: "$1,250,000",
    });

    expect(result.id).toBe("city-record-123");
    expect(result.summary).toBe("Fresh & culturally responsive meals.");
    expect(result.amount).toBe(1_250_000);
    expect(result.contact).toEqual({
      name: "Official Buyer",
      email: "buyer@agency.nyc.gov",
      phone: null,
      provenance: "official_notice",
    });
    expect(result.incumbentVendor).toBeNull();
  });

  it("does not invent a contact when the source has none", () => {
    const result = toRadarInput({ request_id: "empty", short_title: "Meal services" });

    expect(result.contact).toBeNull();
    expect(result.agency).toBe("Unknown NYC agency");
  });
});

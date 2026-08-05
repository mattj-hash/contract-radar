import { describe, expect, it } from "vitest";
import { buildOutreachPacketMarkdown, buildProposalSkeletonMarkdown } from "@/lib/radar/markdown";
import { scoreRadarOpportunity } from "@/lib/radar/scoring";
import type { RadarInput } from "@/lib/radar/types";

describe("radar packet generation", () => {
  it("uses placeholders when no official or manual contact exists", () => {
    const packet = buildOutreachPacketMarkdown(opportunity({ contact: null }));

    expect(packet).toContain("Hi [Name]");
    expect(packet).toContain("I am not assuming");
    expect(packet).not.toMatch(/[a-z0-9._%+-]+@example\.com/i);
  });

  it("may use a contact only when it came from the official notice", () => {
    const packet = buildOutreachPacketMarkdown(
      opportunity({
        contact: {
          name: "Official Buyer",
          email: "buyer@agency.nyc.gov",
          phone: null,
          provenance: "official_notice",
        },
      }),
    );

    expect(packet).toContain("Hi Official Buyer");
  });

  it("keeps scope, menus, volume, and pricing as proposal placeholders", () => {
    const packet = buildProposalSkeletonMarkdown(opportunity({ contact: null }));

    expect(packet).toContain("Sites: [Not published / confirm]");
    expect(packet).toContain("Daily volume: [Not published / confirm]");
    expect(packet).toContain("[Develop only after dietary");
    expect(packet).toContain("[price]");
    expect(packet).not.toContain("residents per day");
  });
});

function opportunity(overrides: Partial<RadarInput>) {
  const input: RadarInput = {
    id: "packet-test",
    source: "nyc_city_record",
    sourceRecordId: "packet-test",
    sourceUrl: "https://data.cityofnewyork.us/resource/dg92-zbpx.json?request_id=packet-test",
    kind: "solicitation",
    status: "open",
    title: "Prepared meal delivery services",
    agency: "Department of Homeless Services",
    summary: "The selected vendor will provide prepared meals and meal delivery.",
    category: "Human Services",
    program: null,
    procurementMethod: "Request for Proposals",
    pin: "TEST-PIN",
    publishedAt: "2026-08-01",
    dueAt: "2026-09-15T14:00:00-04:00",
    anticipatedStartAt: null,
    anticipatedEndAt: null,
    amount: null,
    incumbentVendor: null,
    contact: null,
    documentUrls: [],
    ...overrides,
  };
  return scoreRadarOpportunity(input, new Date("2026-08-05T12:00:00Z"));
}

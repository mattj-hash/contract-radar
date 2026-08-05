import { describe, expect, it } from "vitest";
import { buildDashboardIntelligence, type DashboardOpportunity } from "@/lib/data/dashboard-intelligence";

describe("dashboard intelligence", () => {
  it("shows each prime contract only once in ranked queues", () => {
    const today = new Date("2026-08-04T12:00:00Z");
    const intelligence = buildDashboardIntelligence(
      [
        opportunity("a", "CT-FOOD-1", "Vendor One", "2026-08-30", 95),
        opportunity("b", "CT-FOOD-1", "Vendor One", "2026-08-30", 90),
        opportunity("c", "CT-FOOD-2", "Vendor Two", "2026-09-15", 85),
      ],
      today,
    );

    expect(intelligence.commandQueue.map((item) => item.contract?.source_contract_id)).toEqual([
      "CT-FOOD-1",
      "CT-FOOD-2",
    ]);
    expect(intelligence.topOpportunities.map((item) => item.contract?.source_contract_id)).toEqual([
      "CT-FOOD-1",
      "CT-FOOD-2",
    ]);
  });
});

function opportunity(
  id: string,
  sourceContractId: string,
  primeVendorName: string,
  endDate: string,
  fitScore: number,
) {
  return {
    id,
    contract_id: `contract-${id}`,
    prime_vendor_id: `vendor-${id}`,
    opportunity_type: "Direct Food Contract",
    status: "contact_research",
    fit_score: fitScore,
    food_probability: 90,
    expiration_stage: "urgent",
    days_until_end: 1,
    evidence: {},
    recommended_action: "Research contact",
    recommended_target_role: "Procurement Lead",
    priority: "high",
    owner: null,
    next_step_date: null,
    created_at: "2026-08-01T00:00:00Z",
    updated_at: "2026-08-01T00:00:00Z",
    contactCount: 0,
    contract: {
      source_contract_id: sourceContractId,
      prime_vendor_name: primeVendorName,
      end_date: endDate,
      contracting_agency: "Department for the Aging",
      current_amount: 2_000_000,
      includes_subvendors: false,
    },
  } as DashboardOpportunity;
}

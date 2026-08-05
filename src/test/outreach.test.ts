import { describe, expect, it } from "vitest";
import { buildOutreachPacket } from "@/lib/packets/outreach-template";
import type { Database } from "@/lib/database.types";

type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];

describe("outreach packet generation", () => {
  it("uses placeholders and explicit unknown-contact language when no manual contact exists", () => {
    const packet = buildOutreachPacket(makeOpportunity(), makeContract(), null);

    expect(packet.short_email).toContain("Hi [Name],");
    expect(packet.evidence_summary).toContain("Actual contact person unknown");
    expect(packet.short_email).not.toMatch(/[A-Z][a-z]+@[a-z]+\.com/);
    expect(packet.long_email).toContain("I am not assuming a rebid is active");
  });
});

function makeContract(): ContractRow {
  return {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
    source_contract_id: "CT-SHELTER-HIDDEN-003",
    source_contract_version: "1",
    parent_contract_id: null,
    document_code: null,
    prime_vendor_id: "44444444-4444-4444-4444-444444444444",
    prime_vendor_name: "Queens Family Shelter Operator Inc.",
    contracting_agency: "DEPARTMENT OF HOMELESS SERVICES",
    purpose: "Emergency family shelter operations and residential case management",
    expense_category: "Human Services",
    award_method: "Competitive Sealed Proposals",
    contract_type: "Human Services",
    industry: null,
    contract_class: "Expense",
    current_amount: 7_200_000,
    original_amount: 7_000_000,
    spent_to_date: 3_600_000,
    start_date: "2023-12-15",
    end_date: "2026-12-15",
    registration_date: "2023-12-01",
    received_date: null,
    fiscal_year: "2026",
    status: "registered",
    category: "expense",
    includes_subvendors: false,
    raw_record: {},
    source_hash: "seed",
    first_seen_at: "2026-05-18T00:00:00Z",
    last_seen_at: "2026-05-18T00:00:00Z",
    created_at: "2026-05-18T00:00:00Z",
    updated_at: "2026-05-18T00:00:00Z",
  };
}

function makeOpportunity(): OpportunityRow {
  return {
    id: "cccccccc-cccc-cccc-cccc-ccccccccccc3",
    contract_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
    prime_vendor_id: "44444444-4444-4444-4444-444444444444",
    opportunity_type: "Likely Food Subcontract",
    status: "contact_research",
    fit_score: 80,
    food_probability: 55,
    expiration_stage: "outreach",
    days_until_end: 211,
    evidence: {},
    recommended_action: "Start relationship outreach and confirm whether food is self-operated or subcontracted.",
    recommended_target_role: "COO / Chief Program Officer / Shelter Operations Lead",
    priority: "high",
    owner: null,
    next_step_date: null,
    created_at: "2026-05-18T00:00:00Z",
    updated_at: "2026-05-18T00:00:00Z",
  };
}

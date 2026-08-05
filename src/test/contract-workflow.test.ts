import { describe, expect, it } from "vitest";
import { buildWorkflowMonitor } from "@/lib/agents/contract-workflow";
import type { Database } from "@/lib/database.types";

type AgentRunRow = Database["public"]["Tables"]["agent_runs"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type OutreachPacketRow = Database["public"]["Tables"]["outreach_packets"]["Row"];

describe("Checkbook workflow monitor", () => {
  it("reports only truthful Checkbook, deterministic, and human-review stages", () => {
    const contract = contractRow();
    const opportunity = opportunityRow({ contract_id: contract.id, prime_vendor_id: contract.prime_vendor_id });
    const outreach = outreachPacketRow({ opportunity_id: opportunity.id });

    const monitor = buildWorkflowMonitor({
      dataMode: "snapshot",
      writable: false,
      snapshotGeneratedAt: "2026-06-20T00:00:00.000Z",
      importJobs: [],
      contracts: [contract],
      opportunities: [opportunity],
      manualContacts: [],
      outreachPackets: [outreach],
      proposalPackets: [],
    });

    expect(monitor.sources.map((source) => source.id)).toEqual(["checkbook_nyc_api"]);
    expect(monitor.services.map((service) => service.id)).toEqual([
      "checkbook_import",
      "normalization",
      "opportunity_scoring",
      "manual_contact_research",
      "outreach_draft",
      "proposal_draft",
      "human_review_export",
    ]);
    expect(monitor.pipeline.find((stage) => stage.id === "outreach")?.count).toBe(1);
    expect(monitor.totals.contactGaps).toBe(1);
    expect(monitor.writable).toBe(false);
    expect(monitor.draftQueue[0]).toMatchObject({
      agency: "Department of Homeless Services",
      prime: "Prime Foods Inc",
      deadline: "2026-12-31",
      fitScore: 82,
      packetType: "outreach",
    });
    expect(monitor.draftQueue[0]?.eligibilityNotes).toContain("Actual contact unknown");
  });

  it("marks a real recorded Checkbook stage degraded after three consecutive failures", () => {
    const monitor = buildWorkflowMonitor({
      dataMode: "supabase",
      writable: true,
      importJobs: [],
      contracts: [],
      opportunities: [],
      manualContacts: [],
      outreachPackets: [],
      proposalPackets: [],
      agentRuns: [
        agentRun("checkbookIngestionAgent", "failed", "2026-06-20T12:03:00.000Z"),
        agentRun("checkbookIngestionAgent", "failed", "2026-06-20T12:02:00.000Z"),
        agentRun("checkbookIngestionAgent", "failed", "2026-06-20T12:01:00.000Z"),
        agentRun("checkbookIngestionAgent", "succeeded", "2026-06-20T12:00:00.000Z"),
      ],
    });

    expect(monitor.services.find((service) => service.id === "checkbook_import")?.status).toBe("degraded");
    expect(monitor.totals.failedStages).toBe(2);
  });
});

function agentRun(agentName: string, status: string, startedAt: string): AgentRunRow {
  return {
    id: `${agentName}-${startedAt}`,
    agent_name: agentName,
    status,
    input: {},
    output: {},
    error_message: status === "failed" ? "Checkbook API failed" : null,
    started_at: startedAt,
    finished_at: startedAt,
  };
}

function contractRow(): ContractRow {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    source_contract_id: "CT-1",
    source_contract_version: null,
    parent_contract_id: null,
    document_code: null,
    prime_vendor_id: "22222222-2222-4222-8222-222222222222",
    prime_vendor_name: "Prime Foods Inc",
    contracting_agency: "Department of Homeless Services",
    purpose: "Emergency shelter food service",
    expense_category: null,
    award_method: null,
    contract_type: null,
    industry: null,
    contract_class: null,
    current_amount: 500000,
    original_amount: null,
    spent_to_date: null,
    start_date: "2026-01-01",
    end_date: "2026-12-31",
    registration_date: "2026-01-02",
    received_date: null,
    fiscal_year: "2026",
    status: "registered",
    category: "expense",
    includes_subvendors: false,
    raw_record: {},
    source_hash: "hash",
    first_seen_at: "2026-06-20T00:00:00.000Z",
    last_seen_at: "2026-06-20T00:00:00.000Z",
    created_at: "2026-06-20T00:00:00.000Z",
    updated_at: "2026-06-20T00:00:00.000Z",
  };
}

function opportunityRow(values: Pick<OpportunityRow, "contract_id" | "prime_vendor_id">): OpportunityRow {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    contract_id: values.contract_id,
    prime_vendor_id: values.prime_vendor_id,
    opportunity_type: "Direct Food Contract",
    status: "contact_research",
    fit_score: 82,
    food_probability: 90,
    expiration_stage: "capture",
    days_until_end: 120,
    evidence: { source: "test" },
    recommended_action: "Review food-service procurement path.",
    recommended_target_role: "Procurement Lead or Contracting Officer",
    priority: "high",
    owner: null,
    next_step_date: null,
    created_at: "2026-06-20T00:00:00.000Z",
    updated_at: "2026-06-20T00:00:00.000Z",
  };
}

function outreachPacketRow(values: Pick<OutreachPacketRow, "opportunity_id">): OutreachPacketRow {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    opportunity_id: values.opportunity_id,
    contact_id: null,
    subject: "Food service support",
    short_email: "Hi [Name],",
    long_email: "Long review draft",
    call_script: "Call script",
    capability_note: "Capability note",
    evidence_summary: "Checkbook evidence",
    status: "draft",
    created_at: "2026-06-20T00:00:00.000Z",
    updated_at: "2026-06-20T00:00:00.000Z",
  };
}

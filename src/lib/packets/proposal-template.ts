import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Database } from "@/lib/database.types";
import { formatCurrency, formatDate } from "@/lib/utils";

type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];

export async function buildProposalPacket(opportunity: OpportunityRow, contract: ContractRow) {
  const template = await readFile(
    join(process.cwd(), "templates", "queens_shelter_food_rfp_template.md"),
    "utf8",
  );
  const title = `Food Service Subcontract Readiness Packet for ${contract.prime_vendor_name} / ${
    contract.contracting_agency ?? "NYC Agency"
  }`;
  const evidence = `Agency: ${contract.contracting_agency ?? "Unknown"}
Prime vendor: ${contract.prime_vendor_name}
Contract ID: ${contract.source_contract_id}
Purpose: ${contract.purpose ?? "Unknown"}
Current amount: ${formatCurrency(contract.current_amount)}
Start date: ${formatDate(contract.start_date)}
End date: ${formatDate(contract.end_date)}
Visible subvendors: ${contract.includes_subvendors ? "yes" : "no"}
Rules-based opportunity type: ${opportunity.opportunity_type}
Recommended target role: ${opportunity.recommended_target_role ?? "manual contact research needed"}`;

  return {
    title,
    executive_summary: `This packet is a human-review draft for a possible food-service subcontract conversation with ${contract.prime_vendor_name}. The opportunity is based only on Checkbook NYC contract evidence and deterministic rules. It does not claim resident counts, site addresses, menu specifics, or pricing because those details are not available from Checkbook and must be manually confirmed.`,
    compliance_outline: `Use this outline to prepare a subcontract-ready response. Keep all facts tied to Checkbook evidence or manually entered notes.

1. Opportunity Summary
2. Checkbook Evidence
3. Why This May Be a Food-Service Opportunity
4. Rethink-style Food Service Approach
5. Scope Placeholder
6. Pricing Placeholder
7. Reporting & Accountability Placeholder
8. Quality Control Placeholder
9. Compliance / Insurance Checklist
10. Missing Information Needed From Prime

Local skeleton reference:

${template}`,
    technical_approach: `## Opportunity Summary

${evidence}

## Why This May Be a Food-Service Opportunity

${opportunity.recommended_action ?? "Rules-based scoring found food, shelter, subvendor, amount, agency, or expiration signals."}

## Rethink-style Food Service Approach

- Fresh, culturally responsive prepared meal support
- Delivery coordination and issue escalation process
- Census/utilization reporting placeholder
- Flexible subcontract operating model for pilot, gap coverage, or recurring service

## Scope Placeholder

[Add manually confirmed site count, service days, meal types, delivery windows, packaging requirements, and start date.]

## Missing Information Needed From Prime

- Actual food decision owner and procurement process
- Whether food is self-operated or subcontracted
- Service locations and daily census assumptions
- Menu, nutrition, cultural preference, and special diet requirements
- Insurance, compliance, reporting, and onboarding requirements`,
    pricing_assumptions: `No pricing is generated from Checkbook data. Add manual assumptions only after the prime confirms scope.

| Item | Manual assumption needed | Notes |
| --- | --- | --- |
| Meal volume | [TBD] | Do not infer from contract amount |
| Meal types | [TBD] | Breakfast/lunch/dinner/snack only if confirmed |
| Delivery cadence | [TBD] | Include route assumptions after confirmation |
| Packaging | [TBD] | Add hot/cold, individual/bulk, labeling requirements |
| Reporting | [TBD] | Add utilization and invoice backup requirements |`,
    attachment_checklist: `- Transmittal Letter
- Proposer Profile
- Technical Approach
- Similar Experience
- Sample Monthly Menu
- Adolescent and Infant Menu
- Quality Control
- Records and Reports
- Food Safety
- Insurance
- Warranties
- Subcontractor Disclosure
- Pricing Table
- Attachment Checklist`,
    status: "draft",
  };
}

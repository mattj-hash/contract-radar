import { createHash } from "node:crypto";
import { join } from "node:path";
import { scoreContract } from "@/lib/agents/scoring";
import { buildOutreachPacket } from "@/lib/packets/outreach-template";
import { buildProposalPacket } from "@/lib/packets/proposal-template";
import type { LocalSnapshot } from "@/lib/data/local-snapshot";
import type { Database, Json } from "@/lib/database.types";
import { readSnapshotArtifact, writeSnapshotArtifacts } from "@/lib/data/snapshot-artifacts";
import { selectPacketOpportunities } from "@/lib/data/packet-selection";

type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type OutreachPacketRow = Database["public"]["Tables"]["outreach_packets"]["Row"];
type ProposalPacketRow = Database["public"]["Tables"]["proposal_packets"]["Row"];
type SubcontractRow = Database["public"]["Tables"]["subcontracts"]["Row"];

const snapshotDirectory = join(process.cwd(), "data");

async function main() {
  const snapshot = (await readSnapshotArtifact(snapshotDirectory)) as LocalSnapshot;
  const now = new Date().toISOString();
  const previousByContract = new Map(
    snapshot.opportunities
      .filter((opportunity) => opportunity.contract_id)
      .map((opportunity) => [opportunity.contract_id, opportunity]),
  );
  const subcontractsByContract = groupSubcontracts(snapshot.subcontracts);

  const opportunities = snapshot.contracts
    .map((contract) => {
      const score = scoreContract({
        source_contract_id: contract.source_contract_id,
        prime_vendor_name: contract.prime_vendor_name,
        contracting_agency: contract.contracting_agency,
        purpose: contract.purpose,
        expense_category: contract.expense_category,
        award_method: contract.award_method,
        contract_type: contract.contract_type,
        current_amount: contract.current_amount,
        end_date: contract.end_date,
        includes_subvendors: contract.includes_subvendors,
        subcontracts: (subcontractsByContract.get(contract.id) ?? []).map((subcontract) => ({
          sub_vendor_name: subcontract.sub_vendor_name,
          sub_contract_purpose: subcontract.sub_contract_purpose,
        })),
      });

      if (score.opportunityType === "Ignore") {
        return null;
      }

      const previous = previousByContract.get(contract.id);
      const opportunity: OpportunityRow = {
        id: previous?.id ?? stableUuid(`opportunity:${contract.id}`),
        contract_id: contract.id,
        prime_vendor_id: contract.prime_vendor_id,
        opportunity_type: score.opportunityType,
        status: previous?.status ?? "contact_research",
        fit_score: score.fitScore,
        food_probability: score.foodProbability,
        expiration_stage: score.expirationStage,
        days_until_end: score.daysUntilEnd,
        evidence: score.evidence as Json,
        recommended_action: score.recommendedAction,
        recommended_target_role: score.recommendedTargetRole,
        priority: score.priority,
        owner: previous?.owner ?? null,
        next_step_date: previous?.next_step_date ?? null,
        created_at: previous?.created_at ?? now,
        updated_at: now,
      };

      return opportunity;
    })
    .filter((opportunity): opportunity is OpportunityRow => opportunity != null)
    .toSorted((left, right) => right.fit_score - left.fit_score);

  const contractsById = new Map(snapshot.contracts.map((contract) => [contract.id, contract]));
  const packetOpportunities = selectPacketOpportunities(opportunities, contractsById, 75);
  const existingOutreachByOpportunity = new Map(
    snapshot.outreach_packets
      .filter((packet) => packet.opportunity_id)
      .map((packet) => [packet.opportunity_id, packet]),
  );
  const existingProposalByOpportunity = new Map(
    snapshot.proposal_packets
      .filter((packet) => packet.opportunity_id)
      .map((packet) => [packet.opportunity_id, packet]),
  );
  snapshot.opportunities = opportunities;
  snapshot.outreach_packets = packetOpportunities.flatMap((opportunity) => {
    const contract = opportunity?.contract_id ? contractsById.get(opportunity.contract_id) : null;
    if (!contract) {
      return [];
    }
    const existing = existingOutreachByOpportunity.get(opportunity.id);
    const packet: OutreachPacketRow = {
      id: existing?.id ?? stableUuid(`outreach:${opportunity.id}`),
      opportunity_id: opportunity.id,
      contact_id: existing?.contact_id ?? null,
      ...buildOutreachPacket(opportunity, contract, null),
      status: existing?.status === "approved" || existing?.status === "sent" ? existing.status : "draft",
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    return [{
      ...packet,
    }];
  });

  const proposalPackets: ProposalPacketRow[] = [];
  for (const opportunity of packetOpportunities.slice(0, 40)) {
    const contract = opportunity?.contract_id ? contractsById.get(opportunity.contract_id) : null;
    if (!contract) {
      continue;
    }
    const existing = existingProposalByOpportunity.get(opportunity.id);
    proposalPackets.push({
      id: existing?.id ?? stableUuid(`proposal:${opportunity.id}`),
      opportunity_id: opportunity.id,
      ...(await buildProposalPacket(opportunity, contract)),
      status:
        existing?.status === "approved" || existing?.status === "submitted"
          ? existing.status
          : "draft",
      created_at: existing?.created_at ?? now,
      updated_at: now,
    });
  }
  snapshot.proposal_packets = proposalPackets;
  const historicalQueryMayBeCapped = snapshot.import_jobs.some(
    (job) =>
      job.response_record_count != null &&
      job.max_records != null &&
      job.response_record_count >= job.max_records &&
      job.response_record_count % job.max_records === 0,
  );
  if (snapshot.imported_queries.length === 0) {
    snapshot.imported_queries = [
      {
        id: "bundled-checkbook-snapshot",
        label: "Checkbook-only bundled snapshot",
        status: "registered",
        category: "expense",
        records: snapshot.contracts.length,
        truncated: historicalQueryMayBeCapped,
      },
    ];
  }
  snapshot.import_jobs = snapshot.import_jobs.map((job) => {
    const mayBeCapped =
      job.response_record_count != null &&
      job.max_records != null &&
      job.response_record_count >= job.max_records &&
      job.response_record_count % job.max_records === 0;
    return {
      ...job,
      request_xml: null,
      error_message: mayBeCapped
        ? "Historical offline query ended on a full API page; completeness cannot be confirmed."
        : job.error_message,
    };
  });
  snapshot.agent_runs = (snapshot.agent_runs ?? []).filter((run) =>
    [
      "checkbookIngestionAgent",
      "opportunityScoringAgent",
      "outreachPacketAgent",
      "proposalPacketAgent",
    ].includes(run.agent_name),
  );

  await writeSnapshotArtifacts(snapshot, snapshotDirectory);
  console.log(`Rescored ${snapshot.contracts.length} contracts into ${snapshot.opportunities.length} opportunities.`);
}

function groupSubcontracts(subcontracts: SubcontractRow[]) {
  const grouped = new Map<string, SubcontractRow[]>();

  for (const subcontract of subcontracts) {
    if (!subcontract.contract_id) {
      continue;
    }
    grouped.set(subcontract.contract_id, [...(grouped.get(subcontract.contract_id) ?? []), subcontract]);
  }

  return grouped;
}

function stableUuid(input: string) {
  const hex = createHash("sha256").update(input).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

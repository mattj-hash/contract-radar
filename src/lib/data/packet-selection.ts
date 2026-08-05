import type { Database } from "@/lib/database.types";

type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];

export function selectPacketOpportunities(
  opportunities: readonly OpportunityRow[],
  contractsById: ReadonlyMap<string, ContractRow>,
  limit: number,
) {
  const seenContracts = new Set<string>();

  return opportunities
    .filter((opportunity) => opportunity.fit_score >= 60 && opportunity.contract_id)
    .toSorted(comparePacketCandidates)
    .filter((opportunity) => {
      const contract = opportunity.contract_id ? contractsById.get(opportunity.contract_id) : null;
      if (!contract) {
        return false;
      }
      const key = `${contract.source_contract_id}|${contract.prime_vendor_name}`;
      if (seenContracts.has(key)) {
        return false;
      }
      seenContracts.add(key);
      return true;
    })
    .slice(0, Math.max(0, limit));
}

function comparePacketCandidates(left: OpportunityRow, right: OpportunityRow) {
  return (
    timingBucket(left.days_until_end) - timingBucket(right.days_until_end) ||
    rankDays(left.days_until_end) - rankDays(right.days_until_end) ||
    right.fit_score - left.fit_score ||
    left.id.localeCompare(right.id)
  );
}

function timingBucket(daysUntilEnd: number | null) {
  if (daysUntilEnd != null && daysUntilEnd >= 0 && daysUntilEnd <= 540) return 0;
  if (daysUntilEnd != null && daysUntilEnd >= -180 && daysUntilEnd < 0) return 1;
  if (daysUntilEnd != null && daysUntilEnd > 540) return 2;
  if (daysUntilEnd == null) return 3;
  return 4;
}

function rankDays(daysUntilEnd: number | null) {
  if (daysUntilEnd == null) return Number.MAX_SAFE_INTEGER;
  return daysUntilEnd >= 0 ? daysUntilEnd : Math.abs(daysUntilEnd);
}

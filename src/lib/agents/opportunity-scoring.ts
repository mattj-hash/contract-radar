import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { scoreContract, type ScoreResult } from "@/lib/agents/scoring";
import { opportunityReconciliationAction, visitAllPages } from "@/lib/agents/scoring-reconciliation";
import type { Database, Json } from "@/lib/database.types";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type SubcontractRow = Database["public"]["Tables"]["subcontracts"]["Row"];

export type OpportunityScoringInput = {
  contractIds?: string[];
  pageSize?: number;
};

export type OpportunityScoringResult = {
  contractsReviewed: number;
  pagesReviewed: number;
  opportunitiesWritten: number;
  opportunitiesDeleted: number;
  ignored: number;
};

const scoringInputSchema = z.object({
  contractIds: z.array(z.string().uuid()).max(5000).optional(),
  pageSize: z.number().int().min(1).max(1000).default(500),
});

export async function opportunityScoringAgent(
  input: OpportunityScoringInput = {},
): Promise<OpportunityScoringResult> {
  const parsed = scoringInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid scoring request: ${z.prettifyError(parsed.error)}`);
  }

  const supabase = getSupabaseAdminClient();
  const contractIds = parsed.data.contractIds ? Array.from(new Set(parsed.data.contractIds)) : null;
  const run = await createAgentRun(supabase, "opportunityScoringAgent", {
    contractIds: contractIds ?? "all",
    pageSize: parsed.data.pageSize,
  });
  const totals: OpportunityScoringResult = {
    contractsReviewed: 0,
    pagesReviewed: 0,
    opportunitiesWritten: 0,
    opportunitiesDeleted: 0,
    ignored: 0,
  };

  try {
    if (contractIds) {
      for (let index = 0; index < contractIds.length; index += parsed.data.pageSize) {
        const contracts = await fetchContractsByIds(
          supabase,
          contractIds.slice(index, index + parsed.data.pageSize),
        );
        mergeTotals(totals, await scoreContractPage(supabase, contracts));
        totals.pagesReviewed += 1;
      }
    } else {
      const visit = await visitAllPages(
        parsed.data.pageSize,
        (from, to) => fetchContractsPage(supabase, from, to),
        async (contracts) => {
          mergeTotals(totals, await scoreContractPage(supabase, contracts));
        },
      );
      totals.pagesReviewed = visit.pagesVisited;
    }

    await finishAgentRun(supabase, run.id, "succeeded", totals);
    return totals;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown scoring error";
    await finishAgentRun(supabase, run.id, "failed", totals, message);
    throw error;
  }
}

async function scoreContractPage(supabase: Db, contracts: ContractRow[]) {
  const result = {
    contractsReviewed: contracts.length,
    opportunitiesWritten: 0,
    opportunitiesDeleted: 0,
    ignored: 0,
  };
  if (contracts.length === 0) {
    return result;
  }

  const contractIds = contracts.map((contract) => contract.id);
  const subcontracts = await fetchSubcontracts(supabase, contractIds);
  const subcontractsByContract = groupSubcontracts(subcontracts);
  const deleteIds: string[] = [];
  const scored: Array<{ contract: ContractRow; score: ScoreResult }> = [];

  for (const contract of contracts) {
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

    if (opportunityReconciliationAction(score) === "delete") {
      deleteIds.push(contract.id);
      result.ignored += 1;
    } else {
      scored.push({ contract, score });
    }
  }

  if (deleteIds.length > 0) {
    const { data, error } = await supabase
      .from("opportunities")
      .delete()
      .in("contract_id", deleteIds)
      .select("id");
    if (error) {
      throw new Error(`Could not remove ignored opportunities: ${error.message}`);
    }
    result.opportunitiesDeleted = data.length;
  }

  const existingContractIds = await fetchExistingOpportunityContractIds(
    supabase,
    scored.map(({ contract }) => contract.id),
  );
  const inserts: Database["public"]["Tables"]["opportunities"]["Insert"][] = [];

  for (const { contract, score } of scored) {
    const values = opportunityValues(contract, score);
    if (existingContractIds.has(contract.id)) {
      const { error } = await supabase.from("opportunities").update(values).eq("contract_id", contract.id);
      if (error) {
        throw new Error(`Could not update opportunity for ${contract.source_contract_id}: ${error.message}`);
      }
      result.opportunitiesWritten += 1;
    } else {
      inserts.push({ ...values, status: "new" });
    }
  }

  if (inserts.length > 0) {
    const { error } = await supabase.from("opportunities").insert(inserts);
    if (error) {
      throw new Error(`Could not create scored opportunities: ${error.message}`);
    }
    result.opportunitiesWritten += inserts.length;
  }

  return result;
}

function opportunityValues(contract: ContractRow, score: ScoreResult) {
  return {
    contract_id: contract.id,
    prime_vendor_id: contract.prime_vendor_id,
    opportunity_type: score.opportunityType,
    fit_score: score.fitScore,
    food_probability: score.foodProbability,
    expiration_stage: score.expirationStage,
    days_until_end: score.daysUntilEnd,
    evidence: score.evidence as Json,
    recommended_action: score.recommendedAction,
    recommended_target_role: score.recommendedTargetRole,
    priority: score.priority,
  };
}

async function fetchContractsPage(supabase: Db, from: number, to: number) {
  const { data, error } = await supabase
    .from("contracts")
    .select("*")
    .order("id", { ascending: true })
    .range(from, to);
  if (error) {
    throw new Error(`Could not read contract scoring page: ${error.message}`);
  }
  return data;
}

async function fetchContractsByIds(supabase: Db, contractIds: string[]) {
  if (contractIds.length === 0) {
    return [];
  }
  const { data, error } = await supabase
    .from("contracts")
    .select("*")
    .in("id", contractIds)
    .order("id", { ascending: true });
  if (error) {
    throw new Error(`Could not read requested contracts for scoring: ${error.message}`);
  }
  return data;
}

async function fetchSubcontracts(supabase: Db, contractIds: string[]) {
  return fetchRowsByContractIds(contractIds, async (ids) => {
    const { data, error } = await supabase.from("subcontracts").select("*").in("contract_id", ids);
    if (error) {
      throw new Error(`Could not read subcontracts for scoring: ${error.message}`);
    }
    return data;
  });
}

async function fetchExistingOpportunityContractIds(supabase: Db, contractIds: string[]) {
  const rows = await fetchRowsByContractIds(contractIds, async (ids) => {
    const { data, error } = await supabase.from("opportunities").select("contract_id").in("contract_id", ids);
    if (error) {
      throw new Error(`Could not read existing opportunities: ${error.message}`);
    }
    return data;
  });
  return new Set(rows.map((row) => row.contract_id).filter((id): id is string => Boolean(id)));
}

async function fetchRowsByContractIds<T>(
  contractIds: string[],
  fetchChunk: (ids: string[]) => Promise<T[]>,
  chunkSize = 200,
) {
  const rows: T[] = [];
  for (let index = 0; index < contractIds.length; index += chunkSize) {
    rows.push(...(await fetchChunk(contractIds.slice(index, index + chunkSize))));
  }
  return rows;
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

function mergeTotals(
  totals: OpportunityScoringResult,
  page: Pick<
    OpportunityScoringResult,
    "contractsReviewed" | "opportunitiesWritten" | "opportunitiesDeleted" | "ignored"
  >,
) {
  totals.contractsReviewed += page.contractsReviewed;
  totals.opportunitiesWritten += page.opportunitiesWritten;
  totals.opportunitiesDeleted += page.opportunitiesDeleted;
  totals.ignored += page.ignored;
}

async function createAgentRun(supabase: Db, agentName: string, input: Json) {
  const { data, error } = await supabase
    .from("agent_runs")
    .insert({ agent_name: agentName, status: "running", input, started_at: new Date().toISOString() })
    .select("*")
    .single();
  if (error) {
    throw new Error(`Could not create agent run: ${error.message}`);
  }
  return data;
}

async function finishAgentRun(
  supabase: Db,
  id: string,
  status: "succeeded" | "failed",
  output: Json,
  errorMessage?: string,
) {
  const { error } = await supabase
    .from("agent_runs")
    .update({
      status,
      output,
      error_message: errorMessage ?? null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) {
    throw new Error(`Could not finish agent run: ${error.message}`);
  }
}

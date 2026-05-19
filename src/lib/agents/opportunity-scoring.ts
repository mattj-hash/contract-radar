import type { SupabaseClient } from "@supabase/supabase-js";
import { scoreContract } from "@/lib/agents/scoring";
import type { Database, Json } from "@/lib/database.types";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type SubcontractRow = Database["public"]["Tables"]["subcontracts"]["Row"];

export type OpportunityScoringResult = {
  contractsReviewed: number;
  opportunitiesWritten: number;
  ignored: number;
};

export async function opportunityScoringAgent(limit = 1000): Promise<OpportunityScoringResult> {
  const supabase = getSupabaseAdminClient();
  const run = await createAgentRun(supabase, "opportunityScoringAgent", { limit });

  try {
    const contracts = await fetchContracts(supabase, limit);
    const subcontracts = await fetchSubcontracts(supabase, contracts.map((contract) => contract.id));
    const subcontractsByContract = groupSubcontracts(subcontracts);
    let opportunitiesWritten = 0;
    let ignored = 0;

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

      if (score.opportunityType === "Ignore") {
        ignored += 1;
        continue;
      }

      await upsertOpportunity(supabase, contract, score);
      opportunitiesWritten += 1;
    }

    const output = {
      contractsReviewed: contracts.length,
      opportunitiesWritten,
      ignored,
    };
    await finishAgentRun(supabase, run.id, "succeeded", output);
    return output;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown scoring error";
    await finishAgentRun(supabase, run.id, "failed", {}, message);
    throw error;
  }
}

async function fetchContracts(supabase: Db, limit: number) {
  const { data, error } = await supabase
    .from("contracts")
    .select("*")
    .order("last_seen_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Could not read contracts: ${error.message}`);
  }

  return data;
}

async function fetchSubcontracts(supabase: Db, contractIds: string[]) {
  if (contractIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase.from("subcontracts").select("*").in("contract_id", contractIds);
  if (error) {
    throw new Error(`Could not read subcontracts: ${error.message}`);
  }

  return data;
}

async function upsertOpportunity(
  supabase: Db,
  contract: ContractRow,
  score: ReturnType<typeof scoreContract>,
) {
  const { data: existing, error: findError } = await supabase
    .from("opportunities")
    .select("id,status")
    .eq("contract_id", contract.id)
    .maybeSingle();

  if (findError) {
    throw new Error(`Could not check existing opportunity: ${findError.message}`);
  }

  const values = {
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

  if (existing) {
    const { error } = await supabase.from("opportunities").update(values).eq("id", existing.id);
    if (error) {
      throw new Error(`Could not update opportunity: ${error.message}`);
    }
    return;
  }

  const { error } = await supabase.from("opportunities").insert({
    ...values,
    status: "new",
  });
  if (error) {
    throw new Error(`Could not create opportunity: ${error.message}`);
  }
}

function groupSubcontracts(subcontracts: SubcontractRow[]) {
  const grouped = new Map<string, SubcontractRow[]>();

  for (const subcontract of subcontracts) {
    if (!subcontract.contract_id) {
      continue;
    }

    const items = grouped.get(subcontract.contract_id) ?? [];
    items.push(subcontract);
    grouped.set(subcontract.contract_id, items);
  }

  return grouped;
}

async function createAgentRun(supabase: Db, agentName: string, input: Json) {
  const { data, error } = await supabase
    .from("agent_runs")
    .insert({
      agent_name: agentName,
      status: "running",
      input,
      started_at: new Date().toISOString(),
    })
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

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildProposalPacket } from "@/lib/packets/proposal-template";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];

export type ProposalPacketResult = {
  packetsWritten: number;
};

export async function proposalPacketAgent(opportunityId?: string): Promise<ProposalPacketResult> {
  const supabase = getSupabaseAdminClient();
  const opportunities = await fetchOpportunities(supabase, opportunityId);
  let packetsWritten = 0;

  for (const opportunity of opportunities) {
    if (!opportunity.contract_id) {
      continue;
    }

    const contract = await fetchContract(supabase, opportunity.contract_id);
    const packet = await buildProposalPacket(opportunity, contract);
    const existing = await findExistingPacket(supabase, opportunity.id);

    if (existing) {
      const { error } = await supabase.from("proposal_packets").update(packet).eq("id", existing.id);
      if (error) {
        throw new Error(`Could not update proposal packet: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from("proposal_packets").insert({
        opportunity_id: opportunity.id,
        ...packet,
      });
      if (error) {
        throw new Error(`Could not create proposal packet: ${error.message}`);
      }
    }

    await maybeUpdateOpportunityStatus(supabase, opportunity);
    packetsWritten += 1;
  }

  return { packetsWritten };
}

async function fetchOpportunities(supabase: Db, opportunityId: string | undefined) {
  let query = supabase.from("opportunities").select("*").gte("fit_score", 60).order("fit_score", { ascending: false });
  if (opportunityId) {
    query = query.eq("id", opportunityId);
  }
  const { data, error } = await query;
  if (error) {
    throw new Error(`Could not read opportunities for proposal generation: ${error.message}`);
  }
  return data;
}

async function fetchContract(supabase: Db, contractId: string) {
  const { data, error } = await supabase.from("contracts").select("*").eq("id", contractId).single();
  if (error) {
    throw new Error(`Could not read contract for proposal generation: ${error.message}`);
  }
  return data;
}

async function findExistingPacket(supabase: Db, opportunityId: string) {
  const { data, error } = await supabase
    .from("proposal_packets")
    .select("id")
    .eq("opportunity_id", opportunityId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error(`Could not read existing proposal packet: ${error.message}`);
  }
  return data;
}

async function maybeUpdateOpportunityStatus(supabase: Db, opportunity: OpportunityRow) {
  if (!["proposal_requested", "proposal_drafted"].includes(opportunity.status)) {
    return;
  }
  const { error } = await supabase.from("opportunities").update({ status: "proposal_drafted" }).eq("id", opportunity.id);
  if (error) {
    throw new Error(`Could not update opportunity status: ${error.message}`);
  }
}

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildOutreachPacket } from "@/lib/packets/outreach-template";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];

export type OutreachPacketResult = {
  packetsWritten: number;
};

export async function outreachPacketAgent(opportunityId?: string): Promise<OutreachPacketResult> {
  const supabase = getSupabaseAdminClient();
  const opportunities = await fetchOpportunities(supabase, opportunityId);
  let packetsWritten = 0;

  for (const opportunity of opportunities) {
    if (!opportunity.contract_id) {
      continue;
    }

    const contract = await fetchContract(supabase, opportunity.contract_id);
    const contact = contract.prime_vendor_id ? await fetchPrimaryContact(supabase, contract.prime_vendor_id) : null;
    const packet = buildOutreachPacket(opportunity, contract, contact);
    const existing = await findExistingPacket(supabase, opportunity.id);

    if (existing) {
      const { error } = await supabase.from("outreach_packets").update(packet).eq("id", existing.id);
      if (error) {
        throw new Error(`Could not update outreach packet: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from("outreach_packets").insert({
        opportunity_id: opportunity.id,
        contact_id: contact?.id ?? null,
        ...packet,
      });
      if (error) {
        throw new Error(`Could not create outreach packet: ${error.message}`);
      }
    }

    await updateOpportunityStatus(supabase, opportunity, Boolean(contact));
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
    throw new Error(`Could not read opportunities for outreach: ${error.message}`);
  }

  return data;
}

async function fetchContract(supabase: Db, contractId: string) {
  const { data, error } = await supabase.from("contracts").select("*").eq("id", contractId).single();
  if (error) {
    throw new Error(`Could not read contract for outreach: ${error.message}`);
  }

  return data;
}

async function fetchPrimaryContact(supabase: Db, vendorId: string) {
  const { data, error } = await supabase
    .from("manual_contacts")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not read manual contact: ${error.message}`);
  }

  return data;
}

async function findExistingPacket(supabase: Db, opportunityId: string) {
  const { data, error } = await supabase
    .from("outreach_packets")
    .select("id")
    .eq("opportunity_id", opportunityId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not read existing outreach packet: ${error.message}`);
  }

  return data;
}

async function updateOpportunityStatus(supabase: Db, opportunity: OpportunityRow, hasContact: boolean) {
  if (!["new", "needs_review", "contact_research", "outreach_ready"].includes(opportunity.status)) {
    return;
  }

  const status = hasContact ? "outreach_ready" : "contact_research";
  const { error } = await supabase.from("opportunities").update({ status }).eq("id", opportunity.id);
  if (error) {
    throw new Error(`Could not update opportunity status: ${error.message}`);
  }
}

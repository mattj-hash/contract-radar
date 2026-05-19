import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatCurrency, formatDate, shortText } from "@/lib/utils";

type Db = SupabaseClient<Database>;
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type ContactRow = Database["public"]["Tables"]["manual_contacts"]["Row"];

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

export function buildOutreachPacket(
  opportunity: OpportunityRow,
  contract: ContractRow,
  contact: ContactRow | null,
) {
  const name = contact?.name ?? "[Name]";
  const purpose = shortText(contract.purpose, 120);
  const endDate = formatDate(contract.end_date);
  const amount = formatCurrency(contract.current_amount);
  const visibleSubvendors = contract.includes_subvendors ? "yes" : "no";
  const roleLine = contact
    ? `${contact.name}${contact.title ? `, ${contact.title}` : ""}`
    : `Actual contact person unknown. Recommended target role: ${opportunity.recommended_target_role ?? "manual contact research needed"}.`;
  const rationale = opportunity.recommended_action ?? "Rules-based food-service fit signal from Checkbook NYC contract evidence.";

  return {
    subject: `Food service support ahead of ${contract.prime_vendor_name} contract renewal`,
    short_email: `Hi ${name},

I'm reaching out because Checkbook NYC shows ${contract.prime_vendor_name} holds a City contract with ${contract.contracting_agency ?? "[Agency]"} for ${purpose}, currently scheduled to end on ${endDate}. Rethink Food supports shelter, emergency, and residential meal programs with fresh, culturally responsive meals, delivery coordination, utilization reporting, and flexible service models.

If food service is being reviewed, rebid, or subcontracted ahead of the next contract cycle, I'd welcome a brief conversation about how we could support ${contract.prime_vendor_name} as a meal partner.

Best,
[User Name]`,
    long_email: `Hi ${name},

I am reaching out because Checkbook NYC shows ${contract.prime_vendor_name} holds a City contract with ${contract.contracting_agency ?? "[Agency]"} for ${purpose}. The current Checkbook end date is ${endDate}.

I am not assuming a rebid is active. We try to connect early when a shelter, emergency, residential, or food-adjacent contract appears to be moving toward a renewal or next-cycle review.

Rethink Food may be able to support as a subcontract-friendly meal partner with:

- Fresh, culturally responsive prepared meals for shelter, emergency, and residential programs
- Census, utilization, and delivery reporting that helps prime operators manage contract accountability
- Flexible operating models that can support pilots, gap coverage, or longer-term subcontract scopes

Would it be useful to send a one-page capability summary or schedule a brief introductory conversation?

Best,
[User Name]`,
    call_script: `- I saw your City contract is scheduled through ${endDate}.
- I'm not assuming you are rebidding now, but we try to connect early.
- Is food currently self-operated or subcontracted?
- Who oversees food service/vendor review?
- Would it be useful to send a one-page capability summary?`,
    capability_note: `Rethink Food supports shelter, emergency, and residential meal programs with fresh prepared meals, culturally responsive service, delivery coordination, utilization reporting, and a subcontract-friendly operating model. Replace or refine this note with approved organization-specific language before sending.`,
    evidence_summary: `- Agency: ${contract.contracting_agency ?? "Unknown"}
- Prime vendor: ${contract.prime_vendor_name}
- Contract ID: ${contract.source_contract_id}
- Purpose: ${contract.purpose ?? "Unknown"}
- Current amount: ${amount}
- End date: ${endDate}
- Visible subvendors: ${visibleSubvendors}
- Contact status: ${roleLine}
- Food opportunity rationale: ${rationale}`,
    status: "draft",
  };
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

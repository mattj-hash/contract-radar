import type { Database } from "@/lib/database.types";
import { formatCurrency, formatDate, shortText } from "@/lib/utils";

type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type ContactRow = Database["public"]["Tables"]["manual_contacts"]["Row"];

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
  const rationale =
    opportunity.recommended_action ?? "Rules-based food-service fit signal from Checkbook NYC contract evidence.";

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
    capability_note:
      "Rethink Food supports shelter, emergency, and residential meal programs with fresh prepared meals, culturally responsive service, delivery coordination, utilization reporting, and a subcontract-friendly operating model. Replace or refine this note with approved organization-specific language before sending.",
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

import {
  formatRadarAmount,
  formatRadarDate,
  laneLabels,
  sourceLabels,
} from "@/lib/radar/presentation";
import type { RadarOpportunity } from "@/lib/radar/types";

export function buildCaptureBriefMarkdown(opportunity: RadarOpportunity) {
  const contact = opportunity.contact;
  const contactLine = contact
    ? [contact.name, contact.email, contact.phone].filter(Boolean).join(" | ")
    : `Actual contact unknown. Recommended target role: ${opportunity.recommendedTargetRole}.`;
  const evidence = opportunity.evidence.directEvidence.length
    ? opportunity.evidence.directEvidence.map((item) => `- ${item}`).join("\n")
    : "- No direct food-service fact beyond the official title and scope was published.";
  const inferences = opportunity.evidence.inferences.length
    ? opportunity.evidence.inferences.map((item) => `- ${item}`).join("\n")
    : "- None. This record has direct food-scope evidence.";

  return `# Contract Radar capture brief

## ${opportunity.title}

Generated from official NYC procurement data. Review the source before external use.

## Pursuit decision

- Lane: ${laneLabels[opportunity.lane]}
- Priority: ${opportunity.priority}
- Rules-based score: ${opportunity.score}/100
- Confidence: ${opportunity.confidence}
- Recommended action: ${opportunity.recommendedAction}

## Official source facts

- Source: ${sourceLabels[opportunity.source]}
- Agency: ${opportunity.agency}
- PIN / EPIN: ${opportunity.pin ?? "Not published"}
- Procurement method: ${opportunity.procurementMethod ?? "Not published"}
- Published: ${formatRadarDate(opportunity.publishedAt)}
- Response deadline: ${formatRadarDate(opportunity.dueAt)}
- Anticipated start: ${formatRadarDate(opportunity.anticipatedStartAt)}
- Amount: ${formatRadarAmount(opportunity.amount)}
- Named incumbent / awardee: ${opportunity.incumbentVendor ?? "Not published"}
- Official source: ${opportunity.sourceUrl}

## Scope summary

${opportunity.summary || "No source summary was published."}

## Direct evidence

${evidence}

## Inferences to validate

${inferences}

## Contact

${contactLine}

## Outreach starting point

Subject: Food-service support for ${opportunity.agency} opportunity ${opportunity.pin ?? "[PIN]"}

Hi [Name],

I am reaching out regarding ${opportunity.title}, which is listed by ${sourceLabels[opportunity.source]} for ${opportunity.agency}. We are reviewing whether Rethink Food could support the food-service scope directly or as an operating partner.

I am not assuming the procurement structure or subcontracting plan. Would it be useful to share a concise capability overview and confirm who oversees food service or vendor partnerships for this opportunity?

Best,
[User Name]

## Internal notes

- Go / no-go: [Add decision]
- Owner: [Add owner]
- Next step: [Add next step and date]
- Verified contact: [Add only after manual research]
`;
}

export function buildOutreachPacketMarkdown(opportunity: RadarOpportunity) {
  const greeting = opportunity.contact?.name ?? "[Name]";
  const deadline = formatRadarDate(opportunity.dueAt);
  const sourceFacts = opportunity.evidence.directEvidence.length
    ? opportunity.evidence.directEvidence.map((item) => `- ${item}`).join("\n")
    : "- Review the official source before making any external claim about food scope.";

  return `# Outreach packet: ${opportunity.title}

- Status: Draft for human approval
- Source: ${sourceLabels[opportunity.source]}
- Official record: ${opportunity.sourceUrl}

## Subject

Food-service support for ${opportunity.agency} opportunity ${opportunity.pin ?? "[PIN]"}

## Short email

Hi ${greeting},

I am reaching out regarding ${opportunity.title}, listed by ${sourceLabels[opportunity.source]} for ${opportunity.agency}${opportunity.dueAt ? ` with a published response date of ${deadline}` : ""}. Rethink Food supports shelter, emergency, and residential meal programs with fresh, culturally responsive meals, delivery coordination, utilization reporting, and flexible service models.

I am not assuming the procurement structure or subcontracting plan. If food service is being reviewed directly or through a prime operating partner, I would welcome a brief conversation about where our model may fit.

Best,
[User Name]

## Longer version

Hi ${greeting},

I am reaching out regarding ${opportunity.title}, listed by ${sourceLabels[opportunity.source]} for ${opportunity.agency}. We are reviewing the opportunity early and would like to understand whether there is a direct or partner role for Rethink Food.

Our operating model can support:

- Fresh, culturally responsive prepared meals
- Census, utilization, delivery, and service reporting
- A subcontract-friendly model that can flex with program demand

I am not assuming that food is separately procured or subcontracted. Would it be useful to send a one-page capability summary and confirm who oversees food service or vendor partnerships for this opportunity?

Best,
[User Name]

## Call script

- I saw ${opportunity.agency}'s ${opportunity.title} opportunity in ${sourceLabels[opportunity.source]}.
- I am not assuming the food scope or subcontracting structure; we try to connect early.
- Is meal service self-operated, directly procured, or handled through an operating partner?
- Who oversees food service or vendor review?
- Would it be useful to send a one-page capability summary?

## Evidence summary

- Agency: ${opportunity.agency}
- PIN / EPIN: ${opportunity.pin ?? "Not published"}
- Deadline: ${deadline}
- Named incumbent / awardee: ${opportunity.incumbentVendor ?? "Not published"}
- Recommended target role: ${opportunity.recommendedTargetRole}
${sourceFacts}

## Human review checklist

- [ ] Verify the official record is still current
- [ ] Confirm the recipient is real and relevant
- [ ] Remove unsupported assumptions
- [ ] Add the sender name and signature
- [ ] Approve before sending manually
`;
}

export function buildProposalSkeletonMarkdown(opportunity: RadarOpportunity) {
  const evidence = opportunity.evidence.directEvidence.length
    ? opportunity.evidence.directEvidence.map((item) => `- ${item}`).join("\n")
    : "- [Validate the food-service scope in the official solicitation]";

  return `# Food Service Readiness Packet for ${opportunity.agency}

- Opportunity: ${opportunity.title}
- PIN / EPIN: ${opportunity.pin ?? "Not published"}
- Status: Working skeleton, not submission-ready
- Official source: ${opportunity.sourceUrl}

> This packet contains no assumed resident counts, site addresses, menus, volumes, or pricing. Replace placeholders only with verified solicitation or user-entered information.

## 1. Opportunity Summary

${opportunity.summary || "[Insert verified scope summary]"}

## 2. Checkbook and Procurement Evidence

${evidence}

## 3. Why This May Be a Food-Service Opportunity

${opportunity.evidence.inferences.length ? opportunity.evidence.inferences.map((item) => `- ${item}`).join("\n") : "- The official notice contains direct food-service language."}

## 4. Transmittal Letter

[Address the verified procurement contact and state the precise proposed role.]

## 5. Proposer Profile

[Insert verified organizational history, legal structure, certifications, and authorized signatory.]

## 6. Technical Approach

[Describe sourcing, meal production, delivery, staffing, mobilization, service recovery, and prime-contractor coordination after scope confirmation.]

## 7. Similar Experience

[Insert verified comparable engagements, references, dates, and volumes.]

## 8. Scope Placeholder

- Sites: [Not published / confirm]
- Population served: [Not published / confirm]
- Meal types: [Not published / confirm]
- Daily volume: [Not published / confirm]
- Delivery windows: [Not published / confirm]
- Service start: ${formatRadarDate(opportunity.anticipatedStartAt)}

## 9. Sample Monthly Menu

[Develop only after dietary, cultural, nutritional, cycle, and approval requirements are confirmed.]

## 10. Adolescent and Infant Menu

[Include only if the verified scope requires age-specific service.]

## 11. Quality Control

[Insert HACCP controls, temperature verification, corrective action, complaint handling, and audit process.]

## 12. Records and Reports

[Insert proposed census, utilization, delivery, waste, incident, invoice, and performance reporting after requirements are known.]

## 13. Food Safety

[Insert permits, certifications, allergen controls, sanitation, traceability, recall, and emergency procedures.]

## 14. Insurance

[Confirm general liability, auto, workers compensation, disability, umbrella, and any agency-specific limits.]

## 15. Warranties

[Insert only warranties required by the solicitation or agreed subcontract.]

## 16. Subcontractor Disclosure

[Identify all proposed subcontractors and their roles, or state none.]

## 17. Pricing Table

| Item | Unit | Estimated quantity | Unit price | Extended price |
|---|---:|---:|---:|---:|
| [Meal/service item] | [unit] | [confirm] | [price] | [total] |

Pricing assumptions: [Document food, labor, delivery, packaging, equipment, inflation, minimums, and change-order assumptions.]

## 18. Attachment Checklist

- [ ] Signed transmittal letter
- [ ] Required forms and certifications
- [ ] Organization chart and key staff resumes
- [ ] Similar-experience references
- [ ] Food safety permits and certificates
- [ ] Insurance certificates
- [ ] Sample menu, if required
- [ ] Pricing forms
- [ ] Subcontractor disclosures
- [ ] MWBE participation plan, if required
- [ ] Exceptions and assumptions log

## 19. Missing Information Needed From Agency or Prime

- [ ] Complete solicitation and amendments
- [ ] Site count and addresses
- [ ] Population and census history
- [ ] Meal types and daily volumes
- [ ] Dietary and cultural requirements
- [ ] Delivery and storage constraints
- [ ] Equipment ownership and maintenance responsibility
- [ ] Reporting and invoicing requirements
- [ ] Mobilization period
- [ ] Pricing format and escalation rules
`;
}

import type { Database } from "@/lib/database.types";

type OutreachPacket = Database["public"]["Tables"]["outreach_packets"]["Row"];
type ProposalPacket = Database["public"]["Tables"]["proposal_packets"]["Row"];

export function outreachPacketMarkdown(packet: OutreachPacket) {
  return `# ${packet.subject}

## Evidence Summary

${packet.evidence_summary}

## Short Email

${packet.short_email}

## Long Email

${packet.long_email}

## Call Script

${packet.call_script}

## Capability Note

${packet.capability_note}
`;
}

export function proposalPacketMarkdown(packet: ProposalPacket) {
  return `# ${packet.title}

## Executive Summary

${packet.executive_summary}

## Compliance Outline

${packet.compliance_outline}

## Technical Approach

${packet.technical_approach}

## Pricing Assumptions

${packet.pricing_assumptions}

## Attachment Checklist

${packet.attachment_checklist}
`;
}

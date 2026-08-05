import type { Database } from "@/lib/database.types";

type AgentRunRow = Database["public"]["Tables"]["agent_runs"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type ImportJobRow = Database["public"]["Tables"]["import_jobs"]["Row"];
type ManualContactRow = Database["public"]["Tables"]["manual_contacts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type OutreachPacketRow = Database["public"]["Tables"]["outreach_packets"]["Row"];
type ProposalPacketRow = Database["public"]["Tables"]["proposal_packets"]["Row"];

export type WorkflowStatus = "idle" | "running" | "succeeded" | "failed" | "blocked" | "degraded";
export type WorkflowStageTone = "neutral" | "good" | "warning" | "danger" | "accent";

export type WorkflowServiceId =
  | "checkbook_import"
  | "normalization"
  | "opportunity_scoring"
  | "manual_contact_research"
  | "outreach_draft"
  | "proposal_draft"
  | "human_review_export";

export type WorkflowServiceMonitor = {
  id: WorkflowServiceId;
  name: string;
  role: string;
  status: WorkflowStatus;
  currentTask: string;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  runCount: number;
  failureCount: number;
  averageRuntimeMs: number | null;
};

export type WorkflowSourceMonitor = {
  id: "checkbook_nyc_api";
  name: string;
  status: WorkflowStatus;
  recordsFound: number;
  lastScanAt: string | null;
  detail: string;
  requirement: string;
};

export type WorkflowTimelineStep = {
  id: WorkflowServiceId;
  label: string;
  status: WorkflowStatus;
  timestamp: string | null;
  detail: string;
  errorMessage: string | null;
};

export type WorkflowPipelineStage = {
  id: string;
  label: string;
  count: number;
  detail: string;
  tone: WorkflowStageTone;
};

export type WorkflowDraftQueueItem = {
  id: string;
  opportunityId: string | null;
  title: string;
  packetType: "outreach" | "proposal";
  agency: string;
  prime: string;
  deadline: string | null;
  fitScore: number | null;
  eligibilityNotes: string;
  suggestedResponse: string;
  href: string;
};

export type WorkflowAuditEvent = {
  id: string;
  timestamp: string | null;
  label: string;
  detail: string;
  status: WorkflowStatus;
};

export type WorkflowMonitorData = {
  dataMode: "supabase" | "snapshot" | "empty";
  snapshotGeneratedAt: string | null;
  writable: boolean;
  totals: {
    stages: number;
    healthyStages: number;
    blockedStages: number;
    failedStages: number;
    opportunities: number;
    draftsReady: number;
    contactGaps: number;
  };
  services: WorkflowServiceMonitor[];
  sources: WorkflowSourceMonitor[];
  timeline: WorkflowTimelineStep[];
  pipeline: WorkflowPipelineStage[];
  draftQueue: WorkflowDraftQueueItem[];
  auditEvents: WorkflowAuditEvent[];
};

export type WorkflowMonitorInput = {
  dataMode: WorkflowMonitorData["dataMode"];
  writable: boolean;
  snapshotGeneratedAt?: string | null;
  importedQueries?: Array<{ records: number }>;
  importJobs: ImportJobRow[];
  contracts: ContractRow[];
  opportunities: OpportunityRow[];
  manualContacts: ManualContactRow[];
  outreachPackets: OutreachPacketRow[];
  proposalPackets: ProposalPacketRow[];
  agentRuns?: AgentRunRow[];
};

type ServiceDefinition = Pick<WorkflowServiceMonitor, "id" | "name" | "role"> & {
  agentNames: string[];
};

const serviceDefinitions: ServiceDefinition[] = [
  {
    id: "checkbook_import",
    name: "Checkbook import",
    role: "Fetches one bounded page of Checkbook NYC contract records and logs an import job.",
    agentNames: ["checkbookIngestionAgent"],
  },
  {
    id: "normalization",
    name: "Vendor and contract normalization",
    role: "Normalizes Checkbook vendors, contracts, and visible subcontracts during ingestion.",
    agentNames: ["checkbookIngestionAgent"],
  },
  {
    id: "opportunity_scoring",
    name: "Deterministic opportunity scoring",
    role: "Applies the documented food, shelter, agency, amount, subvendor, and expiration rules.",
    agentNames: ["opportunityScoringAgent"],
  },
  {
    id: "manual_contact_research",
    name: "Manual contact research",
    role: "Tracks verified contacts entered by a user; it never invents names or email addresses.",
    agentNames: [],
  },
  {
    id: "outreach_draft",
    name: "Outreach draft generation",
    role: "Builds deterministic outreach drafts from Checkbook evidence and manual contacts.",
    agentNames: ["outreachPacketAgent"],
  },
  {
    id: "proposal_draft",
    name: "Proposal skeleton generation",
    role: "Builds a local-template proposal skeleton without fabricating scope, menus, sites, or pricing.",
    agentNames: ["proposalPacketAgent"],
  },
  {
    id: "human_review_export",
    name: "Human review and export",
    role: "Keeps drafts inside Contract Radar for review, copy, and Markdown export only.",
    agentNames: [],
  },
];

export function buildWorkflowMonitor(input: WorkflowMonitorInput): WorkflowMonitorData {
  const agentRuns = input.agentRuns ?? [];
  const contactsByVendor = countContactsByVendor(input.manualContacts);
  const contactGaps = input.opportunities.filter(
    (opportunity) => !opportunity.prime_vendor_id || !contactsByVendor.has(opportunity.prime_vendor_id),
  ).length;
  const draftCount =
    input.outreachPackets.filter((packet) => isReviewableStatus(packet.status)).length +
    input.proposalPackets.filter((packet) => isReviewableStatus(packet.status)).length;
  const services = serviceDefinitions.map((definition) => {
    const runs = agentRuns.filter((run) => definition.agentNames.includes(run.agent_name));
    return runs.length > 0
      ? serviceFromRuns(definition, runs)
      : serviceFromData(definition, input, contactGaps, draftCount);
  });
  const latestImport = newestImport(input.importJobs);

  return {
    dataMode: input.dataMode,
    snapshotGeneratedAt: input.snapshotGeneratedAt ?? null,
    writable: input.writable,
    totals: {
      stages: services.length,
      healthyStages: services.filter((service) => service.status === "succeeded" || service.status === "idle").length,
      blockedStages: services.filter((service) => service.status === "blocked").length,
      failedStages: services.filter((service) => service.status === "failed" || service.status === "degraded").length,
      opportunities: input.opportunities.length,
      draftsReady: draftCount,
      contactGaps,
    },
    services,
    sources: [
      {
        id: "checkbook_nyc_api",
        name: "Checkbook NYC API",
        status: sourceStatus(input, latestImport),
        recordsFound: input.contracts.length,
        lastScanAt: latestImport?.finished_at ?? latestImport?.started_at ?? input.snapshotGeneratedAt ?? null,
        detail: "NYC contract, prime vendor, and visible subcontract evidence.",
        requirement: "This is Contract Radar's only external imported data source.",
      },
    ],
    timeline: buildTimeline(input, services, latestImport, contactGaps),
    pipeline: buildPipeline(input, contactGaps),
    draftQueue: buildDraftQueue(input, contactsByVendor),
    auditEvents: buildAuditEvents(input, latestImport),
  };
}

function serviceFromRuns(definition: ServiceDefinition, runs: AgentRunRow[]): WorkflowServiceMonitor {
  const sorted = runs.toSorted((left, right) => right.started_at.localeCompare(left.started_at));
  const latest = sorted[0] ?? null;
  const failedRuns = sorted.filter((run) => run.status === "failed");
  const latestSuccess = sorted.find((run) => run.status === "succeeded") ?? null;
  const latestFailure = failedRuns[0] ?? null;
  const consecutiveFailures = countConsecutiveFailures(sorted);

  return {
    id: definition.id,
    name: definition.name,
    role: definition.role,
    status: consecutiveFailures >= 3 ? "degraded" : normalizeRunStatus(latest?.status),
    currentTask: summarizeLatestRun(latest),
    lastSuccessAt: latestSuccess?.finished_at ?? null,
    lastErrorAt: latestFailure?.finished_at ?? latestFailure?.started_at ?? null,
    lastError: latestFailure?.error_message ?? null,
    runCount: sorted.length,
    failureCount: failedRuns.length,
    averageRuntimeMs: averageRuntimeMs(sorted),
  };
}

function serviceFromData(
  definition: ServiceDefinition,
  input: WorkflowMonitorInput,
  contactGaps: number,
  draftCount: number,
): WorkflowServiceMonitor {
  const base = {
    id: definition.id,
    name: definition.name,
    role: definition.role,
    lastSuccessAt: null,
    lastErrorAt: null,
    lastError: null,
    runCount: 0,
    failureCount: 0,
    averageRuntimeMs: null,
  };

  switch (definition.id) {
    case "checkbook_import":
      return input.contracts.length > 0
        ? { ...base, status: "succeeded", currentTask: `${input.contracts.length} Checkbook contracts are available.` }
        : { ...base, status: "idle", currentTask: "Waiting for a Checkbook import or bundled snapshot." };
    case "normalization":
      return input.contracts.length > 0
        ? { ...base, status: "succeeded", currentTask: "Checkbook records are normalized for operator review." }
        : { ...base, status: "idle", currentTask: "Waiting for Checkbook records." };
    case "opportunity_scoring":
      return input.opportunities.length > 0
        ? { ...base, status: "succeeded", currentTask: `${input.opportunities.length} active opportunities are scored.` }
        : { ...base, status: "idle", currentTask: "Waiting for normalized contracts." };
    case "manual_contact_research":
      return contactGaps > 0
        ? { ...base, status: "blocked", currentTask: `${contactGaps} opportunities have no verified manual contact.` }
        : { ...base, status: "succeeded", currentTask: "Every active opportunity has a user-entered contact." };
    case "outreach_draft":
      return input.outreachPackets.length > 0
        ? { ...base, status: "succeeded", currentTask: `${input.outreachPackets.length} outreach drafts are available.` }
        : { ...base, status: "idle", currentTask: "No outreach packet has been generated." };
    case "proposal_draft":
      return input.proposalPackets.length > 0
        ? { ...base, status: "succeeded", currentTask: `${input.proposalPackets.length} proposal skeletons are available.` }
        : { ...base, status: "idle", currentTask: "No proposal skeleton has been generated." };
    case "human_review_export":
      return draftCount > 0
        ? { ...base, status: "blocked", currentTask: `${draftCount} packets remain subject to human review and manual export.` }
        : { ...base, status: "idle", currentTask: "No packets are waiting for review." };
  }
}

function buildTimeline(
  input: WorkflowMonitorInput,
  services: WorkflowServiceMonitor[],
  latestImport: ImportJobRow | null,
  contactGaps: number,
): WorkflowTimelineStep[] {
  const byId = new Map(services.map((service) => [service.id, service]));
  const latestScoring = latestRun(input.agentRuns ?? [], ["opportunityScoringAgent"]);
  const latestOutreach = latestRun(input.agentRuns ?? [], ["outreachPacketAgent"]);
  const latestProposal = latestRun(input.agentRuns ?? [], ["proposalPacketAgent"]);

  return [
    timelineStep("checkbook_import", byId, latestImport?.finished_at ?? input.snapshotGeneratedAt ?? null, `${input.contracts.length} Checkbook contracts available.`, latestImport?.error_message ?? null),
    timelineStep("normalization", byId, latestImport?.finished_at ?? input.snapshotGeneratedAt ?? null, "Prime vendors, contracts, and visible subcontracts are normalized during import.", latestImport?.error_message ?? null),
    timelineStep("opportunity_scoring", byId, latestScoring?.finished_at ?? input.snapshotGeneratedAt ?? null, `${input.opportunities.length} active opportunities produced by deterministic scoring.`, latestScoring?.error_message ?? null),
    timelineStep("manual_contact_research", byId, null, `${contactGaps} opportunities still need a user-entered contact.`, null),
    timelineStep("outreach_draft", byId, latestOutreach?.finished_at ?? input.snapshotGeneratedAt ?? null, `${input.outreachPackets.length} outreach drafts stored.`, latestOutreach?.error_message ?? null),
    timelineStep("proposal_draft", byId, latestProposal?.finished_at ?? input.snapshotGeneratedAt ?? null, `${input.proposalPackets.length} proposal skeletons stored.`, latestProposal?.error_message ?? null),
    timelineStep("human_review_export", byId, null, "Packets can be reviewed, copied, and exported as Markdown. Contract Radar does not send them.", null),
  ];
}

function timelineStep(
  id: WorkflowServiceId,
  services: Map<WorkflowServiceId, WorkflowServiceMonitor>,
  timestamp: string | null,
  detail: string,
  errorMessage: string | null,
): WorkflowTimelineStep {
  const service = services.get(id);
  return {
    id,
    label: service?.name ?? id,
    status: service?.status ?? "idle",
    timestamp,
    detail,
    errorMessage,
  };
}

function buildPipeline(input: WorkflowMonitorInput, contactGaps: number): WorkflowPipelineStage[] {
  return [
    { id: "imported", label: "Imported", count: input.contracts.length, detail: "Checkbook contract records normalized.", tone: "neutral" },
    { id: "scored", label: "Scored opportunities", count: input.opportunities.length, detail: "Non-ignored deterministic opportunities.", tone: "accent" },
    { id: "contact_gaps", label: "Manual contact gaps", count: contactGaps, detail: "No verified person has been entered.", tone: "warning" },
    { id: "outreach", label: "Outreach drafts", count: input.outreachPackets.filter((packet) => isReviewableStatus(packet.status)).length, detail: "Drafts generated from Checkbook evidence.", tone: "good" },
    { id: "proposal", label: "Proposal skeletons", count: input.proposalPackets.filter((packet) => isReviewableStatus(packet.status)).length, detail: "Local-template skeletons with scope placeholders.", tone: "good" },
    { id: "review", label: "Human review / export", count: input.outreachPackets.filter((packet) => isReviewableStatus(packet.status)).length + input.proposalPackets.filter((packet) => isReviewableStatus(packet.status)).length, detail: "Packets available for manual review, copy, or Markdown export.", tone: "accent" },
  ];
}

function buildDraftQueue(
  input: WorkflowMonitorInput,
  contactsByVendor: Map<string, number>,
): WorkflowDraftQueueItem[] {
  const opportunitiesById = new Map(input.opportunities.map((opportunity) => [opportunity.id, opportunity]));
  const contractsById = new Map(input.contracts.map((contract) => [contract.id, contract]));
  const queue: WorkflowDraftQueueItem[] = [];

  for (const packet of input.outreachPackets) {
    if (!isReviewableStatus(packet.status)) {
      continue;
    }
    const opportunity = packet.opportunity_id ? opportunitiesById.get(packet.opportunity_id) ?? null : null;
    const contract = opportunity?.contract_id ? contractsById.get(opportunity.contract_id) ?? null : null;
    queue.push({
      id: packet.id,
      opportunityId: opportunity?.id ?? null,
      title: packet.subject,
      packetType: "outreach",
      agency: contract?.contracting_agency ?? "Unknown agency",
      prime: contract?.prime_vendor_name ?? "Unknown prime",
      deadline: contract?.end_date ?? null,
      fitScore: opportunity?.fit_score ?? null,
      eligibilityNotes: contactNote(opportunity, contactsByVendor),
      suggestedResponse: packet.short_email,
      href: `/outreach/${packet.id}`,
    });
  }

  for (const packet of input.proposalPackets) {
    if (!isReviewableStatus(packet.status)) {
      continue;
    }
    const opportunity = packet.opportunity_id ? opportunitiesById.get(packet.opportunity_id) ?? null : null;
    const contract = opportunity?.contract_id ? contractsById.get(opportunity.contract_id) ?? null : null;
    queue.push({
      id: packet.id,
      opportunityId: opportunity?.id ?? null,
      title: packet.title,
      packetType: "proposal",
      agency: contract?.contracting_agency ?? "Unknown agency",
      prime: contract?.prime_vendor_name ?? "Unknown prime",
      deadline: contract?.end_date ?? null,
      fitScore: opportunity?.fit_score ?? null,
      eligibilityNotes: "Scope, pricing, site details, menus, and compliance facts require human confirmation.",
      suggestedResponse: packet.executive_summary,
      href: `/proposal/${packet.id}`,
    });
  }

  return queue.toSorted((left, right) => (right.fitScore ?? -1) - (left.fitScore ?? -1)).slice(0, 30);
}

function buildAuditEvents(input: WorkflowMonitorInput, latestImport: ImportJobRow | null): WorkflowAuditEvent[] {
  const events: WorkflowAuditEvent[] = [
    {
      id: "source-policy",
      timestamp: null,
      label: "Checkbook-only source policy",
      detail: "Imported contract, vendor, and subcontract records may come only from the Checkbook NYC API.",
      status: "succeeded",
    },
    {
      id: "contact-policy",
      timestamp: null,
      label: "No fabricated contacts",
      detail: "Names and email addresses appear only when a user enters them manually.",
      status: "succeeded",
    },
    {
      id: "delivery-policy",
      timestamp: null,
      label: "Manual review and export only",
      detail: "Contract Radar generates drafts but does not send email or submit proposals.",
      status: "succeeded",
    },
  ];

  if (latestImport) {
    events.push({
      id: `import-${latestImport.id}`,
      timestamp: latestImport.finished_at ?? latestImport.started_at ?? latestImport.created_at,
      label: "Latest Checkbook import",
      detail: `${latestImport.response_record_count ?? 0} rows; ${latestImport.status}.`,
      status: normalizeRunStatus(latestImport.status),
    });
  }

  return events;
}

function contactNote(opportunity: OpportunityRow | null, contactsByVendor: Map<string, number>) {
  if (!opportunity?.prime_vendor_id || !contactsByVendor.has(opportunity.prime_vendor_id)) {
    return `Actual contact unknown. Research the recommended role manually: ${opportunity?.recommended_target_role ?? "manual review"}.`;
  }

  return "A user-entered contact exists; verify it before external use.";
}

function countContactsByVendor(contacts: ManualContactRow[]) {
  const counts = new Map<string, number>();
  for (const contact of contacts) {
    if (contact.vendor_id) {
      counts.set(contact.vendor_id, (counts.get(contact.vendor_id) ?? 0) + 1);
    }
  }
  return counts;
}

function sourceStatus(input: WorkflowMonitorInput, latestImport: ImportJobRow | null): WorkflowStatus {
  if (latestImport?.status === "failed") {
    return "failed";
  }
  if (latestImport?.status === "running" || latestImport?.status === "queued") {
    return "running";
  }
  if (input.contracts.length > 0 || (input.importedQueries?.length ?? 0) > 0) {
    return "succeeded";
  }
  return "idle";
}

function newestImport(importJobs: ImportJobRow[]) {
  return importJobs.toSorted((left, right) => importTimestamp(right).localeCompare(importTimestamp(left)))[0] ?? null;
}

function importTimestamp(job: ImportJobRow) {
  return job.finished_at ?? job.started_at ?? job.created_at;
}

function latestRun(runs: AgentRunRow[], names: string[]) {
  return runs
    .filter((run) => names.includes(run.agent_name))
    .toSorted((left, right) => right.started_at.localeCompare(left.started_at))[0] ?? null;
}

function normalizeRunStatus(status: string | undefined): WorkflowStatus {
  if (status === "running" || status === "succeeded" || status === "failed") {
    return status;
  }
  if (status === "queued") {
    return "running";
  }
  return "idle";
}

function summarizeLatestRun(run: AgentRunRow | null) {
  if (!run) {
    return "No recorded run yet.";
  }
  if (run.status === "running") {
    return "A recorded run is in progress.";
  }
  if (run.status === "failed") {
    return run.error_message ?? "The latest recorded run failed.";
  }
  return "The latest recorded run succeeded.";
}

function countConsecutiveFailures(runs: AgentRunRow[]) {
  let count = 0;
  for (const run of runs) {
    if (run.status !== "failed") {
      break;
    }
    count += 1;
  }
  return count;
}

function averageRuntimeMs(runs: AgentRunRow[]) {
  const durations = runs.flatMap((run) => {
    if (!run.finished_at) {
      return [];
    }
    const started = new Date(run.started_at).getTime();
    const finished = new Date(run.finished_at).getTime();
    return Number.isFinite(started) && Number.isFinite(finished) && finished >= started ? [finished - started] : [];
  });

  if (durations.length === 0) {
    return null;
  }
  return durations.reduce((sum, duration) => sum + duration, 0) / durations.length;
}

function isReviewableStatus(status: string) {
  return status === "draft" || status === "approved";
}

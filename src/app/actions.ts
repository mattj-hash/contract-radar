"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CheckbookIngestionError, checkbookIngestionAgent } from "@/lib/agents/ingestion";
import { opportunityScoringAgent } from "@/lib/agents/opportunity-scoring";
import { outreachPacketAgent } from "@/lib/agents/outreach";
import { proposalPacketAgent } from "@/lib/agents/proposal";
import type { OpportunityStatus } from "@/lib/database.types";
import { outreachPacketStatusSchema, proposalPacketStatusSchema } from "@/lib/packets/status";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseAdminEnv } from "@/lib/supabase/server";

export type ActionState = {
  ok: boolean;
  message: string;
};

const importSchema = z.object({
  status: z.enum(["registered", "pending"]),
  category: z.enum(["expense", "revenue", "all"]),
  max_records: z.coerce.number().int().min(1).max(1000),
  agency_code: z.string().trim().optional(),
  end_from: z.string().trim().optional(),
  end_to: z.string().trim().optional(),
  fiscal_years: z.array(z.string().trim().regex(/^\d{4}$/)).max(10).default([]),
});

const statusSchema = z.object({
  opportunity_id: z.string().uuid(),
  status: z.enum([
    "new",
    "needs_review",
    "contact_research",
    "outreach_ready",
    "outreach_sent",
    "meeting_requested",
    "meeting_booked",
    "proposal_requested",
    "proposal_drafted",
    "submitted",
    "won",
    "lost",
    "dormant",
  ]),
});

const opportunityActionSchema = z.object({
  opportunity_id: z.string().uuid(),
});

const contactSchema = z.object({
  vendor_id: z.string().uuid(),
  name: z.string().trim().min(1),
  title: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().optional(),
  source_note: z.string().trim().optional(),
  is_primary: z.boolean().default(false),
});

const outreachUpdateSchema = z.object({
  id: z.string().uuid(),
  subject: z.string().trim().min(1),
  short_email: z.string().trim().min(1),
  long_email: z.string().trim().min(1),
  call_script: z.string().trim().min(1),
  capability_note: z.string().trim().min(1),
  evidence_summary: z.string().trim().min(1),
  status: outreachPacketStatusSchema,
});

const proposalUpdateSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1),
  executive_summary: z.string().trim().min(1),
  compliance_outline: z.string().trim().min(1),
  technical_approach: z.string().trim().min(1),
  pricing_assumptions: z.string().trim().min(1),
  attachment_checklist: z.string().trim().min(1),
  status: proposalPacketStatusSchema,
});

export async function runImportAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const authError = await requireAgentReady();
  if (authError) {
    return authError;
  }

  const fiscalYears = formData.getAll("fiscal_years").map(String).filter(Boolean);
  const parsed = importSchema.safeParse({
    status: formData.get("status"),
    category: formData.get("category"),
    max_records: formData.get("max_records"),
    agency_code: formData.get("agency_code") ?? undefined,
    end_from: formData.get("end_from") ?? undefined,
    end_to: formData.get("end_to") ?? undefined,
    fiscal_years: fiscalYears,
  });

  if (!parsed.success) {
    return { ok: false, message: z.prettifyError(parsed.error) };
  }

  try {
    const years = parsed.data.fiscal_years.length > 0 ? parsed.data.fiscal_years : [undefined];
    let recordsFetched = 0;
    let contractsUpserted = 0;
    let subcontractsUpserted = 0;
    let contractsScored = 0;
    let remainingRecords = parsed.data.max_records;

    for (const fiscalYear of years) {
      if (remainingRecords <= 0) {
        break;
      }
      const endDateRange =
        parsed.data.end_from || parsed.data.end_to
          ? {
              from: cleanOptional(parsed.data.end_from),
              to: cleanOptional(parsed.data.end_to),
            }
          : undefined;
      let result: Awaited<ReturnType<typeof checkbookIngestionAgent>>;
      try {
        result = await checkbookIngestionAgent({
          status: parsed.data.status,
          category: parsed.data.category,
          max_records: remainingRecords,
          fiscal_year: fiscalYear,
          agency_code: cleanOptional(parsed.data.agency_code),
          end_date_range: endDateRange,
        });
      } catch (error: unknown) {
        if (error instanceof CheckbookIngestionError && error.touchedContractIds.length > 0) {
          await opportunityScoringAgent({ contractIds: error.touchedContractIds });
        }
        throw error;
      }
      recordsFetched += result.recordsFetched;
      contractsUpserted += result.contractsUpserted;
      subcontractsUpserted += result.subcontractsUpserted;
      remainingRecords -= result.recordsFetched;

      if (result.touchedContractIds.length > 0) {
        const scoring = await opportunityScoringAgent({ contractIds: result.touchedContractIds });
        contractsScored += scoring.contractsReviewed;
      }
    }

    revalidateAll();

    return {
      ok: true,
      message: `Import complete: ${recordsFetched} of ${parsed.data.max_records} allowed Checkbook rows, ${contractsUpserted} contract records, ${subcontractsUpserted} visible subcontracts, ${contractsScored} contracts scored.`,
    };
  } catch (error: unknown) {
    return { ok: false, message: error instanceof Error ? error.message : "Import failed." };
  }
}

export async function runScoringAction(): Promise<void> {
  const authError = await requireAgentReady();
  if (authError) {
    throw new Error(authError.message);
  }

  await opportunityScoringAgent();
  revalidateAll();
}

export async function generateOutreachAction(formData: FormData): Promise<void> {
  const authError = await requireAgentReady();
  if (authError) {
    throw new Error(authError.message);
  }

  const parsed = opportunityActionSchema.safeParse({ opportunity_id: formData.get("opportunity_id") });
  if (!parsed.success) {
    throw new Error(z.prettifyError(parsed.error));
  }
  await outreachPacketAgent(parsed.data.opportunity_id);
  revalidateAll();
}

export async function generateProposalAction(formData: FormData): Promise<void> {
  const authError = await requireAgentReady();
  if (authError) {
    throw new Error(authError.message);
  }

  const parsed = opportunityActionSchema.safeParse({ opportunity_id: formData.get("opportunity_id") });
  if (!parsed.success) {
    throw new Error(z.prettifyError(parsed.error));
  }
  await proposalPacketAgent(parsed.data.opportunity_id);
  revalidateAll();
}

export async function updateOpportunityStatusAction(opportunityId: string, status: OpportunityStatus) {
  const authError = await requireAgentReady();
  if (authError) {
    return authError;
  }

  const parsed = statusSchema.safeParse({ opportunity_id: opportunityId, status });
  if (!parsed.success) {
    return { ok: false, message: z.prettifyError(parsed.error) };
  }

  const { error } = await getSupabaseAdminClient()
    .from("opportunities")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.opportunity_id);
  if (error) {
    return { ok: false, message: error.message };
  }

  revalidateAll();
  return { ok: true, message: "Status updated." };
}

export async function addManualContactAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const authError = await requireAgentReady();
  if (authError) {
    return authError;
  }

  const parsed = contactSchema.safeParse({
    vendor_id: formData.get("vendor_id"),
    name: formData.get("name"),
    title: formData.get("title") ?? undefined,
    email: formData.get("email") ?? undefined,
    phone: formData.get("phone") ?? undefined,
    source_note: formData.get("source_note") ?? undefined,
    is_primary: formData.get("is_primary") === "on",
  });

  if (!parsed.success) {
    return { ok: false, message: z.prettifyError(parsed.error) };
  }

  const supabase = getSupabaseAdminClient();
  if (parsed.data.is_primary) {
    await supabase.from("manual_contacts").update({ is_primary: false }).eq("vendor_id", parsed.data.vendor_id);
  }

  const { error } = await supabase.from("manual_contacts").insert({
    vendor_id: parsed.data.vendor_id,
    name: parsed.data.name,
    title: cleanNullable(parsed.data.title),
    email: cleanNullable(parsed.data.email),
    phone: cleanNullable(parsed.data.phone),
    source_note: cleanNullable(parsed.data.source_note),
    is_primary: parsed.data.is_primary,
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidateAll();
  return { ok: true, message: "Manual contact added." };
}

export async function updateOutreachPacketAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authError = await requireAgentReady();
  if (authError) {
    return authError;
  }

  const parsed = outreachUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, message: z.prettifyError(parsed.error) };
  }

  const { id, ...values } = parsed.data;
  const { error } = await getSupabaseAdminClient().from("outreach_packets").update(values).eq("id", id);
  if (error) {
    return { ok: false, message: error.message };
  }

  revalidateAll();
  return { ok: true, message: "Outreach packet saved." };
}

export async function updateProposalPacketAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authError = await requireAgentReady();
  if (authError) {
    return authError;
  }

  const parsed = proposalUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, message: z.prettifyError(parsed.error) };
  }

  const { id, ...values } = parsed.data;
  const { error } = await getSupabaseAdminClient().from("proposal_packets").update(values).eq("id", id);
  if (error) {
    return { ok: false, message: error.message };
  }

  revalidateAll();
  return { ok: true, message: "Proposal packet saved." };
}

async function requireAgentReady(): Promise<ActionState | null> {
  if (!hasSupabaseAdminEnv()) {
    return {
      ok: false,
      message: "Supabase URL, anon key, and service role key are required for this action.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false, message: "You must be logged in." };
  }

  return null;
}

function cleanOptional(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function cleanNullable(value: string | undefined) {
  return cleanOptional(value) ?? null;
}

function revalidateAll() {
  revalidatePath("/dashboard");
  revalidatePath("/imports");
  revalidatePath("/contracts");
  revalidatePath("/vendors");
  revalidatePath("/opportunities");
  revalidatePath("/workflow");
}

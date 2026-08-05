"use client";

import { useActionState } from "react";
import { updateProposalPacketAction, type ActionState } from "@/app/actions";
import type { Database } from "@/lib/database.types";
import { Field, inputClass } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";

const initialState: ActionState = { ok: false, message: "" };
type ProposalPacket = Database["public"]["Tables"]["proposal_packets"]["Row"];
const largeTextarea =
  "min-h-64 w-full rounded-md border border-border bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100";

export function ProposalEditor({ packet, writable }: { packet: ProposalPacket; writable: boolean }) {
  const [state, action] = useActionState(updateProposalPacketAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={packet.id} />
      <Field label="Title">
        <input name="title" className={inputClass} defaultValue={packet.title} readOnly={!writable} />
      </Field>
      <Field label="Executive summary">
        <textarea name="executive_summary" className={largeTextarea} defaultValue={packet.executive_summary} readOnly={!writable} />
      </Field>
      <Field label="Compliance outline">
        <textarea name="compliance_outline" className={largeTextarea} defaultValue={packet.compliance_outline} readOnly={!writable} />
      </Field>
      <Field label="Technical approach">
        <textarea name="technical_approach" className={largeTextarea} defaultValue={packet.technical_approach} readOnly={!writable} />
      </Field>
      <Field label="Pricing assumptions">
        <textarea name="pricing_assumptions" className={largeTextarea} defaultValue={packet.pricing_assumptions} readOnly={!writable} />
      </Field>
      <Field label="Attachment checklist">
        <textarea name="attachment_checklist" className={largeTextarea} defaultValue={packet.attachment_checklist} readOnly={!writable} />
      </Field>
      <Field label="Status">
        <select name="status" className={inputClass} defaultValue={packet.status} disabled={!writable}>
          <option value="draft">draft</option>
          <option value="approved">approved</option>
          <option value="submitted">submitted</option>
        </select>
      </Field>
      {writable ? (
        <div className="flex items-center gap-3">
          <PendingButton pendingText="Saving">Save packet</PendingButton>
          {state.message ? (
            <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</span>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

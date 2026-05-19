"use client";

import { useActionState } from "react";
import { updateOutreachPacketAction, type ActionState } from "@/app/actions";
import type { Database } from "@/lib/database.types";
import { Field, inputClass, textareaClass } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";

const initialState: ActionState = { ok: false, message: "" };
type OutreachPacket = Database["public"]["Tables"]["outreach_packets"]["Row"];

export function OutreachEditor({ packet }: { packet: OutreachPacket }) {
  const [state, action] = useActionState(updateOutreachPacketAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={packet.id} />
      <Field label="Subject">
        <input name="subject" className={inputClass} defaultValue={packet.subject} />
      </Field>
      <Field label="Short email">
        <textarea name="short_email" className={textareaClass} defaultValue={packet.short_email} />
      </Field>
      <Field label="Long email">
        <textarea name="long_email" className="min-h-64 w-full rounded-md border border-border bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" defaultValue={packet.long_email} />
      </Field>
      <Field label="Call script">
        <textarea name="call_script" className={textareaClass} defaultValue={packet.call_script} />
      </Field>
      <Field label="Capability note">
        <textarea name="capability_note" className={textareaClass} defaultValue={packet.capability_note} />
      </Field>
      <Field label="Evidence summary">
        <textarea name="evidence_summary" className={textareaClass} defaultValue={packet.evidence_summary} />
      </Field>
      <Field label="Status">
        <select name="status" className={inputClass} defaultValue={packet.status}>
          <option value="draft">draft</option>
          <option value="approved">approved</option>
          <option value="sent">sent</option>
        </select>
      </Field>
      <div className="flex items-center gap-3">
        <PendingButton pendingText="Saving">Save packet</PendingButton>
        {state.message ? (
          <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</span>
        ) : null}
      </div>
    </form>
  );
}

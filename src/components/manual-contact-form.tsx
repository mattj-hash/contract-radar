"use client";

import { useActionState } from "react";
import { addManualContactAction, type ActionState } from "@/app/actions";
import { Field, inputClass, textareaClass } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";

const initialState: ActionState = { ok: false, message: "" };

export function ManualContactForm({ vendorId, writable }: { vendorId: string; writable: boolean }) {
  const [state, action] = useActionState(addManualContactAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="vendor_id" value={vendorId} />
      <fieldset disabled={!writable} className="space-y-4 disabled:opacity-60">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name">
            <input name="name" className={inputClass} required />
          </Field>
          <Field label="Title">
            <input name="title" className={inputClass} placeholder="Optional" />
          </Field>
          <Field label="Email">
            <input name="email" className={inputClass} type="email" placeholder="Optional" />
          </Field>
          <Field label="Phone">
            <input name="phone" className={inputClass} placeholder="Optional" />
          </Field>
        </div>
        <Field label="Source note">
          <textarea name="source_note" className={textareaClass} placeholder="Where did the user manually find this contact?" />
        </Field>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_primary" />
          Primary contact
        </label>
        <div className="flex items-center gap-3">
          <PendingButton pendingText="Saving" disabled={!writable}>
            Add contact
          </PendingButton>
          {state.message ? (
            <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</span>
          ) : null}
        </div>
      </fieldset>
    </form>
  );
}

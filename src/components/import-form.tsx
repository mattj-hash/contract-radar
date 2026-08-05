"use client";

import { useActionState } from "react";
import { runImportAction, type ActionState } from "@/app/actions";
import { Field, inputClass } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";

const initialState: ActionState = { ok: false, message: "" };

export function ImportForm({ writable, fiscalYears }: { writable: boolean; fiscalYears: string[] }) {
  const [state, action] = useActionState(runImportAction, initialState);

  return (
    <form action={action} className="space-y-5">
      {!writable ? (
        <p className="rounded-md border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
          Imports are disabled in read-only snapshot mode. The history below describes the bundled Checkbook data.
        </p>
      ) : null}
      <fieldset disabled={!writable} className="space-y-5 disabled:opacity-60">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Status">
            <select name="status" className={inputClass} defaultValue="registered">
              <option value="registered">registered</option>
              <option value="pending">pending</option>
            </select>
          </Field>
          <Field label="Category">
            <select name="category" className={inputClass} defaultValue="expense">
              <option value="expense">expense</option>
              <option value="revenue">revenue</option>
              <option value="all">all</option>
            </select>
          </Field>
          <Field label="Max records">
            <input name="max_records" className={inputClass} type="number" min={1} max={1000} defaultValue={1000} />
          </Field>
        </div>
        <Field label="Fiscal years" hint="The max-record limit is shared across selected years. Leave blank for the API default.">
          <div className="flex flex-wrap gap-2">
            {fiscalYears.map((year) => (
              <label
                key={year}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-white px-3 py-2 text-sm"
              >
                <input type="checkbox" name="fiscal_years" value={year} />
                {year}
              </label>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Agency code">
            <input name="agency_code" className={inputClass} placeholder="Optional" />
          </Field>
          <Field label="End date from">
            <input name="end_from" className={inputClass} type="date" />
          </Field>
          <Field label="End date to">
            <input name="end_to" className={inputClass} type="date" />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PendingButton pendingText="Importing" disabled={!writable}>
            Run import
          </PendingButton>
          {state.message ? (
            <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</p>
          ) : null}
        </div>
      </fieldset>
    </form>
  );
}

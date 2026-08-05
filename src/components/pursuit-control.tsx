"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, RotateCcw, Save } from "lucide-react";
import { inputClass, textareaClass } from "@/components/ui";

type PursuitState = {
  status: string;
  owner: string;
  nextStep: string;
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  notes: string;
  savedAt: string | null;
};

const statuses = ["review", "pursue", "partner", "watch", "pass"];
const emptyState: PursuitState = {
  status: "review",
  owner: "",
  nextStep: "",
  contactName: "",
  contactTitle: "",
  contactEmail: "",
  notes: "",
  savedAt: null,
};

export function PursuitControl({ opportunityId }: { opportunityId: string }) {
  const storageKey = `contract-radar:pursuit:${opportunityId}`;
  const [state, setState] = useState<PursuitState>(emptyState);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return;
    try {
      const parsed = { ...emptyState, ...(JSON.parse(stored) as Partial<PursuitState>) };
      const frame = window.requestAnimationFrame(() => setState(parsed));
      return () => window.cancelAnimationFrame(frame);
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }, [storageKey]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = { ...state, savedAt: new Date().toISOString() };
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    setState(next);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  }

  function clear() {
    window.localStorage.removeItem(storageKey);
    setState(emptyState);
    setSaved(false);
  }

  function update<Key extends keyof PursuitState>(key: Key, value: PursuitState[Key]) {
    setState((current) => ({ ...current, [key]: value }));
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="pursuit-status" className="text-xs font-medium uppercase tracking-wide text-muted">Pursuit decision</label>
        <select id="pursuit-status" className={`${inputClass} mt-1.5`} value={state.status} onChange={(event) => update("status", event.target.value)}>
          {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Owner
          <input className={`${inputClass} mt-1.5`} value={state.owner} onChange={(event) => update("owner", event.target.value)} placeholder="Add owner" />
        </label>
        <label className="text-sm font-medium">Next step date
          <input type="date" className={`${inputClass} mt-1.5`} value={state.nextStep} onChange={(event) => update("nextStep", event.target.value)} />
        </label>
      </div>
      <div className="border-t border-border pt-5">
        <h3 className="text-sm font-semibold">Verified contact</h3>
        <p className="mt-1 text-xs leading-5 text-muted">Enter a real person only after manual research. Contract Radar never fabricates contact details.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input aria-label="Contact name" className={inputClass} value={state.contactName} onChange={(event) => update("contactName", event.target.value)} placeholder="Name" />
          <input aria-label="Contact title" className={inputClass} value={state.contactTitle} onChange={(event) => update("contactTitle", event.target.value)} placeholder="Title" />
          <input aria-label="Contact email" type="email" className={`${inputClass} sm:col-span-2`} value={state.contactEmail} onChange={(event) => update("contactEmail", event.target.value)} placeholder="Email" />
        </div>
      </div>
      <label className="block text-sm font-medium">Internal notes
        <textarea className={`${textareaClass} mt-1.5`} value={state.notes} onChange={(event) => update("notes", event.target.value)} placeholder="Decision rationale, relationship context, questions, and next step" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground hover:bg-teal-800">
          {saved ? <Check className="h-4 w-4" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
          {saved ? "Saved" : "Save pursuit"}
        </button>
        <button type="button" onClick={clear} className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50">
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset
        </button>
        <span className="text-xs text-muted">Saved in this browser{state.savedAt ? ` on ${new Date(state.savedAt).toLocaleDateString()}` : ""}.</span>
      </div>
    </form>
  );
}

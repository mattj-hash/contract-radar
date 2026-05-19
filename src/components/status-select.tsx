"use client";

import { useState, useTransition } from "react";
import { updateOpportunityStatusAction } from "@/app/actions";
import type { OpportunityStatus } from "@/lib/database.types";

const statuses: OpportunityStatus[] = [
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
];

export function StatusSelect({ opportunityId, status }: { opportunityId: string; status: OpportunityStatus }) {
  const [current, setCurrent] = useState(status);
  const [isPending, startTransition] = useTransition();

  return (
    <select
      value={current}
      disabled={isPending}
      className="h-8 rounded-md border border-border bg-white px-2 text-xs"
      aria-label="Opportunity status"
      onChange={(event) => {
        const next = event.target.value as OpportunityStatus;
        setCurrent(next);
        startTransition(async () => {
          const result = await updateOpportunityStatusAction(opportunityId, next);
          if (!result.ok) {
            setCurrent(status);
          }
        });
      }}
    >
      {statuses.map((item) => (
        <option key={item} value={item}>
          {item.replaceAll("_", " ")}
        </option>
      ))}
    </select>
  );
}

import { CheckCircle2, CircleDot, FileSearch, Handshake, ShieldCheck, TimerReset } from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";
import { laneDescriptions, laneLabels } from "@/lib/radar/presentation";
import type { RadarLane } from "@/lib/radar/types";

const stages = [
  { title: "Source", detail: "Load current City Record notices and awards; verify PASSPort releases and MOCS forecasts.", owner: "System", icon: FileSearch },
  { title: "Qualify", detail: "Apply deterministic food, shelter, agency, timing, amount, and operating-scope rules.", owner: "System", icon: CircleDot },
  { title: "Decide", detail: "Set pursue, partner, watch, or pass and assign a human owner.", owner: "Operator", icon: CheckCircle2 },
  { title: "Research", detail: "Verify the procurement structure and add only real, manually researched contacts.", owner: "Operator", icon: Handshake },
  { title: "Prepare", detail: "Download evidence-grounded outreach or a proposal skeleton and complete the missing facts.", owner: "Operator", icon: TimerReset },
  { title: "Approve", detail: "Review claims, recipient, scope, pricing, and attachments before any external action.", owner: "Human gate", icon: ShieldCheck },
];

export default function PlaybookPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Capture playbook"
        description="A disciplined operating rhythm for turning official NYC procurement signals into qualified food-contract pursuits."
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stages.map((stage, index) => {
          const Icon = stage.icon;
          return (
            <Card key={stage.title}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-zinc-100 text-zinc-800">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge>{index + 1}</Badge>
              </div>
              <h2 className="mt-5 text-base font-semibold">{stage.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{stage.detail}</p>
              <div className="mt-4 border-t border-border pt-3 text-xs font-medium uppercase tracking-wide text-muted">Owner: {stage.owner}</div>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
        <Card>
          <h2 className="text-sm font-semibold">Lane rules</h2>
          <div className="mt-4 divide-y divide-border">
            {(["bid_now", "partner_path", "capture_ahead", "market_watch", "adjacent"] as RadarLane[]).map((lane) => (
              <div key={lane} className="grid gap-2 py-4 sm:grid-cols-[170px_minmax(0,1fr)]">
                <div className="font-semibold">{laneLabels[lane]}</div>
                <div className="text-sm leading-6 text-muted">{laneDescriptions[lane]}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="bg-zinc-950 text-white">
          <h2 className="text-sm font-semibold">Weekly operating rhythm</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div className="border-t border-white/15 pt-4 first:border-0 first:pt-0">
              <dt className="font-medium">Monday: source and triage</dt>
              <dd className="mt-1 leading-5 text-zinc-300">Review new direct bids, deadline changes, released PASSPort records, and critical actions.</dd>
            </div>
            <div className="border-t border-white/15 pt-4">
              <dt className="font-medium">Tuesday to Thursday: capture</dt>
              <dd className="mt-1 leading-5 text-zinc-300">Complete go/no-go decisions, prime research, verified contact work, and scope questions.</dd>
            </div>
            <div className="border-t border-white/15 pt-4">
              <dt className="font-medium">Friday: readiness</dt>
              <dd className="mt-1 leading-5 text-zinc-300">Update owners and next steps, inspect upcoming forecasts, and prepare approved outreach for the next cycle.</dd>
            </div>
          </dl>
        </Card>
      </section>
    </div>
  );
}

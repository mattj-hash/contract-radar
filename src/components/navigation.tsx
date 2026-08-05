import Link from "next/link";
import { Radar } from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";

const navItems = [
  ["Radar", "/dashboard"],
  ["Pursuits", "/opportunities"],
  ["Contract history", "/contracts"],
  ["Prime map", "/vendors"],
  ["Sources", "/imports"],
  ["Playbook", "/workflow"],
] as const;

export function Navigation({ email }: { email: string | null }) {
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between">
        <Link href="/dashboard" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <Radar className="h-4 w-4" aria-hidden="true" />
          </span>
          Contract Radar
        </Link>
        <nav aria-label="Primary navigation" className="flex flex-wrap gap-1">
          {navItems.map(([label, href]) => (
            <Link key={href} href={href} className="rounded-md px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-xs text-muted">
          {email ? <span>{email}</span> : <span>Official data workspace</span>}
          {email ? <SignOutButton /> : null}
        </div>
      </div>
    </header>
  );
}

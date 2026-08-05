# Contract Radar

Contract Radar is a Next.js and Supabase MVP for identifying NYC food-service subcontract opportunities before prime contracts expire. It imports Checkbook NYC contracts, normalizes prime vendors and visible subvendors, applies deterministic food/shelter scoring, and prepares human-reviewed outreach and proposal packets.

## Source Guarantee

The Checkbook NYC API at `https://www.checkbooknyc.com/api` is the application's only external imported data source. Contract Radar does not enrich records from other services, send email, scrape websites, or call an external LLM. Local templates and user-entered manual contacts are the only non-Checkbook inputs.

Individual decision-maker names and email addresses are not inferred. When no verified manual contact exists, the app shows a recommended target role and packet drafts retain `[Name]`.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS
- Supabase Postgres and Auth
- Zod validation
- Vitest
- Deterministic TypeScript services; no external AI API

## Environment

Create `.env.local` from `.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
CHECKBOOK_API_URL=https://www.checkbooknyc.com/api
CHECKBOOK_END_DATE_FROM=
CHECKBOOK_END_DATE_TO=
CHECKBOOK_REQUEST_DELAY_MS=2500
```

`SUPABASE_SERVICE_ROLE_KEY` is server-only. Server Actions verify a Supabase user before invoking service-role mutations.

## Supabase Setup

Install the Supabase CLI, then run:

```bash
supabase start
supabase db reset
```

The reset applies `supabase/migrations/202605170001_initial_schema.sql` and `supabase/seed.sql`. Row-level security is enabled on every app table; the MVP policies allow authenticated users to read and write.

For a hosted project, apply the migration and seed through your normal Supabase workflow, configure the three Supabase variables in Vercel, and create the intended users in Supabase Auth. The repository includes `npm run vercel:push-supabase-env` for an already-linked Vercel project.

To load the bundled Checkbook snapshot into an empty hosted project instead of demo seed rows, provide the project URL and server-only service key, then run:

```bash
npm run snapshot:load-supabase
```

The loader upserts dependency-ordered chunks and verifies final vendor, contract, subcontract, opportunity, outreach, and proposal counts. Do not run `supabase/seed.sql` in the same production project unless you also want the five mock demo records.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. With Supabase configured, sign in and use `/imports`. Without Supabase, the app intentionally runs as a read-only Checkbook snapshot: browsing, copy, and Markdown downloads work, while imports and all mutations are disabled.

## Checkbook Imports

The `/imports` form accepts status, category, selected fiscal years, a shared maximum row count, agency code, and end-date range. Fiscal-year choices are generated from NYC's July 1 rollover, so the active year remains available. One action fetches at most 1,000 total rows across the selected years. Every contract touched by a successful import is passed directly to deterministic scoring. Import jobs and agent runs record failures and partial progress.

The Checkbook request asks for the documented `year` and `sub_contract_registration_date` columns. If the endpoint explicitly rejects either legacy-sensitive column, the client records and uses a narrowly scoped compatibility retry rather than silently omitting them.

## Offline Snapshot

The bundled snapshot is Checkbook-derived and read-only in the application. A trusted local script can perform explicit multi-page Checkbook searches:

```bash
CHECKBOOK_PURPOSE_TERMS="food,meal,catering,nutrition,shelter" npm run snapshot:checkbook
npm run snapshot:rescore
npm run snapshot:package
```

`CHECKBOOK_MAX_RECORDS` is capped at 1,000 per API page. `CHECKBOOK_MAX_PAGES_PER_QUERY` controls the offline page cap; capped queries are marked with a warning instead of appearing complete. Optional `CHECKBOOK_END_DATE_FROM` and `CHECKBOOK_END_DATE_TO` values must use `YYYY-MM-DD`; either or both can bound every offline query, and the range is retained in snapshot provenance. `CHECKBOOK_REQUEST_DELAY_MS` defaults to 2,500 milliseconds between offline requests to respect Checkbook's traffic controls. Snapshot scripts write a local readable JSON file and a deterministic gzip artifact. The gzip artifact is committed and explicitly included in Next.js server traces; runtime loading prefers gzip and falls back to local JSON when present.

## Workflow Monitor

`/workflow` reports only real stages and data:

1. Checkbook import
2. Vendor, contract, and subcontract normalization
3. Deterministic opportunity scoring
4. Manual contact research
5. Outreach draft generation
6. Proposal skeleton generation
7. Human review, copy, and Markdown export

Statuses come from `import_jobs`, `agent_runs`, normalized records, manual contacts, and packet tables. There are no background source agents or delivery agents represented in the UI.

## Verification

```bash
npm test
npm run lint
npm run build
```

Tests cover XML request/response behavior, required response columns, chunked ingestion payloads, scoring and classification, all-page scoring iteration, Ignore cleanup decisions, fresh expiration timing, NYC fiscal-year rollover, snapshot gzip parsing, complete vendor aggregates, no-contact placeholders, the Checkbook-only runtime boundary, truthful workflow state, and read-only capabilities.

## Known Limitations

- Checkbook does not reliably provide individual decision-makers or email addresses.
- A user must manually verify and enter contacts.
- The app does not claim rebid activity; expiration is an early relationship signal only.
- Proposal packets use placeholders for scope, resident/site counts, menus, service levels, and pricing.
- Markdown export is included; DOCX export is not.
- Vercel imports are intentionally bounded and synchronous. Large historical refreshes belong in the trusted offline snapshot script.

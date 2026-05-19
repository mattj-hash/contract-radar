# Contract Radar

Production-quality MVP for finding NYC food-service subcontract opportunities before contract expiration.

Contract Radar uses only the Checkbook NYC API for imported contract, vendor, and subcontract data. It does not call Google, LinkedIn, HubSpot, PASSPort, City Record, email services, scraping targets, or LLM APIs.

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- Supabase Postgres
- Supabase Auth
- Zod validation
- Vitest
- Deterministic TypeScript agents, no external AI API

## Environment

Create `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
CHECKBOOK_API_URL=https://www.checkbooknyc.com/api
```

`SUPABASE_SERVICE_ROLE_KEY` is used only by server actions/agents after a Supabase-authenticated user is verified. Do not expose it to the browser.

## Supabase Setup

Install the Supabase CLI, then run:

```bash
supabase start
supabase db reset
```

The reset applies:

- `supabase/migrations/202605170001_initial_schema.sql`
- `supabase/seed.sql`

The schema enables RLS on all tables. MVP policies allow authenticated users to read/write all app tables.

## Vercel Supabase Env

After `.env.local` contains the three Supabase keys, push them to the linked Vercel project without printing secret values:

```bash
npm run vercel:push-supabase-env
vercel --prod --yes
```

The deployed app runs in read-only Checkbook snapshot mode until those variables are present in Vercel.

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`, create/sign in with a Supabase user, then go to `/imports`.

## Tests

```bash
npm test
npm run lint
npm run build
```

Coverage includes XML request building, XML parsing, scoring/classification rules, and no-contact hallucination behavior.

## Importing Checkbook Data

Use `/imports` to run a Checkbook contract import. Supported filters include status, category, fiscal years, max records, agency code, and end-date range.

After import, the app:

1. Upserts vendors, contracts, and visible subcontracts.
2. Deduplicates imported records by `source_hash`.
3. Runs deterministic scoring.
4. Creates or updates opportunity records.

## Limitations

- Checkbook NYC does not reliably provide individual decision-maker names or emails.
- Outreach uses `[Name]` unless the user adds a verified manual contact.
- Proposal packets never fabricate resident counts, site addresses, menus, or pricing.
- DOCX export is not included in the MVP; Markdown export is supported.
- No external data source is used besides `https://www.checkbooknyc.com/api`.

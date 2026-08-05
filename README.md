# Contract Radar

Contract Radar is an acquisition workspace for finding and qualifying New York City food-contract opportunities. It combines current official solicitations, released human-services procurements, recent awards, named prime operators, forward procurement plans, and Checkbook contract history. Every record is scored by deterministic TypeScript rules and separated into a practical pursuit lane.

## What the app answers

- What direct food, meal, grocery, catering, or concession opportunity is open now?
- What is due soon, and what should the operator do next?
- Which shelter and residential procurements may create a prime-partner path?
- Which recent awards name a potential prime or incumbent relationship target?
- What food procurement is forecast before a solicitation is released?
- Which statements are published evidence, and which are assumptions that still need validation?

The primary lanes are `Bid now`, `Prime partner path`, `Capture ahead`, `Market watch`, and `Adjacent scope`.

## Official source boundary

Imported procurement facts come only from official New York City sources:

1. [NYC City Record Open Data](https://data.cityofnewyork.us/d/dg92-zbpx) for notices and awards.
2. [NYC Current Solicitations](https://data.cityofnewyork.us/d/3khw-qi8f) for open response deadlines.
3. [PASSPort Public Procurement Navigator](https://passport.cityofnewyork.us/page.aspx/en/rfp/request_browse_public) for verified released RFx records.
4. [MOCS Local Law 63 procurement plans](https://www.nyc.gov/site/mocs/resources/standard-prof-services-ll63.page) for official future and renewal forecasts.
5. [Checkbook NYC API](https://www.checkbooknyc.com/api) for historical contracts, prime vendors, visible subvendors, and expiration research.

The application does not call Google, LinkedIn, Apollo, HubSpot, email services, scraping services, or external AI APIs. It does not send email. Individual contacts appear only when published in an official notice or entered manually by a user. Drafts use `[Name]` when no verified person is known.

## Stack

- Next.js 16 App Router and TypeScript
- Tailwind CSS
- Supabase Postgres and Auth
- Zod validation
- Vitest
- Deterministic scoring and packet generation; no LLM required

## Environment

Copy `.env.example` to `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CHECKBOOK_API_URL=https://www.checkbooknyc.com/api
NYC_OPEN_DATA_APP_TOKEN=
```

The NYC Open Data token is optional. `SUPABASE_SERVICE_ROLE_KEY` is server-only and must never be exposed to client code.

Without Supabase, the radar remains usable from live official feeds with a compressed verified fallback. Pursuit decisions and manually entered contact notes are stored in the current browser. With Supabase configured, apply the procurement-radar migration before replacing browser-local state with shared persistence.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000/dashboard`.

## Refresh official procurement data

The deployed application requests current City Record data and caches it for 30 minutes per running instance. If the live request fails, it loads `data/procurement-radar.json.gz`.

Refresh the verified fallback before a release:

```bash
npm run radar:refresh
```

The script fetches the official City Record views, runs deterministic qualification, combines the verified PASSPort and MOCS records, and writes both a readable local JSON file and the committed compressed artifact. Set `RADAR_AS_OF=YYYY-MM-DD` only for reproducible historical testing.

## Checkbook history

The original Checkbook ingestion and normalization pipeline remains available for incumbent and expiration research:

```bash
CHECKBOOK_PURPOSE_TERMS="food,meal,catering,nutrition,shelter" npm run snapshot:checkbook
npm run snapshot:rescore
npm run snapshot:package
```

Checkbook pages are capped at 1,000 records and are deliberately delayed between requests. The scripts preserve raw rows, normalize vendors conservatively, deduplicate by source hash, and record provenance.

## Supabase setup

For local Supabase:

```bash
supabase start
supabase db reset
```

The migrations create the original contract/vendor tables plus:

- `procurement_notices` for normalized official solicitations, awards, PASSPort releases, and MOCS forecasts
- `pursuits` for human decisions, owners, next steps, and notes
- `pursuit_contacts` for manually verified people

Row-level security is enabled. Authenticated users can read and write all MVP tables; anonymous users have no table grants.

To load the existing Checkbook snapshot into an empty hosted Supabase project:

```bash
npm run snapshot:load-supabase
```

Do not run the demo seed in the same production project unless the five mock records are wanted.

## Deterministic qualification

The rules use word-boundary phrase matching to avoid false positives such as `meal` inside `email` or `produce` inside `produced`. Direct operating food scopes score above contextual shelter signals. Cafeteria construction and kitchen equipment stay in the adjacent lane. A shelter or housing award can become a prime-partner target, but the app explicitly states that food subcontracting has not been proven.

Every opportunity stores:

- matched food, context, and adjacent keywords
- published facts such as deadline, amount, awardee, and official contact
- explicit inferences that require validation
- recommended action and recommended target role
- confidence, priority, and a 0-100 rules-based score

## Outreach and proposals

Opportunity pages export two Markdown packets:

- An outreach draft with a short email, longer email, call script, evidence summary, and approval checklist
- A proposal readiness skeleton with scope, menu, quality, reporting, safety, insurance, pricing, and attachment placeholders

Neither packet invents resident counts, site addresses, volumes, menus, pricing, or contacts. External use always requires human review.

## Verification

```bash
npm test
npm run lint
npm run build
```

Tests cover the Checkbook XML client, City Record query and normalization behavior, scoring and lane classification, false-positive boundaries, no-contact behavior, source restrictions, snapshot artifacts, ingestion, vendor aggregates, and packet generation.

## Known limitations

- PASSPort Public does not expose a stable equivalent of the City Record API; verified released records are packaged with the release and must be refreshed periodically.
- MOCS procurement plans are forecasts. Scope and timing can change before release.
- City Record contact details may identify the notice contact, not the ultimate food-service decision maker.
- Partner-path records are acquisition hypotheses, not proof that food is subcontracted.
- Browser-local pursuit state is not shared between users until the Supabase persistence layer is connected.
- Markdown export is included; DOCX export is not.

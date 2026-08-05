create table public.procurement_notices (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('nyc_city_record', 'passport_public', 'mocs_procurement_plan')),
  source_record_id text not null,
  source_url text not null,
  notice_kind text not null check (notice_kind in ('solicitation', 'award', 'passport_release', 'forecast')),
  record_status text not null check (record_status in ('open', 'released_no_deadline', 'forecast', 'awarded', 'responses_received')),
  title text not null,
  agency text not null,
  summary text not null default '',
  category text null,
  program text null,
  procurement_method text null,
  pin text null,
  published_at timestamptz null,
  due_at timestamptz null,
  anticipated_start_at date null,
  anticipated_end_at date null,
  amount numeric null,
  incumbent_vendor text null,
  official_contact jsonb null,
  document_urls jsonb not null default '[]'::jsonb,
  lane text not null check (lane in ('bid_now', 'partner_path', 'capture_ahead', 'market_watch', 'adjacent')),
  priority text not null check (priority in ('critical', 'high', 'medium', 'low')),
  confidence text not null check (confidence in ('high', 'medium', 'low')),
  fit_score int not null check (fit_score between 0 and 100),
  evidence jsonb not null default '{}'::jsonb,
  recommended_action text not null,
  recommended_target_role text not null,
  raw_record jsonb not null default '{}'::jsonb,
  source_hash text not null unique,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_record_id)
);

create table public.pursuits (
  id uuid primary key default gen_random_uuid(),
  procurement_notice_id uuid not null unique references public.procurement_notices(id) on delete cascade,
  status text not null default 'review' check (status in ('review', 'pursue', 'partner', 'watch', 'pass', 'submitted', 'won', 'lost')),
  owner text null,
  next_step text null,
  next_step_date date null,
  go_no_go_rationale text null,
  internal_notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pursuit_contacts (
  id uuid primary key default gen_random_uuid(),
  pursuit_id uuid not null references public.pursuits(id) on delete cascade,
  name text not null,
  title text null,
  email text null,
  phone text null,
  source_note text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger procurement_notices_set_updated_at before update on public.procurement_notices
for each row execute function public.set_updated_at();
create trigger pursuits_set_updated_at before update on public.pursuits
for each row execute function public.set_updated_at();
create trigger pursuit_contacts_set_updated_at before update on public.pursuit_contacts
for each row execute function public.set_updated_at();

create index procurement_notices_lane_priority_idx on public.procurement_notices(lane, priority, fit_score desc);
create index procurement_notices_due_at_idx on public.procurement_notices(due_at) where due_at is not null;
create index procurement_notices_agency_idx on public.procurement_notices(agency);
create index procurement_notices_incumbent_idx on public.procurement_notices(incumbent_vendor) where incumbent_vendor is not null;
create index pursuits_status_next_step_idx on public.pursuits(status, next_step_date);
create index pursuit_contacts_pursuit_id_idx on public.pursuit_contacts(pursuit_id);

alter table public.procurement_notices enable row level security;
alter table public.pursuits enable row level security;
alter table public.pursuit_contacts enable row level security;

create policy "Authenticated users can read procurement_notices" on public.procurement_notices
for select to authenticated using (true);
create policy "Authenticated users can write procurement_notices" on public.procurement_notices
for all to authenticated using (true) with check (true);
create policy "Authenticated users can read pursuits" on public.pursuits
for select to authenticated using (true);
create policy "Authenticated users can write pursuits" on public.pursuits
for all to authenticated using (true) with check (true);
create policy "Authenticated users can read pursuit_contacts" on public.pursuit_contacts
for select to authenticated using (true);
create policy "Authenticated users can write pursuit_contacts" on public.pursuit_contacts
for all to authenticated using (true) with check (true);

revoke all on table public.procurement_notices, public.pursuits, public.pursuit_contacts from anon;
grant select, insert, update, delete on table public.procurement_notices, public.pursuits, public.pursuit_contacts to authenticated;

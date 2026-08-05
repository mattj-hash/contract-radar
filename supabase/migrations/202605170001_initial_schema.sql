create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  source text default 'checkbook_nyc_api',
  status text not null check (status in ('queued','running','succeeded','failed')),
  request_xml text,
  response_record_count int,
  records_from int,
  max_records int,
  fiscal_year text null,
  status_filter text null,
  category_filter text null,
  started_at timestamptz,
  finished_at timestamptz,
  error_message text null,
  created_at timestamptz default now()
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  normalized_name text unique not null,
  display_name text not null,
  mwbe_category text null,
  woman_owned_business text null,
  emerging_business text null,
  first_seen_at timestamptz default now(),
  last_seen_at timestamptz default now(),
  notes text null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  source_contract_id text not null,
  source_contract_version text null,
  parent_contract_id text null,
  document_code text null,
  prime_vendor_id uuid references public.vendors(id),
  prime_vendor_name text not null,
  contracting_agency text null,
  purpose text null,
  expense_category text null,
  award_method text null,
  contract_type text null,
  industry text null,
  contract_class text null,
  current_amount numeric null,
  original_amount numeric null,
  spent_to_date numeric null,
  start_date date null,
  end_date date null,
  registration_date date null,
  received_date date null,
  fiscal_year text null,
  status text not null,
  category text not null,
  includes_subvendors boolean default false,
  raw_record jsonb not null,
  source_hash text unique not null,
  first_seen_at timestamptz default now(),
  last_seen_at timestamptz default now(),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.subcontracts (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid references public.contracts(id) on delete cascade,
  prime_vendor_id uuid references public.vendors(id),
  sub_vendor_id uuid references public.vendors(id),
  sub_vendor_name text not null,
  sub_contract_reference_id text null,
  sub_contract_status text null,
  sub_contract_purpose text null,
  sub_contract_industry text null,
  sub_contract_current_amount numeric null,
  sub_contract_original_amount numeric null,
  sub_vendor_paid_to_date numeric null,
  sub_contract_start_date date null,
  sub_contract_end_date date null,
  sub_contract_registration_date date null,
  raw_record jsonb not null,
  source_hash text unique not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid references public.contracts(id) on delete cascade,
  prime_vendor_id uuid references public.vendors(id),
  opportunity_type text not null,
  status text not null default 'new' check (
    status in (
      'new',
      'needs_review',
      'contact_research',
      'outreach_ready',
      'outreach_sent',
      'meeting_requested',
      'meeting_booked',
      'proposal_requested',
      'proposal_drafted',
      'submitted',
      'won',
      'lost',
      'dormant'
    )
  ),
  fit_score int not null default 0,
  food_probability int not null default 0,
  expiration_stage text not null,
  days_until_end int null,
  evidence jsonb not null default '{}'::jsonb,
  recommended_action text null,
  recommended_target_role text null,
  priority text not null default 'medium',
  owner text null,
  next_step_date date null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.manual_contacts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete cascade,
  name text not null,
  title text null,
  email text null,
  phone text null,
  source_note text null,
  is_primary boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.outreach_packets (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  contact_id uuid references public.manual_contacts(id) null,
  subject text not null,
  short_email text not null,
  long_email text not null,
  call_script text not null,
  capability_note text not null,
  evidence_summary text not null,
  status text not null default 'draft',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.proposal_packets (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  title text not null,
  executive_summary text not null,
  compliance_outline text not null,
  technical_approach text not null,
  pricing_assumptions text not null,
  attachment_checklist text not null,
  status text not null default 'draft',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  status text not null,
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  error_message text null,
  started_at timestamptz default now(),
  finished_at timestamptz null
);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now()
);

create trigger vendors_set_updated_at before update on public.vendors
for each row execute function public.set_updated_at();
create trigger contracts_set_updated_at before update on public.contracts
for each row execute function public.set_updated_at();
create trigger subcontracts_set_updated_at before update on public.subcontracts
for each row execute function public.set_updated_at();
create trigger opportunities_set_updated_at before update on public.opportunities
for each row execute function public.set_updated_at();
create trigger manual_contacts_set_updated_at before update on public.manual_contacts
for each row execute function public.set_updated_at();
create trigger outreach_packets_set_updated_at before update on public.outreach_packets
for each row execute function public.set_updated_at();
create trigger proposal_packets_set_updated_at before update on public.proposal_packets
for each row execute function public.set_updated_at();
create trigger settings_set_updated_at before update on public.settings
for each row execute function public.set_updated_at();

create index contracts_prime_vendor_id_idx on public.contracts(prime_vendor_id);
create index contracts_end_date_idx on public.contracts(end_date);
create index contracts_agency_idx on public.contracts(contracting_agency);
create index contracts_current_amount_idx on public.contracts(current_amount);
create index subcontracts_contract_id_idx on public.subcontracts(contract_id);
create index subcontracts_sub_vendor_id_idx on public.subcontracts(sub_vendor_id);
create index opportunities_contract_id_idx on public.opportunities(contract_id);
create index opportunities_prime_vendor_id_idx on public.opportunities(prime_vendor_id);
create index opportunities_score_idx on public.opportunities(fit_score desc);
create index opportunities_days_until_end_idx on public.opportunities(days_until_end);
create index manual_contacts_vendor_id_idx on public.manual_contacts(vendor_id);
create index outreach_packets_opportunity_id_idx on public.outreach_packets(opportunity_id);
create index proposal_packets_opportunity_id_idx on public.proposal_packets(opportunity_id);

alter table public.import_jobs enable row level security;
alter table public.vendors enable row level security;
alter table public.contracts enable row level security;
alter table public.subcontracts enable row level security;
alter table public.opportunities enable row level security;
alter table public.manual_contacts enable row level security;
alter table public.outreach_packets enable row level security;
alter table public.proposal_packets enable row level security;
alter table public.agent_runs enable row level security;
alter table public.settings enable row level security;

create policy "Authenticated users can read import_jobs" on public.import_jobs for select to authenticated using (true);
create policy "Authenticated users can write import_jobs" on public.import_jobs for all to authenticated using (true) with check (true);
create policy "Authenticated users can read vendors" on public.vendors for select to authenticated using (true);
create policy "Authenticated users can write vendors" on public.vendors for all to authenticated using (true) with check (true);
create policy "Authenticated users can read contracts" on public.contracts for select to authenticated using (true);
create policy "Authenticated users can write contracts" on public.contracts for all to authenticated using (true) with check (true);
create policy "Authenticated users can read subcontracts" on public.subcontracts for select to authenticated using (true);
create policy "Authenticated users can write subcontracts" on public.subcontracts for all to authenticated using (true) with check (true);
create policy "Authenticated users can read opportunities" on public.opportunities for select to authenticated using (true);
create policy "Authenticated users can write opportunities" on public.opportunities for all to authenticated using (true) with check (true);
create policy "Authenticated users can read manual_contacts" on public.manual_contacts for select to authenticated using (true);
create policy "Authenticated users can write manual_contacts" on public.manual_contacts for all to authenticated using (true) with check (true);
create policy "Authenticated users can read outreach_packets" on public.outreach_packets for select to authenticated using (true);
create policy "Authenticated users can write outreach_packets" on public.outreach_packets for all to authenticated using (true) with check (true);
create policy "Authenticated users can read proposal_packets" on public.proposal_packets for select to authenticated using (true);
create policy "Authenticated users can write proposal_packets" on public.proposal_packets for all to authenticated using (true) with check (true);
create policy "Authenticated users can read agent_runs" on public.agent_runs for select to authenticated using (true);
create policy "Authenticated users can write agent_runs" on public.agent_runs for all to authenticated using (true) with check (true);
create policy "Authenticated users can read settings" on public.settings for select to authenticated using (true);
create policy "Authenticated users can write settings" on public.settings for all to authenticated using (true) with check (true);

revoke all on table
  public.import_jobs,
  public.vendors,
  public.contracts,
  public.subcontracts,
  public.opportunities,
  public.manual_contacts,
  public.outreach_packets,
  public.proposal_packets,
  public.agent_runs,
  public.settings
from anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.import_jobs,
  public.vendors,
  public.contracts,
  public.subcontracts,
  public.opportunities,
  public.manual_contacts,
  public.outreach_packets,
  public.proposal_packets,
  public.agent_runs,
  public.settings
to authenticated;

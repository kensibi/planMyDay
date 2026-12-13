-- Account library only. Guest trips stay on the user's device in the prototype.
create table public.saved_trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  city text not null,
  starts_on date not null,
  days smallint not null check (days in (1,2)),
  stop_ids text[] not null check (cardinality(stop_ids) between 1 and 24),
  created_at timestamptz not null default now()
);
create index saved_trips_owner on public.saved_trips (owner_id);
alter table public.saved_trips enable row level security;
revoke all on public.saved_trips from public, anon, authenticated;
grant select, insert, update, delete on public.saved_trips to authenticated;
create policy own_trips on public.saved_trips for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- Internal only. No client access or video processing until the worker is connected.
create schema if not exists planner_private;
revoke all on schema planner_private from public, anon, authenticated;
create table planner_private.licences (
  asset_id uuid not null,
  territory text not null check (territory ~ '^[A-Z]{2}$'),
  signed_record text not null check (length(trim(signed_record)) > 0),
  rights_holder text not null check (length(trim(rights_holder)) > 0),
  allow_ai boolean not null default false,
  allow_transfer boolean not null default false,
  allow_display boolean not null default false,
  starts_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > starts_at),
  revoked_at timestamptz,
  primary key (asset_id,territory)
);
create view planner_private.eligible_files as
  select asset_id, territory from planner_private.licences
  where allow_ai and allow_transfer and allow_display
    and starts_at <= now() and expires_at > now() and revoked_at is null;

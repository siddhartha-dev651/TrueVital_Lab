-- TruVitals Multi-Tenant Pathology Lab SaaS Schema
-- Run as postgres in the Supabase SQL editor. Safe to re-run on fresh installations.
-- Both Supabase Storage buckets (`prescriptions`, `reports`) remain strictly PRIVATE.
-- ZERO medical report analysis, diagnosis, or clinical interpretation: direct PDF delivery only.
--
-- Storage path convention (enforced by storage.objects RLS below):
--   prescriptions/<lab_id>/<filename>.jpg
--   reports/<lab_id>/<booking_id>/<filename>.pdf
--
-- Note for existing single-tenant installations:
--   Back up existing rows before migrating. This schema uses `lab_id` as the tenant boundary
--   and composite primary keys `(lab_id, id)` on `tests_catalog`, `doctors_ledger`, and `inventory_kits`
--   so every lab can independently manage identical test/kit/doctor IDs and names.

begin;

-- ============================================================================
-- 1. Core Multi-Tenant Tables
-- ============================================================================

create table if not exists public.labs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  lab_name text not null check (char_length(trim(lab_name)) >= 2),
  tagline text not null default 'Accurate Reports. Zero Wait.',
  owner_user_id uuid not null references auth.users(id),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  whatsapp_number text not null check (whatsapp_number ~ '^[6-9][0-9]{9}$'),
  address text not null default '',
  city text not null default '',
  upi_id text not null default '',
  logo_url text,
  home_fee_free_above int not null default 500 check (home_fee_free_above >= 0),
  home_fee_amount int not null default 100 check (home_fee_amount >= 0),
  zones jsonb not null default '{}'::jsonb,
  catalog_changed_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists labs_owner_idx on public.labs(owner_user_id);
create index if not exists labs_active_slug_idx on public.labs(lower(slug)) where is_active;

create table if not exists public.lab_members (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.labs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'reception', 'collector')),
  display_name text not null check (char_length(trim(display_name)) >= 1),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (lab_id, user_id)
);

create index if not exists lab_members_user_idx on public.lab_members(user_id) where is_active;
create index if not exists lab_members_lab_idx on public.lab_members(lab_id, role) where is_active;

create table if not exists public.lab_invites (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.labs(id) on delete cascade,
  invite_code text unique not null check (char_length(trim(invite_code)) >= 6),
  role text not null check (role in ('reception', 'collector')),
  display_name text not null check (char_length(trim(display_name)) >= 1),
  used_by uuid references auth.users(id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists lab_invites_lab_idx on public.lab_invites(lab_id, created_at desc);

-- ============================================================================
-- 2. Tenant-Scoped Operational Tables
-- ============================================================================

create table if not exists public.tests_catalog (
  lab_id uuid not null references public.labs(id) on delete cascade,
  id text not null,
  name text not null,
  price int not null check (price > 0),
  category text not null,
  sample text not null,
  tat text not null,
  prep text not null,
  keywords text not null default '',
  mrp int check (mrp >= price),
  included text[] not null default '{}',
  parameters int,
  position int not null,
  active boolean not null default true,
  popular boolean not null default false,
  primary key (lab_id, id)
);

create index if not exists tests_catalog_lab_active_idx on public.tests_catalog(lab_id, position) where active;

create table if not exists public.doctors_ledger (
  lab_id uuid not null references public.labs(id) on delete cascade,
  id text not null,
  name text not null,
  primary key (lab_id, id),
  unique (lab_id, name)
);

create table if not exists public.inventory_kits (
  lab_id uuid not null references public.labs(id) on delete cascade,
  id text not null,
  name text not null,
  current_stock int not null check (current_stock >= 0),
  min_threshold int not null check (min_threshold >= 0),
  batches jsonb not null default '[]'::jsonb,
  revision int not null default 0,
  primary key (lab_id, id),
  unique (lab_id, name)
);

create table if not exists public.bookings (
  id text primary key,
  lab_id uuid not null references public.labs(id) on delete cascade,
  booking_code text not null,
  name text not null,
  age int check (age between 0 and 120),
  gender text,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address text,
  location text,
  pin text,
  mode text not null check (mode in ('Lab', 'Home')),
  members int not null check (members between 1 and 5),
  family jsonb not null default '[]'::jsonb,
  date date,
  slot text,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total int not null check (total >= 0),
  payment text not null check (payment in ('Cash', 'UPI')),
  paid boolean not null default false,
  paid_at timestamptz,
  status text not null default 'confirmed' check (
    status in ('confirmed', 'collector_assigned', 'sample_collected', 'lab_testing', 'report_ready')
  ),
  collector text,
  doctor_id text,
  prescription_path text,
  report_pdf_path text,
  reports jsonb not null default '{}'::jsonb,
  received jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (lab_id, booking_code),
  foreign key (lab_id, doctor_id) references public.doctors_ledger(lab_id, id),
  check (status <> 'report_ready' or report_pdf_path is not null)
);

create index if not exists bookings_lab_date_idx on public.bookings(lab_id, created_at desc);
create index if not exists bookings_lab_phone_idx on public.bookings(lab_id, phone, created_at desc);
create index if not exists bookings_lab_slot_idx on public.bookings(lab_id, pin, date, slot) where mode = 'Home';
create index if not exists bookings_lab_doctor_idx on public.bookings(lab_id, doctor_id);
create index if not exists bookings_assignment_idx on public.bookings(lab_id, lower(collector))
  where status = 'collector_assigned';

create table if not exists public.audit_events (
  id bigint generated always as identity primary key,
  lab_id uuid not null references public.labs(id) on delete cascade,
  actor text not null,
  entity text not null,
  target text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

create index if not exists audit_events_lab_idx on public.audit_events(lab_id, created_at desc);

-- ============================================================================
-- 3. SECURITY DEFINER Helpers (search_path = public, avoids RLS recursion)
-- ============================================================================

create or replace function public.is_active_lab(target_lab_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.labs l
    where l.id = target_lab_id
      and l.is_active = true
  );
$$;

create or replace function public.is_lab_member(target_lab_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lab_members lm
    where lm.lab_id = target_lab_id
      and lm.user_id = auth.uid()
      and lm.is_active = true
  ) or exists (
    select 1
    from public.labs l
    where l.id = target_lab_id
      and l.owner_user_id = auth.uid()
  );
$$;

create or replace function public.is_lab_owner(target_lab_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lab_members lm
    where lm.lab_id = target_lab_id
      and lm.user_id = auth.uid()
      and lm.role = 'owner'
      and lm.is_active = true
  ) or exists (
    select 1
    from public.labs l
    where l.id = target_lab_id
      and l.owner_user_id = auth.uid()
  );
$$;

create or replace function public.lab_member_role(target_lab_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select lm.role
      from public.lab_members lm
      where lm.lab_id = target_lab_id
        and lm.user_id = auth.uid()
        and lm.is_active = true
      limit 1
    ),
    case
      when exists (
        select 1 from public.labs l
        where l.id = target_lab_id and l.owner_user_id = auth.uid()
      ) then 'owner'
      else null
    end
  );
$$;

create or replace function public.storage_lab_id(object_name text)
returns uuid
language sql
immutable
security definer
set search_path = public
as $$
  select case
    when split_part(object_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
    else null
  end;
$$;

revoke all on function public.is_active_lab(uuid) from public;
grant execute on function public.is_active_lab(uuid) to anon, authenticated, service_role;
revoke all on function public.is_lab_member(uuid), public.is_lab_owner(uuid), public.lab_member_role(uuid), public.storage_lab_id(text) from public, anon;
grant execute on function public.is_lab_member(uuid), public.is_lab_owner(uuid), public.lab_member_role(uuid), public.storage_lab_id(text) to authenticated, service_role;

-- Safe public view hiding owner_user_id and inactive labs.
create or replace view public.public_labs as
  select
    id,
    slug,
    lab_name,
    tagline,
    phone,
    whatsapp_number,
    address,
    city,
    upi_id,
    logo_url,
    home_fee_free_above,
    home_fee_amount,
    zones,
    catalog_changed_at,
    is_active,
    created_at
  from public.labs
  where is_active = true;

revoke all on public.public_labs from public, anon, authenticated;
grant select on public.public_labs to anon, authenticated, service_role;

-- ============================================================================
-- 4. Row Level Security & Privileges
-- ============================================================================

do $$
declare tbl text;
begin
  foreach tbl in array array[
    'labs', 'lab_members', 'lab_invites', 'tests_catalog',
    'doctors_ledger', 'inventory_kits', 'bookings', 'audit_events'
  ]
  loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and tbl in ('labs', 'tests_catalog', 'doctors_ledger', 'inventory_kits', 'bookings', 'audit_events')
       and not exists (
         select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
       )
    then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- Table grants (RLS further constrains every row)
grant select, update on public.labs to authenticated;
grant all on public.labs to service_role;

grant select, insert, update, delete on public.lab_members to authenticated;
grant all on public.lab_members to service_role;

grant select, insert, update, delete on public.lab_invites to authenticated;
grant all on public.lab_invites to service_role;

grant select on public.tests_catalog to anon;
grant select, insert, update, delete on public.tests_catalog to authenticated;
grant all on public.tests_catalog to service_role;

grant select, insert, update, delete on public.doctors_ledger to authenticated;
grant all on public.doctors_ledger to service_role;

grant select, insert, update, delete on public.inventory_kits to authenticated;
grant all on public.inventory_kits to service_role;

-- NEVER grant anonymous SELECT on bookings.
grant insert on public.bookings to anon;
grant select, insert, update, delete on public.bookings to authenticated;
grant all on public.bookings to service_role;

grant select on public.audit_events to authenticated;
grant all on public.audit_events to service_role;

-- Policies: labs (active public profile is served via public_labs view / get_public_lab_by_slug RPC)
drop policy if exists labs_member_select on public.labs;
create policy labs_member_select on public.labs
  for select to authenticated
  using (owner_user_id = auth.uid() or public.is_lab_member(id));

drop policy if exists labs_owner_update on public.labs;
create policy labs_owner_update on public.labs
  for update to authenticated
  using (public.is_lab_owner(id))
  with check (public.is_lab_owner(id));

-- Policies: lab_members
drop policy if exists lab_members_select on public.lab_members;
create policy lab_members_select on public.lab_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_lab_member(lab_id));

drop policy if exists lab_members_owner_insert on public.lab_members;
create policy lab_members_owner_insert on public.lab_members
  for insert to authenticated
  with check (public.is_lab_owner(lab_id));

drop policy if exists lab_members_owner_update on public.lab_members;
create policy lab_members_owner_update on public.lab_members
  for update to authenticated
  using (public.is_lab_owner(lab_id))
  with check (public.is_lab_owner(lab_id));

drop policy if exists lab_members_owner_delete on public.lab_members;
create policy lab_members_owner_delete on public.lab_members
  for delete to authenticated
  using (public.is_lab_owner(lab_id) and role <> 'owner');

-- Policies: lab_invites (member/owner tenant isolated; writes restricted to owner)
drop policy if exists lab_invites_owner_select on public.lab_invites;
create policy lab_invites_owner_select on public.lab_invites
  for select to authenticated
  using (public.is_lab_owner(lab_id));

drop policy if exists lab_invites_owner_insert on public.lab_invites;
create policy lab_invites_owner_insert on public.lab_invites
  for insert to authenticated
  with check (public.is_lab_owner(lab_id));

drop policy if exists lab_invites_owner_update on public.lab_invites;
create policy lab_invites_owner_update on public.lab_invites
  for update to authenticated
  using (public.is_lab_owner(lab_id))
  with check (public.is_lab_owner(lab_id));

drop policy if exists lab_invites_owner_delete on public.lab_invites;
create policy lab_invites_owner_delete on public.lab_invites
  for delete to authenticated
  using (public.is_lab_owner(lab_id));

-- Policies: tests_catalog
drop policy if exists tests_anon_select on public.tests_catalog;
create policy tests_anon_select on public.tests_catalog
  for select to anon
  using (active = true and public.is_active_lab(lab_id));

drop policy if exists tests_auth_select on public.tests_catalog;
create policy tests_auth_select on public.tests_catalog
  for select to authenticated
  using ((active = true and public.is_active_lab(lab_id)) or public.is_lab_member(lab_id));

drop policy if exists tests_member_insert on public.tests_catalog;
create policy tests_member_insert on public.tests_catalog
  for insert to authenticated
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists tests_member_update on public.tests_catalog;
create policy tests_member_update on public.tests_catalog
  for update to authenticated
  using (public.lab_member_role(lab_id) in ('owner', 'reception'))
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists tests_member_delete on public.tests_catalog;
create policy tests_member_delete on public.tests_catalog
  for delete to authenticated
  using (public.lab_member_role(lab_id) in ('owner', 'reception'));

-- Policies: doctors_ledger (members of matching lab only)
drop policy if exists doctors_member_select on public.doctors_ledger;
create policy doctors_member_select on public.doctors_ledger
  for select to authenticated
  using (public.is_lab_member(lab_id));

drop policy if exists doctors_member_insert on public.doctors_ledger;
create policy doctors_member_insert on public.doctors_ledger
  for insert to authenticated
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists doctors_member_update on public.doctors_ledger;
create policy doctors_member_update on public.doctors_ledger
  for update to authenticated
  using (public.lab_member_role(lab_id) in ('owner', 'reception'))
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists doctors_member_delete on public.doctors_ledger;
create policy doctors_member_delete on public.doctors_ledger
  for delete to authenticated
  using (public.is_lab_owner(lab_id));

-- Policies: inventory_kits (members of matching lab only)
drop policy if exists inventory_member_select on public.inventory_kits;
create policy inventory_member_select on public.inventory_kits
  for select to authenticated
  using (public.is_lab_member(lab_id));

drop policy if exists inventory_member_insert on public.inventory_kits;
create policy inventory_member_insert on public.inventory_kits
  for insert to authenticated
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists inventory_member_update on public.inventory_kits;
create policy inventory_member_update on public.inventory_kits
  for update to authenticated
  using (public.lab_member_role(lab_id) in ('owner', 'reception'))
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists inventory_member_delete on public.inventory_kits;
create policy inventory_member_delete on public.inventory_kits
  for delete to authenticated
  using (public.is_lab_owner(lab_id));

-- Policies: bookings (NEVER allow anon SELECT)
drop policy if exists bookings_anon_insert on public.bookings;
create policy bookings_anon_insert on public.bookings
  for insert to anon
  with check (
    public.is_active_lab(lab_id)
    and status = 'confirmed'
    and paid = false
  );

drop policy if exists bookings_auth_insert on public.bookings;
create policy bookings_auth_insert on public.bookings
  for insert to authenticated
  with check (
    public.is_lab_member(lab_id)
    or (public.is_active_lab(lab_id) and status = 'confirmed' and paid = false)
  );

drop policy if exists bookings_member_select on public.bookings;
create policy bookings_member_select on public.bookings
  for select to authenticated
  using (
    public.lab_member_role(lab_id) in ('owner', 'reception')
    or (
      public.lab_member_role(lab_id) = 'collector'
      and mode = 'Home'
      and status = 'collector_assigned'
      and lower(collector) = lower(coalesce(auth.jwt()->>'email', ''))
    )
  );

drop policy if exists bookings_member_update on public.bookings;
create policy bookings_member_update on public.bookings
  for update to authenticated
  using (public.lab_member_role(lab_id) in ('owner', 'reception'))
  with check (public.lab_member_role(lab_id) in ('owner', 'reception'));

drop policy if exists bookings_owner_delete on public.bookings;
create policy bookings_owner_delete on public.bookings
  for delete to authenticated
  using (public.is_lab_owner(lab_id));

-- Policies: audit_events
drop policy if exists audit_owner_select on public.audit_events;
create policy audit_owner_select on public.audit_events
  for select to authenticated
  using (public.is_lab_owner(lab_id));

-- ============================================================================
-- 5. Triggers (booking code default, catalog visibility signal, slot capacity, audit)
-- ============================================================================

create or replace function public.default_booking_code()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.booking_code is null or trim(new.booking_code) = '' then
    new.booking_code := new.id;
  else
    new.booking_code := upper(trim(new.booking_code));
  end if;
  return new;
end;
$$;

drop trigger if exists set_booking_code on public.bookings;
create trigger set_booking_code
  before insert on public.bookings
  for each row execute function public.default_booking_code();

create or replace function public.signal_visibility()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.labs set catalog_changed_at = clock_timestamp() where id = new.lab_id;
  return new;
end;
$$;

drop trigger if exists catalog_visibility on public.tests_catalog;
create trigger catalog_visibility
  after update of active on public.tests_catalog
  for each row when (old.active is distinct from new.active)
  execute function public.signal_visibility();

create or replace function public.slot_counts(target_lab_id uuid, area text, day_of date)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_agg(
    greatest(
      0,
      (l.zones->area->>(n - 1))::int - (
        select count(*)
        from public.bookings b
        where b.lab_id = target_lab_id
          and b.mode = 'Home'
          and b.pin = area
          and b.date = day_of
          and b.slot = (array['6:30–8 AM', '8–10 AM', '10 AM–12 PM', '4–6 PM'])[n]
      )
    )
    order by n
  )
  from public.labs l
  cross join generate_series(1, 4) n
  where l.id = target_lab_id
    and l.is_active = true
    and l.zones ? area;
$$;

revoke all on function public.slot_counts(uuid, text, date) from public, anon, authenticated;
grant execute on function public.slot_counts(uuid, text, date) to service_role;

create or replace function public.guard_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  i int;
  v_zones jsonb;
begin
  if tg_op = 'UPDATE' and (new.lab_id, new.mode, new.date, new.slot, new.pin)
     is not distinct from (old.lab_id, old.mode, old.date, old.slot, old.pin) then
    return new;
  end if;
  if new.date is null and new.prescription_path is not null and new.items = '[]'::jsonb then
    return new;
  end if;
  if tg_op = 'INSERT' and new.id in ('TV-DEMO-101', 'TV-DEMO-102', 'TV-DEMO-103', 'CC-DEMO-201', 'CC-DEMO-202') then
    return new;
  end if;
  i := array_position(array['6:30–8 AM', '8–10 AM', '10 AM–12 PM', '4–6 PM'], new.slot);
  if i is null or new.date is null or
     new.date + (array[time '06:30', time '08:00', time '10:00', time '16:00'])[i] <= (now() at time zone 'Asia/Kolkata') then
    raise exception 'Choose a future slot';
  end if;
  if new.mode = 'Home' then
    select l.zones into v_zones from public.labs l where l.id = new.lab_id;
    if v_zones is not null and jsonb_typeof(v_zones) = 'object' and v_zones <> '{}'::jsonb then
      perform pg_advisory_xact_lock(hashtextextended(new.lab_id::text || new.pin || new.date::text || new.slot, 0));
      if coalesce((public.slot_counts(new.lab_id, new.pin, new.date)->>(i - 1))::int, 0) < 1 then
        raise exception 'Slot full or PIN unavailable';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_slot on public.bookings;
create trigger enforce_slot
  before insert or update on public.bookings
  for each row execute function public.guard_slot();

create or replace function public.guard_booking_updates()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.lab_id is distinct from old.lab_id then
    raise exception 'Cannot move booking across labs';
  end if;
  if not (new.received @> old.received) then
    raise exception 'Refresh receipts before scanning';
  end if;
  if not (new.reports ?& array(select jsonb_object_keys(old.reports))) then
    raise exception 'Refresh reports before uploading';
  end if;
  return new;
end;
$$;

drop trigger if exists restrict_booking_updates on public.bookings;
create trigger restrict_booking_updates
  before update on public.bookings
  for each row execute function public.guard_booking_updates();

create or replace function public.log_lab_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  changes text;
  v_lab_id uuid;
begin
  v_lab_id := (coalesce(to_jsonb(new)->>'lab_id', to_jsonb(new)->>'id'))::uuid;
  select string_agg(
    k || case when k in ('paid', 'status', 'date', 'slot', 'current_stock', 'received')
              then ' ' || coalesce(to_jsonb(new)->>k, '') else '' end,
    ', ' order by k
  )
  into changes
  from jsonb_object_keys(to_jsonb(new)) k
  where to_jsonb(old)->k is distinct from to_jsonb(new)->k;
  if changes is not null then
    insert into public.audit_events (lab_id, actor, entity, target, detail)
    values (
      v_lab_id,
      coalesce(auth.jwt()->>'email', auth.jwt()->>'sub', 'patient / service'),
      tg_table_name,
      to_jsonb(new)->>'id',
      case when tg_op = 'INSERT' then 'Created' else changes end
    );
  end if;
  return new;
end;
$$;

do $$
declare tbl text;
begin
  foreach tbl in array array['labs', 'bookings', 'inventory_kits', 'doctors_ledger', 'tests_catalog'] loop
    execute format('drop trigger if exists audit_write on public.%I', tbl);
    execute format(
      'create trigger audit_write after insert or update on public.%I for each row execute function public.log_lab_change()',
      tbl
    );
  end loop;
end $$;

revoke execute on function public.signal_visibility(), public.guard_slot(), public.log_lab_change(), public.guard_booking_updates()
  from public, anon, authenticated;

-- ============================================================================
-- 6. Public & Authenticated RPC Functions
-- ============================================================================

-- Safe public lab profile lookup by slug (never exposes owner_user_id)
create or replace function public.get_public_lab_by_slug(p_slug text)
returns table (
  id uuid,
  slug text,
  lab_name text,
  tagline text,
  phone text,
  whatsapp_number text,
  address text,
  city text,
  upi_id text,
  logo_url text,
  home_fee_free_above int,
  home_fee_amount int,
  zones jsonb,
  catalog_changed_at timestamptz,
  is_active boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    l.id,
    l.slug,
    l.lab_name,
    l.tagline,
    l.phone,
    l.whatsapp_number,
    l.address,
    l.city,
    l.upi_id,
    l.logo_url,
    l.home_fee_free_above,
    l.home_fee_amount,
    l.zones,
    l.catalog_changed_at,
    l.is_active,
    l.created_at
  from public.labs l
  where lower(l.slug) = lower(trim(p_slug))
    and l.is_active = true
  limit 1;
$$;

revoke all on function public.get_public_lab_by_slug(text) from public;
grant execute on function public.get_public_lab_by_slug(text) to anon, authenticated, service_role;

-- Safe public slot vacancy counts by lab slug (returns integer array only, zero patient data)
create or replace function public.get_slot_availability(p_lab_slug text, p_pin text, p_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_lab_id uuid;
  v_counts jsonb;
begin
  select id into v_lab_id
  from public.labs
  where lower(slug) = lower(trim(p_lab_slug))
    and is_active = true;
  if v_lab_id is null then
    raise exception 'Lab not found or inactive';
  end if;
  v_counts := public.slot_counts(v_lab_id, p_pin, p_date);
  if v_counts is null then
    raise exception 'Home collection unavailable for this PIN. Try a lab visit.';
  end if;
  return v_counts;
end;
$$;

revoke all on function public.get_slot_availability(text, text, date) from public;
grant execute on function public.get_slot_availability(text, text, date) to anon, authenticated, service_role;

-- Atomic SaaS lab onboarding: creates lab, owner membership, 15 Indian tests, 6 combo packages, 8 inventory kits
create or replace function public.create_lab_with_defaults(
  p_slug text,
  p_lab_name text,
  p_phone text,
  p_tagline text default 'Accurate Reports. Zero Wait.',
  p_whatsapp_number text default null,
  p_address text default '',
  p_city text default '',
  p_upi_id text default '',
  p_logo_url text default null,
  p_home_fee_free_above int default 500,
  p_home_fee_amount int default 100,
  p_display_name text default 'Lab Owner',
  p_zones jsonb default '{}'::jsonb
)
returns public.labs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_whatsapp text := coalesce(nullif(trim(p_whatsapp_number), ''), trim(p_phone));
  v_lab public.labs;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$' then
    raise exception 'Invalid lab slug. Use lowercase letters, numbers, and hyphens.';
  end if;
  if char_length(trim(coalesce(p_lab_name, ''))) < 2 then
    raise exception 'Lab name must be at least 2 characters.';
  end if;

  insert into public.labs (
    slug, lab_name, tagline, owner_user_id, phone, whatsapp_number,
    address, city, upi_id, logo_url, home_fee_free_above, home_fee_amount, zones, is_active
  )
  values (
    v_slug,
    trim(p_lab_name),
    coalesce(nullif(trim(p_tagline), ''), 'Accurate Reports. Zero Wait.'),
    v_uid,
    trim(p_phone),
    v_whatsapp,
    coalesce(trim(p_address), ''),
    coalesce(trim(p_city), ''),
    coalesce(trim(p_upi_id), ''),
    nullif(trim(coalesce(p_logo_url, '')), ''),
    coalesce(p_home_fee_free_above, 500),
    coalesce(p_home_fee_amount, 100),
    coalesce(p_zones, '{}'::jsonb),
    true
  )
  returning * into v_lab;

  insert into public.lab_members (lab_id, user_id, role, display_name, phone, is_active)
  values (
    v_lab.id,
    v_uid,
    'owner',
    coalesce(nullif(trim(p_display_name), ''), 'Lab Owner'),
    trim(p_phone),
    true
  )
  on conflict (lab_id, user_id) do update
    set role = 'owner', is_active = true;

  -- 15 standard Indian tests + 6 combo packages = 21 rows
  insert into public.tests_catalog (
    lab_id, id, name, price, category, tat, prep, keywords, mrp, included, parameters, position, sample, active, popular
  ) values
    (v_lab.id, 'cbc', 'CBC (Complete Blood Count)', 250, 'Popular', 'Same day (4 hrs)', 'No fasting', 'khoon blood count hemogram खून सीबीसी haemogram', null, array[]::text[], null, 0, 'Blood', true, true),
    (v_lab.id, 'fbs', 'Blood Sugar Fasting (FBS)', 80, 'Diabetes', 'Same day (3 hrs)', '8-10 hrs fasting', 'sugar glucose shakkar शुगर शक्कर khali pet', null, array[]::text[], null, 1, 'Blood', true, true),
    (v_lab.id, 'ppbs', 'Blood Sugar PP (PPBS)', 80, 'Diabetes', 'Same day (3 hrs)', '2 hrs after meal', 'sugar glucose khane ke baad शुगर', null, array[]::text[], null, 2, 'Blood', true, false),
    (v_lab.id, 'hba1c', 'HbA1c (3-Month Sugar)', 450, 'Diabetes', 'Same day (6 hrs)', 'No fasting', 'sugar glycated शुगर', null, array[]::text[], null, 3, 'Blood', true, true),
    (v_lab.id, 'thyroid', 'Thyroid Profile (T3, T4, TSH)', 450, 'Organ', 'Same day (6 hrs)', 'Morning preferred', 'thyroid थायराइड', null, array[]::text[], null, 4, 'Blood', true, true),
    (v_lab.id, 'lipid', 'Lipid Profile (Cholesterol)', 500, 'Heart', 'Same day (6 hrs)', '10-12 hrs fasting', 'dil दिल कोलेस्ट्रॉल', null, array[]::text[], null, 5, 'Blood', true, true),
    (v_lab.id, 'lft', 'LFT (Liver Function Test)', 550, 'Organ', 'Same day (6 hrs)', '8-10 hrs fasting', 'jigar pet liver लिवर पेट', null, array[]::text[], null, 6, 'Blood', true, false),
    (v_lab.id, 'kft', 'KFT (Kidney Function Test)', 550, 'Organ', 'Same day (6 hrs)', 'No fasting', 'gurda kidney rft गुर्दा किडनी', null, array[]::text[], null, 7, 'Blood', true, false),
    (v_lab.id, 'vitd', 'Vitamin D (25-OH)', 850, 'Vitamins', '24 hrs', 'No fasting', 'vit d विटामिन', null, array[]::text[], null, 8, 'Blood', true, false),
    (v_lab.id, 'b12', 'Vitamin B12', 650, 'Vitamins', '24 hrs', 'No fasting', 'vit b12 विटामिन', null, array[]::text[], null, 9, 'Blood', true, false),
    (v_lab.id, 'iron', 'Iron Studies + Ferritin', 700, 'Women', '24 hrs', 'Morning fasting', 'loha आयरन', null, array[]::text[], null, 10, 'Blood', true, false),
    (v_lab.id, 'urine', 'Urine Routine & Microscopy', 120, 'Organ', 'Same day (3 hrs)', 'Morning sample', 'peshab urine rm पेशाब', null, array[]::text[], null, 11, 'Urine', true, false),
    (v_lab.id, 'dengue', 'Dengue NS1 Antigen', 600, 'Fever', 'Same day (4 hrs)', 'No fasting', 'bukhar bukhaar बुखार डेंगू', null, array[]::text[], null, 12, 'Blood', true, false),
    (v_lab.id, 'typhoid', 'Typhoid (Widal / TyphiDot)', 250, 'Fever', 'Same day (4 hrs)', 'No fasting', 'bukhar bukhaar बुखार टाइफाइड', null, array[]::text[], null, 13, 'Blood', true, false),
    (v_lab.id, 'crp', 'CRP / ESR (Infection)', 300, 'Fever', 'Same day (4 hrs)', 'No fasting', 'bukhar bukhaar बुखार', null, array[]::text[], null, 14, 'Blood', true, false),
    (v_lab.id, 'basic', 'Basic Swasthya Checkup', 999, 'Popular', 'Same day (6 hrs)', '10-12 hrs fasting, morning urine sample', 'swasthya health', 1650, array['CBC','Fasting Blood Sugar','Lipid Profile','Liver Function Test','Kidney Function Test','Urine R/M']::text[], 45, 15, 'Blood & urine', true, true),
    (v_lab.id, 'complete', 'Complete Full Body Checkup', 1799, 'Popular', '24 hrs', '10-12 hrs fasting, morning urine sample', 'full body health', 3200, array['CBC','Fasting Blood Sugar','Lipid Profile','Liver Function Test','Kidney Function Test','Urine R/M','Thyroid Profile','HbA1c','Vitamin B12','Iron Studies']::text[], 70, 16, 'Blood & urine', true, true),
    (v_lab.id, 'diabetes', 'Diabetes Care Panel', 899, 'Diabetes', 'Same day (6 hrs)', '8-10 hrs fasting, PP sample 2 hrs after meal', 'sugar शुगर', 1450, array['FBS','PPBS','HbA1c','KFT','Urine Microalbumin']::text[], null, 17, 'Blood & urine', true, false),
    (v_lab.id, 'fever', 'Fever & Monsoon Panel', 1099, 'Fever', 'Same day (6 hrs)', 'No fasting, morning urine sample', 'bukhar bukhaar बुखार', 1700, array['CBC','Dengue NS1','Malaria Antigen','Typhoid','Urine R/M']::text[], null, 18, 'Blood & urine', true, false),
    (v_lab.id, 'women', 'Women''s Wellness Pack', 1899, 'Women', '24 hrs', 'Morning fasting', 'mahila महिला', 3100, array['CBC','Thyroid','Iron/Ferritin','Calcium','Vitamin D','Vitamin B12']::text[], null, 19, 'Blood', true, false),
    (v_lab.id, 'senior', 'Senior Citizen Master Pack', 2299, 'Senior', '24 hrs', '10-12 hrs fasting, morning urine sample', 'full body elderly', 3999, array['CBC','Fasting Blood Sugar','Lipid Profile','Liver Function Test','Kidney Function Test','Urine R/M','Thyroid Profile','HbA1c','Vitamin B12','Iron Studies','Vitamin D','Calcium','Electrolytes']::text[], 75, 20, 'Blood & urine', true, false);

  -- 8 default inventory kits
  insert into public.inventory_kits (lab_id, id, name, current_stock, min_threshold) values
    (v_lab.id, 'kit0', 'EDTA Vials', 82, 20),
    (v_lab.id, 'kit1', 'Fluoride Vials', 30, 15),
    (v_lab.id, 'kit2', '5ml Syringes', 120, 30),
    (v_lab.id, 'kit3', 'Dengue NS1 Kits', 5, 5),
    (v_lab.id, 'kit4', 'Typhoid Kits', 12, 5),
    (v_lab.id, 'kit5', 'Glucose Strips', 15, 20),
    (v_lab.id, 'kit6', 'Alcohol Swabs', 200, 50),
    (v_lab.id, 'kit7', 'Urine Containers', 34, 12);

  return v_lab;
end;
$$;

revoke all on function public.create_lab_with_defaults(
  text, text, text, text, text, text, text, text, text, int, int, text, jsonb
) from public, anon;
grant execute on function public.create_lab_with_defaults(
  text, text, text, text, text, text, text, text, text, int, int, text, jsonb
) to authenticated, service_role;

-- Safe staff/collector onboarding by invite code
create or replace function public.join_lab_by_invite(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.lab_invites;
  v_lab public.labs;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_invite
  from public.lab_invites
  where upper(invite_code) = upper(trim(coalesce(p_invite_code, '')))
    and used_by is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Invalid, used, or expired invite code.';
  end if;

  select * into v_lab
  from public.labs
  where id = v_invite.lab_id
    and is_active = true;

  if not found then
    raise exception 'Target lab is inactive or missing.';
  end if;

  if exists (
    select 1 from public.lab_members
    where lab_id = v_invite.lab_id and user_id = v_uid
  ) then
    raise exception 'You are already a member of this lab.';
  end if;

  insert into public.lab_members (lab_id, user_id, role, display_name, is_active)
  values (v_invite.lab_id, v_uid, v_invite.role, v_invite.display_name, true);

  update public.lab_invites
  set used_by = v_uid
  where id = v_invite.id;

  return jsonb_build_object(
    'lab_id', v_lab.id,
    'slug', v_lab.slug,
    'lab_name', v_lab.lab_name,
    'role', v_invite.role,
    'display_name', v_invite.display_name
  );
end;
$$;

revoke all on function public.join_lab_by_invite(text) from public, anon;
grant execute on function public.join_lab_by_invite(text) to authenticated, service_role;

-- Safe public booking tracker: requires lab slug + booking code + last 4 digits of patient phone.
-- Never returns raw storage paths, phone numbers, addresses, or other patients' data.
create or replace function public.track_public_booking(
  p_lab_slug text,
  p_booking_code text,
  p_phone_last4 text
)
returns table (
  id text,
  booking_code text,
  status text,
  date date,
  slot text,
  mode text,
  count int,
  report_ready boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id,
    b.booking_code,
    b.status,
    b.date,
    b.slot,
    b.mode,
    greatest(1, case when jsonb_typeof(b.family) = 'array' then jsonb_array_length(b.family) else 1 end) as count,
    (b.status = 'report_ready' and b.report_pdf_path is not null) as report_ready,
    b.created_at
  from public.bookings b
  join public.labs l on l.id = b.lab_id
  where lower(l.slug) = lower(trim(p_lab_slug))
    and l.is_active = true
    and p_phone_last4 ~ '^[0-9]{4}$'
    and right(b.phone, 4) = p_phone_last4
    and (
      upper(b.booking_code) = upper(trim(p_booking_code))
      or upper(b.id) = upper(trim(p_booking_code))
    )
  order by b.created_at desc
  limit 1;
$$;

revoke all on function public.track_public_booking(text, text, text) from public;
grant execute on function public.track_public_booking(text, text, text) to anon, authenticated, service_role;

-- Scoped inventory increment/decrement helper
create or replace function public.adjust_stock(target_lab_id uuid, kit text, delta int)
returns void
language sql
security definer
set search_path = public
as $$
  update public.inventory_kits
  set current_stock = greatest(0, current_stock + delta)
  where lab_id = target_lab_id
    and id = kit
    and delta in (-1, 1)
    and public.lab_member_role(target_lab_id) in ('owner', 'reception');
$$;

revoke all on function public.adjust_stock(uuid, text, int) from public, anon;
grant execute on function public.adjust_stock(uuid, text, int) to authenticated, service_role;

-- Collector job completion RPC (strictly scoped to collector's own assigned home job)
create or replace function public.collect_job(job text, method text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.bookings b
  set
    status = 'sample_collected',
    paid = true,
    payment = case when paid then payment else method end,
    paid_at = coalesce(paid_at, now())
  where b.id = job
    and public.lab_member_role(b.lab_id) in ('collector', 'owner')
    and (
      public.lab_member_role(b.lab_id) = 'owner'
      or lower(b.collector) = lower(coalesce(auth.jwt()->>'email', ''))
    )
    and b.status = 'collector_assigned'
    and b.mode = 'Home'
    and b.total > 0
    and (b.paid or method in ('Cash', 'UPI'));
  if not found then
    raise exception 'Assignment changed or unauthorized';
  end if;
end;
$$;

revoke all on function public.collect_job(text, text) from public, anon;
grant execute on function public.collect_job(text, text) to authenticated, service_role;

-- ============================================================================
-- 7. Private Supabase Storage Buckets & Lab-Scoped Policies
-- ============================================================================
-- Object path convention MUST start with `<lab_id>/`:
--   prescriptions/<lab_id>/<uuid>.jpg       (400 KB max, image/jpeg)
--   reports/<lab_id>/<booking_id>/<uuid>.pdf (10 MB max, application/pdf)
-- Patient uploads and signed report PDF downloads are mediated via `/api/patient`
-- using the service role key after verifying booking ownership / SMS OTP.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('prescriptions', 'prescriptions', false, 400000, array['image/jpeg']),
  ('reports', 'reports', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists lab_files on storage.objects;
drop policy if exists role_files on storage.objects;
drop policy if exists tenant_storage_select on storage.objects;
drop policy if exists tenant_storage_insert on storage.objects;
drop policy if exists tenant_storage_update on storage.objects;
drop policy if exists tenant_storage_delete on storage.objects;

create policy tenant_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id in ('prescriptions', 'reports')
    and public.lab_member_role(public.storage_lab_id(name)) in ('owner', 'reception')
  );

create policy tenant_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('prescriptions', 'reports')
    and public.lab_member_role(public.storage_lab_id(name)) in ('owner', 'reception')
  );

create policy tenant_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id in ('prescriptions', 'reports')
    and public.lab_member_role(public.storage_lab_id(name)) in ('owner', 'reception')
  )
  with check (
    bucket_id in ('prescriptions', 'reports')
    and public.lab_member_role(public.storage_lab_id(name)) in ('owner', 'reception')
  );

create policy tenant_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('prescriptions', 'reports')
    and public.is_lab_owner(public.storage_lab_id(name))
  );

commit;

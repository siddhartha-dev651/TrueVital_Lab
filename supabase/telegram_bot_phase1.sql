-- TruVitals Telegram Bot Integration (Phase 1: Staff & Lab Owner operations only)
-- Run in Supabase SQL Editor AFTER supabase_schema.sql.
-- Safe to re-run (idempotent).
--
-- Matches existing multi-tenant schema:
--   public.labs(id uuid)
--   public.lab_members(lab_id uuid, user_id uuid, role, is_active)
--   public.bookings(id text, lab_id uuid, status, report_pdf_path, ...)
-- Uses existing SECURITY DEFINER helpers:
--   public.is_lab_member(uuid), public.is_lab_owner(uuid)

begin;

-- ============================================================================
-- 1. One-time Staff Telegram Link Codes (10-minute expiry)
-- ============================================================================

create table if not exists public.telegram_link_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^TVL-[A-Z0-9]{4,8}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  lab_id uuid not null references public.labs(id) on delete cascade,
  role text not null check (role in ('owner', 'reception', 'collector')),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists telegram_link_codes_lab_idx
  on public.telegram_link_codes(lab_id, created_at desc);
create index if not exists telegram_link_codes_user_idx
  on public.telegram_link_codes(user_id, expires_at desc);

-- ============================================================================
-- 2. Active Staff / Owner Telegram Links (Scoped per Lab)
-- ============================================================================

create table if not exists public.staff_telegram_links (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint unique not null,
  telegram_chat_id bigint not null,
  telegram_username text,
  telegram_first_name text,
  user_id uuid not null references auth.users(id) on delete cascade,
  lab_id uuid not null references public.labs(id) on delete cascade,
  role text not null check (role in ('owner', 'reception', 'collector')),
  is_active boolean not null default true,
  linked_at timestamptz not null default now()
);

create index if not exists staff_telegram_links_lab_idx
  on public.staff_telegram_links(lab_id) where is_active;
create index if not exists staff_telegram_links_tg_user_idx
  on public.staff_telegram_links(telegram_user_id);

-- ============================================================================
-- 3. Row Level Security (Strict Lab Isolation, Zero Recursion)
-- ============================================================================

alter table public.telegram_link_codes enable row level security;
revoke all on public.telegram_link_codes from public, anon, authenticated;
grant select, insert, update on public.telegram_link_codes to authenticated;
grant all on public.telegram_link_codes to service_role;

drop policy if exists tg_codes_select on public.telegram_link_codes;
create policy tg_codes_select on public.telegram_link_codes
  for select to authenticated
  using (public.is_lab_owner(lab_id) or (public.is_lab_member(lab_id) and user_id = auth.uid()));

drop policy if exists tg_codes_insert on public.telegram_link_codes;
create policy tg_codes_insert on public.telegram_link_codes
  for insert to authenticated
  with check (public.is_lab_member(lab_id) and user_id = auth.uid());

drop policy if exists tg_codes_update on public.telegram_link_codes;
create policy tg_codes_update on public.telegram_link_codes
  for update to authenticated
  using (public.is_lab_owner(lab_id) or (public.is_lab_member(lab_id) and user_id = auth.uid()))
  with check (public.is_lab_owner(lab_id) or (public.is_lab_member(lab_id) and user_id = auth.uid()));

alter table public.staff_telegram_links enable row level security;
revoke all on public.staff_telegram_links from public, anon, authenticated;
grant select, update on public.staff_telegram_links to authenticated;
grant all on public.staff_telegram_links to service_role;

drop policy if exists tg_links_select on public.staff_telegram_links;
create policy tg_links_select on public.staff_telegram_links
  for select to authenticated
  using (public.is_lab_member(lab_id));

drop policy if exists tg_links_deactivate on public.staff_telegram_links;
create policy tg_links_deactivate on public.staff_telegram_links
  for update to authenticated
  using (public.is_lab_owner(lab_id) or (public.is_lab_member(lab_id) and user_id = auth.uid()))
  with check (public.is_lab_owner(lab_id) or (public.is_lab_member(lab_id) and user_id = auth.uid()));

commit;

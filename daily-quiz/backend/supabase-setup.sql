-- MEDPATH Daily Quiz central Publication Register (Supabase / PostgreSQL)
-- Run this entire file in Supabase SQL Editor. Then create an Auth user and
-- add that user's UUID to public.daily_quiz_admins (instructions in docs).

create extension if not exists pgcrypto;

create table if not exists public.daily_quiz_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_quiz_publications (
  id uuid primary key default gen_random_uuid(),
  publication_id text not null unique,
  quiz_date date not null,
  question_id text not null,
  subject text not null,
  topic text not null default '',
  snapshot jsonb not null,
  approval_status text not null default 'draft'
    check (approval_status in ('draft','approved','rejected')),
  approved_at timestamptz,
  published_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (quiz_date, question_id)
);

-- A question ID can be permanently published only once, across all dates.
create unique index if not exists daily_quiz_one_published_question_id
  on public.daily_quiz_publications(question_id)
  where published_at is not null;

create table if not exists public.daily_quiz_channel_status (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.daily_quiz_publications(id),
  channel_id text not null check (channel_id in
    ('medpath-study-hub','neet-pg-study-hub','ini-cet-pg-study-hub')),
  morning_quiz_status text not null default 'not_published'
    check (morning_quiz_status in ('not_published','pending','published','failed','not_applicable')),
  morning_published_at timestamptz,
  evening_explanation_status text not null default 'not_published'
    check (evening_explanation_status in ('not_published','pending','published','failed','not_applicable')),
  evening_published_at timestamptz,
  notes text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  unique(publication_id, channel_id)
);

create table if not exists public.daily_quiz_audit (
  id bigint generated always as identity primary key,
  publication_id uuid not null references public.daily_quiz_publications(id),
  event text not null,
  channel_id text,
  details jsonb not null default '{}'::jsonb,
  actor uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists daily_quiz_publications_date_idx
  on public.daily_quiz_publications(quiz_date desc);
create index if not exists daily_quiz_publications_subject_idx
  on public.daily_quiz_publications(subject);
create index if not exists daily_quiz_audit_publication_idx
  on public.daily_quiz_audit(publication_id, created_at);

-- Published snapshots are immutable: once a morning quiz is confirmed, neither
-- the permanent marker nor the exact published question snapshot can be cleared/rewritten.
create or replace function public.daily_quiz_protect_published_snapshot()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.published_at is not null then
    new.published_at := old.published_at;
    new.snapshot := old.snapshot;
    new.question_id := old.question_id;
    new.quiz_date := old.quiz_date;
    new.publication_id := old.publication_id;
  end if;
  return new;
end;
$$;

drop trigger if exists daily_quiz_keep_published_snapshot on public.daily_quiz_publications;
create trigger daily_quiz_keep_published_snapshot
before update on public.daily_quiz_publications
for each row execute function public.daily_quiz_protect_published_snapshot();

create or replace function public.daily_quiz_is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.daily_quiz_admins where user_id = auth.uid());
$$;

alter table public.daily_quiz_admins enable row level security;
alter table public.daily_quiz_publications enable row level security;
alter table public.daily_quiz_channel_status enable row level security;
alter table public.daily_quiz_audit enable row level security;

drop policy if exists "daily quiz admins read admins" on public.daily_quiz_admins;
create policy "daily quiz admins read admins" on public.daily_quiz_admins
 for select to authenticated using (user_id = auth.uid());

drop policy if exists "daily quiz admins read publications" on public.daily_quiz_publications;
create policy "daily quiz admins read publications" on public.daily_quiz_publications
 for select to authenticated using (public.daily_quiz_is_admin());

drop policy if exists "daily quiz admins insert publications" on public.daily_quiz_publications;
create policy "daily quiz admins insert publications" on public.daily_quiz_publications
 for insert to authenticated with check (public.daily_quiz_is_admin() and created_by = auth.uid());

drop policy if exists "daily quiz admins update publications" on public.daily_quiz_publications;
create policy "daily quiz admins update publications" on public.daily_quiz_publications
 for update to authenticated using (public.daily_quiz_is_admin()) with check (public.daily_quiz_is_admin());

drop policy if exists "daily quiz admins read channel status" on public.daily_quiz_channel_status;
create policy "daily quiz admins read channel status" on public.daily_quiz_channel_status
 for select to authenticated using (public.daily_quiz_is_admin());

drop policy if exists "daily quiz admins insert channel status" on public.daily_quiz_channel_status;
create policy "daily quiz admins insert channel status" on public.daily_quiz_channel_status
 for insert to authenticated with check (public.daily_quiz_is_admin() and updated_by = auth.uid());

drop policy if exists "daily quiz admins update channel status" on public.daily_quiz_channel_status;
create policy "daily quiz admins update channel status" on public.daily_quiz_channel_status
 for update to authenticated using (public.daily_quiz_is_admin()) with check (public.daily_quiz_is_admin() and updated_by = auth.uid());

drop policy if exists "daily quiz admins read audit" on public.daily_quiz_audit;
create policy "daily quiz admins read audit" on public.daily_quiz_audit
 for select to authenticated using (public.daily_quiz_is_admin());

drop policy if exists "daily quiz admins append audit" on public.daily_quiz_audit;
create policy "daily quiz admins append audit" on public.daily_quiz_audit
 for insert to authenticated with check (public.daily_quiz_is_admin() and actor = auth.uid());

-- Audit is append-only: no update/delete policies are intentionally provided.
revoke update, delete on public.daily_quiz_audit from authenticated, anon;

-- RPC: confirm a channel's morning/evening post. The morning confirmation
-- atomically marks the question as permanently published; unique index prevents reuse.
create or replace function public.daily_quiz_set_channel_status(
  p_publication_id uuid,
  p_channel_id text,
  p_kind text,
  p_status text
) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_pub public.daily_quiz_publications%rowtype;
  v_col text;
begin
  if not public.daily_quiz_is_admin() then raise exception 'Admin access required'; end if;
  if p_kind not in ('morning','evening') then raise exception 'Invalid publication kind'; end if;
  if p_status not in ('not_published','pending','published','failed','not_applicable') then raise exception 'Invalid status'; end if;
  if p_channel_id not in ('medpath-study-hub','neet-pg-study-hub','ini-cet-pg-study-hub') then raise exception 'Invalid channel'; end if;

  select * into v_pub from public.daily_quiz_publications where id=p_publication_id for update;
  if not found then raise exception 'Publication record not found'; end if;
  if p_kind='morning' and p_status='published' and v_pub.approval_status <> 'approved' then
    raise exception 'Approve the question before confirming publication';
  end if;

  insert into public.daily_quiz_channel_status(publication_id,channel_id,updated_by)
  values(p_publication_id,p_channel_id,auth.uid())
  on conflict(publication_id,channel_id) do nothing;

  if p_kind='morning' then
    update public.daily_quiz_channel_status
      set morning_quiz_status=p_status,
          morning_published_at=case when p_status='published' then coalesce(morning_published_at,now()) else null end,
          updated_by=auth.uid(),updated_at=now()
      where publication_id=p_publication_id and channel_id=p_channel_id;
    if p_status='published' then
      -- published_at is a permanent no-repeat marker. Never clear it,
      -- even if an admin later corrects a channel-status checkbox.
      update public.daily_quiz_publications set published_at=coalesce(published_at,now()),updated_at=now()
       where id=p_publication_id;
    end if;
  else
    update public.daily_quiz_channel_status
      set evening_explanation_status=p_status,
          evening_published_at=case when p_status='published' then coalesce(evening_published_at,now()) else null end,
          updated_by=auth.uid(),updated_at=now()
      where publication_id=p_publication_id and channel_id=p_channel_id;
  end if;

  insert into public.daily_quiz_audit(publication_id,event,channel_id,details,actor)
  values(p_publication_id,p_kind||'_'||p_status,p_channel_id,
    jsonb_build_object('status',p_status),auth.uid());
end;
$$;

grant execute on function public.daily_quiz_is_admin() to authenticated;
grant execute on function public.daily_quiz_set_channel_status(uuid,text,text,text) to authenticated;

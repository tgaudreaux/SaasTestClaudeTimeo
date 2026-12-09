-- =====================================================================
-- PROSPECT FLOW — Migration 1 : fondations multi-entreprises
-- Tables : organizations, profiles (Users), organization_members,
--          user_preferences, audit_logs, login_attempts
-- Chaque table est protégée par Row Level Security (RLS) :
-- un utilisateur ne voit QUE les données des entreprises dont il est membre.
-- =====================================================================

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.member_role as enum ('admin', 'manager', 'sales');
-- admin   = Administrateur
-- manager = Responsable commercial
-- sales   = Commercial
create type public.member_status as enum ('active', 'disabled');

-- ---------------------------------------------------------------------
-- Entreprises (espaces clients du SaaS)
-- ---------------------------------------------------------------------
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  app_name    text not null default 'Prospect Flow',  -- nom personnalisable
  logo_path   text,                                   -- logo personnalisable (Storage)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Profils utilisateurs (complète auth.users géré par Supabase Auth)
-- ---------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  email                 extensions.citext not null,
  full_name             text not null default '' check (char_length(full_name) <= 120),
  must_change_password  boolean not null default true,
  default_org_id        uuid references public.organizations(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Appartenance d'un utilisateur à une entreprise, avec son rôle
-- ---------------------------------------------------------------------
create table public.organization_members (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        public.member_role not null default 'sales',
  status      public.member_status not null default 'active',
  invited_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, user_id)
);
create index organization_members_user_idx on public.organization_members(user_id);

-- ---------------------------------------------------------------------
-- Préférences d'affichage (thème, couleurs, mode sombre)
-- ---------------------------------------------------------------------
create table public.user_preferences (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  theme       text not null default 'blue' check (char_length(theme) <= 30),
  color_mode  text not null default 'light' check (color_mode in ('light', 'dark', 'system')),
  custom_colors jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Journal d'activité (actions importantes)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  org_id      uuid references public.organizations(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete set null,
  action      text not null,
  entity      text,
  entity_id   text,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs(org_id, created_at desc);

-- ---------------------------------------------------------------------
-- Tentatives de connexion (limitation anti force brute)
-- Accessible uniquement côté serveur (aucune politique RLS = aucun accès client)
-- ---------------------------------------------------------------------
create table public.login_attempts (
  id          bigint generated always as identity primary key,
  email       extensions.citext not null,
  ip          text,
  success     boolean not null,
  created_at  timestamptz not null default now()
);
create index login_attempts_email_idx on public.login_attempts(email, created_at desc);
create index login_attempts_ip_idx on public.login_attempts(ip, created_at desc);

-- ---------------------------------------------------------------------
-- Mise à jour automatique de updated_at
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger organizations_touch before update on public.organizations
  for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger organization_members_touch before update on public.organization_members
  for each row execute function public.touch_updated_at();
create trigger user_preferences_touch before update on public.user_preferences
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Création automatique du profil quand un compte Auth est créé
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''));
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Fonctions d'aide pour les politiques RLS
-- (security definer : évite la récursion des politiques sur organization_members)
-- ---------------------------------------------------------------------
create or replace function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

create or replace function public.has_org_role(p_org uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = any (p_roles)
  );
$$;

create or replace function public.shares_org_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members a
    join public.organization_members b on a.org_id = b.org_id
    where a.user_id = (select auth.uid()) and a.status = 'active' and b.user_id = p_user
  );
$$;

revoke execute on function public.is_org_member(uuid) from public, anon;
revoke execute on function public.has_org_role(uuid, public.member_role[]) from public, anon;
revoke execute on function public.shares_org_with(uuid) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, public.member_role[]) to authenticated;
grant execute on function public.shares_org_with(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.organizations        enable row level security;
alter table public.profiles             enable row level security;
alter table public.organization_members enable row level security;
alter table public.user_preferences     enable row level security;
alter table public.audit_logs           enable row level security;
alter table public.login_attempts       enable row level security;

-- Le rôle "anon" (visiteur non connecté) n'a accès à rien.
revoke all on public.organizations, public.profiles, public.organization_members,
  public.user_preferences, public.audit_logs, public.login_attempts from anon;
-- Les tentatives de connexion ne sont jamais lisibles depuis le navigateur.
revoke all on public.login_attempts from authenticated;

-- Organizations : lecture par les membres ; modification par les admins.
create policy "org_select_members" on public.organizations
  for select to authenticated using (public.is_org_member(id));
create policy "org_update_admins" on public.organizations
  for update to authenticated
  using (public.has_org_role(id, array['admin']::public.member_role[]))
  with check (public.has_org_role(id, array['admin']::public.member_role[]));

-- Profiles : chacun voit son profil et ceux de ses collègues ; ne modifie que son nom.
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_org_with(id));
create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- Members : visibles par les membres de la même entreprise ;
-- création/modification réservées aux admins (via le serveur).
create policy "members_select" on public.organization_members
  for select to authenticated using (public.is_org_member(org_id));
create policy "members_admin_write" on public.organization_members
  for all to authenticated
  using (public.has_org_role(org_id, array['admin']::public.member_role[]))
  with check (public.has_org_role(org_id, array['admin']::public.member_role[]));

-- Preferences : strictement personnelles.
create policy "prefs_own" on public.user_preferences
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Audit logs : lecture par admins et responsables de l'entreprise ;
-- écriture uniquement côté serveur (clé secrète), jamais depuis le navigateur.
create policy "audit_select_managers" on public.audit_logs
  for select to authenticated
  using (public.has_org_role(org_id, array['admin','manager']::public.member_role[]));
revoke insert, update, delete on public.audit_logs from authenticated;

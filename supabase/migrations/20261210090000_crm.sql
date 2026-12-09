-- =====================================================================
-- PROSPECT FLOW — Migration 3 : CRM (entreprises, contacts, coordonnées, notes)
--
-- Principes :
--  * chaque ligne porte org_id ; des clés étrangères COMPOSÉES (id, org_id)
--    empêchent physiquement de relier un contact à une entreprise d'une autre
--    organisation, ou d'attribuer un responsable qui n'est pas membre ;
--  * un contact peut avoir plusieurs e-mails et téléphones, chacun avec sa
--    source, sa date de collecte et son statut de vérification ;
--  * rien n'est écrasé automatiquement : on ajoute des coordonnées, on ne
--    remplace pas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.prospect_status as enum (
  'new',              -- Nouveau prospect
  'to_qualify',       -- À qualifier
  'identified',       -- Contact identifié
  'details_found',    -- Coordonnées trouvées
  'details_verified', -- Coordonnées vérifiées
  'first_email_sent', -- Premier e-mail envoyé
  'awaiting_reply',   -- En attente de réponse
  'follow_up',        -- Relance à effectuer
  'interested',       -- Contact intéressé
  'meeting',          -- Rendez-vous obtenu
  'proposal_sent',    -- Proposition commerciale envoyée
  'negotiation',      -- En négociation
  'won',              -- Client gagné
  'lost',             -- Perdu
  'do_not_contact'    -- Ne plus contacter
);

create type public.verification_status as enum (
  'verified',        -- Vérifié
  'provider_valid',  -- Valide selon le fournisseur
  'unverified',      -- Non vérifié
  'uncertain',       -- Incertain
  'invalid',         -- Invalide
  'unavailable'      -- Non disponible
);

create type public.phone_kind as enum ('mobile', 'direct', 'switchboard', 'other');
create type public.note_kind as enum ('note', 'call', 'meeting', 'status_change');

-- ---------------------------------------------------------------------
-- Entreprises prospectées
-- ---------------------------------------------------------------------
create table public.companies (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null references public.organizations(id) on delete cascade,
  name                text not null check (char_length(name) between 1 and 200),
  domain              extensions.citext check (domain is null or domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  website             text check (website is null or char_length(website) <= 500),
  industry            text check (industry is null or char_length(industry) <= 120),
  address             text check (address is null or char_length(address) <= 300),
  city                text check (city is null or char_length(city) <= 120),
  postal_code         text check (postal_code is null or char_length(postal_code) <= 20),
  country             text check (country is null or char_length(country) <= 80),
  phone               text check (phone is null or char_length(phone) <= 40),
  employee_count      text check (employee_count is null or char_length(employee_count) <= 40),
  description         text check (description is null or char_length(description) <= 5000),
  internal_notes      text check (internal_notes is null or char_length(internal_notes) <= 5000),
  owner_id            uuid,
  first_contact_at    date,
  last_interaction_at timestamptz,
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, org_id),
  foreign key (org_id, owner_id) references public.organization_members(org_id, user_id) on delete set null (owner_id)
);
create index companies_org_name_idx on public.companies(org_id, lower(name));
create unique index companies_org_domain_uidx on public.companies(org_id, domain) where domain is not null;

-- ---------------------------------------------------------------------
-- Contacts (personnes)
-- ---------------------------------------------------------------------
create table public.contacts (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  company_id      uuid,
  first_name      text not null default '' check (char_length(first_name) <= 100),
  last_name       text not null check (char_length(last_name) between 1 and 100),
  job_title       text check (job_title is null or char_length(job_title) <= 150),
  department      text check (department is null or char_length(department) <= 120),
  linkedin_url    text check (linkedin_url is null or linkedin_url ~ '^https://([a-z]{2,3}\.)?linkedin\.com/'),
  status          public.prospect_status not null default 'new',
  owner_id        uuid,
  next_action     text check (next_action is null or char_length(next_action) <= 300),
  next_action_at  date,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, org_id),
  foreign key (company_id, org_id) references public.companies(id, org_id) on delete set null (company_id),
  foreign key (org_id, owner_id) references public.organization_members(org_id, user_id) on delete set null (owner_id)
);
create index contacts_org_status_idx on public.contacts(org_id, status);
create index contacts_company_idx on public.contacts(company_id);
create index contacts_org_name_idx on public.contacts(org_id, lower(last_name), lower(first_name));

-- ---------------------------------------------------------------------
-- Adresses e-mail d'un contact (plusieurs, avec provenance)
-- ---------------------------------------------------------------------
create table public.contact_emails (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null,
  contact_id          uuid not null,
  email               extensions.citext not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  is_primary          boolean not null default false,
  verification_status public.verification_status not null default 'unverified',
  source              text not null default 'Saisie manuelle' check (char_length(source) <= 120),
  source_url          text check (source_url is null or char_length(source_url) <= 1000),
  collected_at        timestamptz not null default now(),
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete cascade,
  unique (contact_id, email)
);
create unique index contact_emails_one_primary_uidx on public.contact_emails(contact_id) where is_primary;
create index contact_emails_org_email_idx on public.contact_emails(org_id, email);

-- ---------------------------------------------------------------------
-- Numéros de téléphone professionnels d'un contact
-- ---------------------------------------------------------------------
create table public.contact_phones (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null,
  contact_id          uuid not null,
  phone               text not null check (phone ~ '^\+?[0-9]{6,15}$'),
  kind                public.phone_kind not null default 'direct',
  is_primary          boolean not null default false,
  verification_status public.verification_status not null default 'unverified',
  source              text not null default 'Saisie manuelle' check (char_length(source) <= 120),
  source_url          text check (source_url is null or char_length(source_url) <= 1000),
  collected_at        timestamptz not null default now(),
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete cascade,
  unique (contact_id, phone)
);
create unique index contact_phones_one_primary_uidx on public.contact_phones(contact_id) where is_primary;
create index contact_phones_org_phone_idx on public.contact_phones(org_id, phone);

-- ---------------------------------------------------------------------
-- Notes, comptes rendus d'appel / de rendez-vous, changements de statut
-- ---------------------------------------------------------------------
create table public.notes (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  company_id  uuid,
  contact_id  uuid,
  kind        public.note_kind not null default 'note',
  body        text not null check (char_length(body) between 1 and 10000),
  occurred_at timestamptz not null default now(),
  author_id   uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  foreign key (company_id, org_id) references public.companies(id, org_id) on delete cascade,
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete cascade,
  check (company_id is not null or contact_id is not null)
);
create index notes_contact_idx on public.notes(contact_id, occurred_at desc);
create index notes_company_idx on public.notes(company_id, occurred_at desc);

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
create trigger companies_touch before update on public.companies
  for each row execute function public.touch_updated_at();
create trigger contacts_touch before update on public.contacts
  for each row execute function public.touch_updated_at();

-- Les champs de traçabilité ne peuvent pas être falsifiés depuis le navigateur.
create or replace function public.set_created_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.created_by := (select auth.uid());
  end if;
  return new;
end $$;
create trigger companies_created_by before insert on public.companies
  for each row execute function public.set_created_by();
create trigger contacts_created_by before insert on public.contacts
  for each row execute function public.set_created_by();
create trigger contact_emails_created_by before insert on public.contact_emails
  for each row execute function public.set_created_by();
create trigger contact_phones_created_by before insert on public.contact_phones
  for each row execute function public.set_created_by();

create or replace function public.set_note_author() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.author_id := (select auth.uid());
  end if;
  return new;
end $$;
create trigger notes_author before insert on public.notes
  for each row execute function public.set_note_author();

-- Chaque note met à jour la « dernière interaction » de l'entreprise concernée.
create or replace function public.bump_last_interaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid := new.company_id;
begin
  if v_company is null and new.contact_id is not null then
    select company_id into v_company from public.contacts where id = new.contact_id;
  end if;
  if v_company is not null then
    update public.companies
      set last_interaction_at = greatest(coalesce(last_interaction_at, new.occurred_at), new.occurred_at)
      where id = v_company;
  end if;
  return new;
end $$;
create trigger notes_bump_interaction after insert on public.notes
  for each row execute function public.bump_last_interaction();

-- Un changement de statut d'un contact est automatiquement inscrit dans sa timeline.
create or replace function public.log_status_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.notes (org_id, contact_id, kind, body, author_id)
    values (new.org_id, new.id, 'status_change', old.status::text || '→' || new.status::text, (select auth.uid()));
  end if;
  return new;
end $$;
create trigger contacts_status_change after update of status on public.contacts
  for each row execute function public.log_status_change();

-- ---------------------------------------------------------------------
-- Row Level Security
-- Tous les membres actifs voient et enrichissent le CRM de leur entreprise ;
-- la suppression est réservée aux administrateurs et responsables.
-- ---------------------------------------------------------------------
alter table public.companies      enable row level security;
alter table public.contacts       enable row level security;
alter table public.contact_emails enable row level security;
alter table public.contact_phones enable row level security;
alter table public.notes          enable row level security;

revoke all on public.companies, public.contacts, public.contact_emails, public.contact_phones, public.notes from anon;

grant all on public.companies, public.contacts, public.contact_emails, public.contact_phones, public.notes to service_role;
grant select, insert, update, delete on public.companies, public.contacts, public.contact_emails, public.contact_phones to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
-- created_by / author_id / org_id ne sont jamais modifiables après création
revoke update (org_id, created_by, created_at) on public.companies from authenticated;
revoke update (org_id, created_by, created_at) on public.contacts from authenticated;

do $$
declare t text;
begin
  foreach t in array array['companies', 'contacts', 'contact_emails', 'contact_phones'] loop
    execute format('create policy "%1$s_select" on public.%1$I for select to authenticated using (public.is_org_member(org_id))', t);
    execute format('create policy "%1$s_insert" on public.%1$I for insert to authenticated with check (public.is_org_member(org_id))', t);
    execute format('create policy "%1$s_update" on public.%1$I for update to authenticated using (public.is_org_member(org_id)) with check (public.is_org_member(org_id))', t);
    execute format($p$create policy "%1$s_delete" on public.%1$I for delete to authenticated using (public.has_org_role(org_id, array['admin','manager']::public.member_role[]))$p$, t);
  end loop;
end $$;

-- E-mails et téléphones : un commercial peut retirer une coordonnée qu'il a lui-même ajoutée.
create policy "contact_emails_delete_own" on public.contact_emails for delete to authenticated
  using (public.is_org_member(org_id) and created_by = (select auth.uid()));
create policy "contact_phones_delete_own" on public.contact_phones for delete to authenticated
  using (public.is_org_member(org_id) and created_by = (select auth.uid()));

-- Notes : lecture par l'entreprise ; modification/suppression par l'auteur ou un responsable.
-- Les changements de statut (system) ne sont jamais modifiables.
create policy "notes_select" on public.notes for select to authenticated using (public.is_org_member(org_id));
create policy "notes_insert" on public.notes for insert to authenticated
  with check (public.is_org_member(org_id) and kind <> 'status_change');
create policy "notes_update" on public.notes for update to authenticated
  using (kind <> 'status_change' and (author_id = (select auth.uid()) or public.has_org_role(org_id, array['admin','manager']::public.member_role[])))
  with check (kind <> 'status_change' and public.is_org_member(org_id));
create policy "notes_delete" on public.notes for delete to authenticated
  using (kind <> 'status_change' and (author_id = (select auth.uid()) or public.has_org_role(org_id, array['admin','manager']::public.member_role[])));

-- Colonnes modifiables : la provenance, l'auteur et le rattachement ne changent jamais.
revoke update on public.contact_emails, public.contact_phones, public.notes from authenticated;
grant update (is_primary, verification_status) on public.contact_emails to authenticated;
grant update (is_primary, verification_status, kind) on public.contact_phones to authenticated;
grant update (body, occurred_at) on public.notes to authenticated;

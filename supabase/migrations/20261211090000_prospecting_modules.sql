-- =====================================================================
-- PROSPECT FLOW — Migration 4 : intégrations, recherche de contacts,
-- modèles d'e-mails, pièces jointes, agenda, e-mails, campagnes.
--
-- À exécuter UNE fois (Supabase > SQL Editor), après 20261210090000_crm.sql.
-- =====================================================================

-- Les e-mails envoyés apparaissent dans l'historique des échanges.
alter type public.note_kind add value if not exists 'email';

-- ---------------------------------------------------------------------
-- Intégrations (clés API des fournisseurs)
-- La clé est chiffrée par le serveur (AES-256-GCM) AVANT d'être stockée.
-- Aucune politique n'est accordée aux utilisateurs : seul le serveur
-- (service_role) lit cette table, jamais le navigateur.
-- ---------------------------------------------------------------------
create table public.integrations (
  org_id          uuid not null references public.organizations(id) on delete cascade,
  provider        text not null check (provider in ('hunter', 'contactout', 'brave')),
  secret          text not null,
  key_hint        text not null check (char_length(key_hint) <= 12),
  status          text not null default 'untested' check (status in ('untested', 'ok', 'error')),
  status_message  text check (status_message is null or char_length(status_message) <= 500),
  meta            jsonb not null default '{}',
  last_checked_at timestamptz,
  configured_by   uuid references public.profiles(id) on delete set null,
  updated_at      timestamptz not null default now(),
  primary key (org_id, provider)
);
alter table public.integrations enable row level security;
revoke all on public.integrations from anon, authenticated;
grant all on public.integrations to service_role;

-- ---------------------------------------------------------------------
-- Recherches de contacts et leurs résultats
-- ---------------------------------------------------------------------
create table public.search_runs (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  created_by   uuid references public.profiles(id) on delete set null,
  mode         text not null check (mode in ('company', 'person', 'verify', 'enrich_contact')),
  label        text not null check (char_length(label) between 1 and 300),
  params       jsonb not null default '{}',
  providers    text[] not null default '{}',
  errors       jsonb not null default '{}',
  result_count integer not null default 0,
  company_id   uuid,
  contact_id   uuid,
  created_at   timestamptz not null default now(),
  unique (id, org_id),
  foreign key (company_id, org_id) references public.companies(id, org_id) on delete set null (company_id),
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete set null (contact_id)
);
create index search_runs_org_idx on public.search_runs(org_id, created_at desc);

create table public.search_results (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null,
  run_id              uuid not null,
  kind                text not null check (kind in ('email', 'phone', 'profile')),
  value               text check (value is null or char_length(value) <= 1000),
  first_name          text check (first_name is null or char_length(first_name) <= 100),
  last_name           text check (last_name is null or char_length(last_name) <= 100),
  position            text check (position is null or char_length(position) <= 200),
  company_name        text check (company_name is null or char_length(company_name) <= 200),
  domain              text check (domain is null or char_length(domain) <= 200),
  linkedin_url        text check (linkedin_url is null or char_length(linkedin_url) <= 500),
  sources             jsonb not null default '[]',
  verification_status public.verification_status not null default 'unverified',
  confidence          smallint check (confidence is null or confidence between 0 and 100),
  imported_contact_id uuid,
  created_at          timestamptz not null default now(),
  foreign key (run_id, org_id) references public.search_runs(id, org_id) on delete cascade,
  foreign key (imported_contact_id, org_id) references public.contacts(id, org_id) on delete set null (imported_contact_id)
);
create index search_results_run_idx on public.search_results(run_id);

-- ---------------------------------------------------------------------
-- Modèles d'e-mails
-- ---------------------------------------------------------------------
create table public.email_templates (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 150),
  category   text not null default 'first_contact' check (category in ('first_contact', 'follow_up', 'meeting', 'proposal', 'other')),
  subject    text not null check (char_length(subject) between 1 and 300),
  body       text not null check (char_length(body) between 1 and 20000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id)
);
create index email_templates_org_idx on public.email_templates(org_id, name);

-- ---------------------------------------------------------------------
-- Bibliothèque de pièces jointes (fichiers dans Supabase Storage, privés)
-- ---------------------------------------------------------------------
create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 255),
  description  text check (description is null or char_length(description) <= 500),
  storage_path text not null unique check (char_length(storage_path) <= 600),
  mime_type    text not null check (char_length(mime_type) <= 150),
  size_bytes   bigint not null check (size_bytes > 0),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index attachments_org_idx on public.attachments(org_id, created_at desc);

insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 26214400)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Agenda commercial : tâches
-- ---------------------------------------------------------------------
create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 300),
  details     text check (details is null or char_length(details) <= 5000),
  kind        text not null default 'other' check (kind in ('call', 'email', 'meeting', 'follow_up', 'other')),
  due_at      timestamptz,
  contact_id  uuid,
  company_id  uuid,
  assignee_id uuid,
  done_at     timestamptz,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete cascade,
  foreign key (company_id, org_id) references public.companies(id, org_id) on delete cascade,
  foreign key (org_id, assignee_id) references public.organization_members(org_id, user_id) on delete set null (assignee_id)
);
create index tasks_org_due_idx on public.tasks(org_id, done_at, due_at);
create index tasks_contact_idx on public.tasks(contact_id);

-- ---------------------------------------------------------------------
-- Campagnes et destinataires
-- ---------------------------------------------------------------------
create table public.campaigns (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 150),
  description text check (description is null or char_length(description) <= 2000),
  template_id uuid,
  status      text not null default 'draft' check (status in ('draft', 'active', 'paused', 'done')),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, org_id),
  foreign key (template_id, org_id) references public.email_templates(id, org_id) on delete set null (template_id)
);

create table public.campaign_members (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null,
  campaign_id uuid not null,
  contact_id  uuid not null,
  status      text not null default 'pending' check (status in ('pending', 'drafted', 'sent', 'replied', 'excluded')),
  added_at    timestamptz not null default now(),
  foreign key (campaign_id, org_id) references public.campaigns(id, org_id) on delete cascade,
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete cascade,
  unique (campaign_id, contact_id)
);
create index campaign_members_campaign_idx on public.campaign_members(campaign_id, status);

-- ---------------------------------------------------------------------
-- E-mails préparés / envoyés depuis la messagerie de l'utilisateur
-- ---------------------------------------------------------------------
create table public.email_messages (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  contact_id  uuid,
  campaign_id uuid,
  template_id uuid,
  to_email    extensions.citext not null check (to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject     text not null check (char_length(subject) between 1 and 300),
  body        text not null check (char_length(body) between 1 and 20000),
  status      text not null default 'draft' check (status in ('draft', 'sent')),
  sent_at     timestamptz,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (contact_id, org_id) references public.contacts(id, org_id) on delete set null (contact_id),
  foreign key (campaign_id, org_id) references public.campaigns(id, org_id) on delete set null (campaign_id),
  foreign key (template_id, org_id) references public.email_templates(id, org_id) on delete set null (template_id)
);
create index email_messages_org_idx on public.email_messages(org_id, status, created_at desc);
create index email_messages_contact_idx on public.email_messages(contact_id);

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
create trigger email_templates_touch before update on public.email_templates for each row execute function public.touch_updated_at();
create trigger tasks_touch before update on public.tasks for each row execute function public.touch_updated_at();
create trigger campaigns_touch before update on public.campaigns for each row execute function public.touch_updated_at();
create trigger email_messages_touch before update on public.email_messages for each row execute function public.touch_updated_at();

create trigger search_runs_created_by before insert on public.search_runs for each row execute function public.set_created_by();
create trigger email_templates_created_by before insert on public.email_templates for each row execute function public.set_created_by();
create trigger attachments_created_by before insert on public.attachments for each row execute function public.set_created_by();
create trigger tasks_created_by before insert on public.tasks for each row execute function public.set_created_by();
create trigger campaigns_created_by before insert on public.campaigns for each row execute function public.set_created_by();
create trigger email_messages_created_by before insert on public.email_messages for each row execute function public.set_created_by();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.search_runs      enable row level security;
alter table public.search_results   enable row level security;
alter table public.email_templates  enable row level security;
alter table public.attachments      enable row level security;
alter table public.tasks            enable row level security;
alter table public.campaigns        enable row level security;
alter table public.campaign_members enable row level security;
alter table public.email_messages   enable row level security;

revoke all on public.search_runs, public.search_results, public.email_templates, public.attachments,
  public.tasks, public.campaigns, public.campaign_members, public.email_messages from anon;
grant all on public.search_runs, public.search_results, public.email_templates, public.attachments,
  public.tasks, public.campaigns, public.campaign_members, public.email_messages to service_role;
grant select, insert, update, delete on public.search_runs, public.search_results, public.email_templates, public.attachments,
  public.tasks, public.campaigns, public.campaign_members, public.email_messages to authenticated;

-- Lecture et ajout par tous les membres actifs de l'entreprise.
do $$
declare t text;
begin
  foreach t in array array['search_runs', 'search_results', 'email_templates', 'attachments', 'tasks', 'campaigns', 'campaign_members', 'email_messages'] loop
    execute format('create policy "%1$s_select" on public.%1$I for select to authenticated using (public.is_org_member(org_id))', t);
    execute format('create policy "%1$s_insert" on public.%1$I for insert to authenticated with check (public.is_org_member(org_id))', t);
  end loop;
end $$;

-- Modification / suppression : l'auteur, ou un administrateur / responsable.
do $$
declare t text;
begin
  foreach t in array array['search_runs', 'email_templates', 'attachments', 'tasks', 'campaigns', 'email_messages'] loop
    execute format($p$create policy "%1$s_update" on public.%1$I for update to authenticated
      using (public.is_org_member(org_id) and (created_by = (select auth.uid()) or public.has_org_role(org_id, array['admin','manager']::public.member_role[])))
      with check (public.is_org_member(org_id))$p$, t);
    execute format($p$create policy "%1$s_delete" on public.%1$I for delete to authenticated
      using (public.is_org_member(org_id) and (created_by = (select auth.uid()) or public.has_org_role(org_id, array['admin','manager']::public.member_role[])))$p$, t);
  end loop;
end $$;

-- Tâches : la personne assignée peut aussi la cocher ou la modifier.
create policy "tasks_update_assignee" on public.tasks for update to authenticated
  using (public.is_org_member(org_id) and assignee_id = (select auth.uid()))
  with check (public.is_org_member(org_id));

-- Résultats de recherche et destinataires de campagne : suivis par toute l'équipe.
create policy "search_results_update" on public.search_results for update to authenticated
  using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
create policy "campaign_members_update" on public.campaign_members for update to authenticated
  using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
create policy "campaign_members_delete" on public.campaign_members for delete to authenticated
  using (public.is_org_member(org_id));

-- Colonnes de traçabilité non modifiables.
revoke update (org_id, created_by, created_at) on public.search_runs, public.email_templates, public.attachments,
  public.tasks, public.campaigns, public.email_messages from authenticated;
revoke update on public.search_results from authenticated;
grant update (imported_contact_id) on public.search_results to authenticated;
revoke update on public.campaign_members from authenticated;
grant update (status) on public.campaign_members to authenticated;
revoke update on public.attachments from authenticated;
grant update (name, description) on public.attachments to authenticated;

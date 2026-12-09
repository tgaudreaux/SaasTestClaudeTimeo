-- PROSPECT FLOW — Diagnostic des comptes (lecture seule)
select
  u.email,
  u.email_confirmed_at is not null                                   as email_confirme,
  p.id is not null                                                   as profil_existe,
  o.name                                                             as entreprise,
  m.role,
  m.status,
  has_table_privilege('authenticated', 'public.organization_members', 'select') as droits_application,
  has_table_privilege('service_role', 'public.profiles', 'select')               as droits_serveur
from auth.users u
left join public.profiles p on p.id = u.id
left join public.organization_members m on m.user_id = u.id
left join public.organizations o on o.id = m.org_id
order by u.created_at;

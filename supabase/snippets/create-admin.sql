-- =====================================================================
-- PROSPECT FLOW — Rattacher un compte à l'entreprise en tant qu'administrateur
-- À exécuter dans Supabase > SQL Editor, APRÈS avoir créé l'utilisateur dans
-- Authentication > Users > Add user > Create new user (cocher "Auto Confirm User").
-- Remplacez uniquement l'adresse e-mail et, si vous voulez, le nom de l'entreprise.
-- =====================================================================
do $$
declare
  v_email    text := 'votre.adresse@exemple.fr';   -- ← l'adresse utilisée dans Authentication > Users
  v_org_name text := 'Entreprise Démo';            -- ← le nom de votre entreprise
  v_user uuid;
  v_org  uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(v_email);
  if v_user is null then
    raise exception 'Aucun utilisateur avec l''adresse %. Créez-le d''abord dans Authentication > Users.', v_email;
  end if;

  -- Profil et préférences (au cas où le compte aurait été créé avant les tables)
  insert into public.profiles (id, email, full_name) values (v_user, lower(v_email), 'Administrateur')
    on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (v_user) on conflict (user_id) do nothing;

  insert into public.organizations (name, slug) values (v_org_name, 'entreprise-demo')
    on conflict (slug) do update set name = excluded.name
    returning id into v_org;

  insert into public.organization_members (org_id, user_id, role, status)
    values (v_org, v_user, 'admin', 'active')
    on conflict (org_id, user_id) do update set role = 'admin', status = 'active';

  update public.profiles
    set default_org_id = v_org,
        must_change_password = true,
        full_name = coalesce(nullif(full_name, ''), 'Administrateur')
    where id = v_user;

  insert into public.audit_logs (org_id, user_id, action, entity, entity_id)
    values (v_org, v_user, 'setup.admin_password_issued', 'user', v_user::text);
end $$;

-- Vérification : doit afficher une ligne avec le rôle "admin"
select o.name as entreprise, p.email, m.role, m.status, p.must_change_password
from public.organization_members m
join public.organizations o on o.id = m.org_id
join public.profiles p on p.id = m.user_id
where m.role = 'admin';

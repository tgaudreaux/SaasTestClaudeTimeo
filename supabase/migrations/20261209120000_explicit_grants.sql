-- =====================================================================
-- PROSPECT FLOW — Migration 2 : droits explicites sur les tables
-- Certains projets Supabase récents n'ouvrent pas automatiquement les
-- nouvelles tables à l'application. On donne donc les droits explicitement.
-- La sécurité reste assurée par les politiques RLS de la migration 1.
-- =====================================================================
grant usage on schema public to authenticated, service_role;

-- Serveur (clé secrète) : accès complet, utilisé après vérification des droits dans le code.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Utilisateurs connectés : uniquement ce que les politiques RLS autorisent.
grant select, update on public.organizations to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.organization_members to authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;
grant select on public.audit_logs to authenticated;

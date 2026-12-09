import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2, CalendarCheck, CheckCircle2, Circle, Handshake, Mail, MailCheck,
  MessageSquareReply, Repeat, Sparkles, Target, Users,
} from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { timeMarks } from "@/lib/time";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { ROLE_LABELS, type MemberRole } from "@/lib/auth/roles";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/crm/badges";
import { PROSPECT_STATUSES, STATUS_LABELS, type ProspectStatus } from "@/lib/crm/constants";

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export const metadata: Metadata = { title: "Tableau de bord" };

// Indicateurs commerciaux : « value » est calculé à partir des données réelles ;
// sans valeur, l'indicateur attend la mise en service de son module.
type Kpi = { key: string; label: string; icon: typeof Users; module: string; hint?: string };
const kpis: Kpi[] = [
  { key: "prospects", label: "Prospects", icon: Users, module: "CRM", hint: "Contacts enregistrés" },
  { key: "newCompanies", label: "Nouvelles entreprises", icon: Building2, module: "CRM", hint: "Ajoutées ces 30 derniers jours" },
  { key: "enriched", label: "Contacts enrichis", icon: Sparkles, module: "Recherche", hint: "Avec une adresse issue de la recherche" },
  { key: "verified", label: "E-mails vérifiés", icon: MailCheck, module: "CRM", hint: "Adresses au statut « Vérifié »" },
  { key: "sent", label: "E-mails envoyés", icon: Mail, module: "E-mails", hint: "Envois confirmés, 30 derniers jours" },
  { key: "replies", label: "Réponses reçues", icon: MessageSquareReply, module: "E-mails", hint: "Destinataires de campagne ayant répondu" },
  { key: "followups", label: "Relances programmées", icon: Repeat, module: "Agenda", hint: "Tâches de relance à faire" },
  { key: "meetings", label: "Rendez-vous", icon: CalendarCheck, module: "CRM", hint: "Comptes rendus de rendez-vous" },
  { key: "opportunities", label: "Opportunités", icon: Target, module: "Pipeline" },
  { key: "won", label: "Clients convertis", icon: Handshake, module: "CRM", hint: "Contacts au statut « Client gagné »" },
];

const ACTION_LABELS: Record<string, string> = {
  "auth.login": "Connexion",
  "auth.logout": "Déconnexion",
  "auth.password_changed": "Mot de passe modifié",
  "setup.admin_password_issued": "Compte administrateur initialisé",
  "setup.run": "Configuration initiale relancée",
  "member.created": "Membre ajouté",
  "member.role_changed": "Rôle modifié",
  "member.disabled": "Membre désactivé",
  "member.enabled": "Membre réactivé",
  "member.password_reset": "Mot de passe provisoire régénéré",
  "company.deleted": "Entreprise supprimée",
  "contact.deleted": "Contact supprimé",
  "integration.updated": "Clé d'intégration enregistrée",
  "integration.removed": "Clé d'intégration retirée",
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const supabase = await createClient();
  const canSeeActivity = ctx.role === "admin" || ctx.role === "manager";

  const [{ data: members }, activity] = await Promise.all([
    supabase
      .from("organization_members")
      .select("role, status, profiles!organization_members_user_id_fkey(full_name, email)")
      .eq("org_id", ctx.org.id)
      .order("created_at"),
    canSeeActivity
      ? supabase
          .from("audit_logs")
          .select("id, action, created_at, profiles(full_name, email)")
          .eq("org_id", ctx.org.id)
          .order("created_at", { ascending: false })
          .limit(8)
      : Promise.resolve({ data: null }),
  ]);

  // Indicateurs calculés à partir des données réelles du CRM (filtrées par RLS).
  const { since, today } = await timeMarks(30);
  const head = { count: "exact" as const, head: true };
  const [prospects, newCompanies, verified, meetings, won, statusRows, myActions, enrichedRows, sentCount, replies, followups, integrations] = await Promise.all([
    supabase.from("contacts").select("id", head).eq("org_id", ctx.org.id),
    supabase.from("companies").select("id", head).eq("org_id", ctx.org.id).gte("created_at", since),
    supabase.from("contact_emails").select("id", head).eq("org_id", ctx.org.id).eq("verification_status", "verified"),
    supabase.from("notes").select("id", head).eq("org_id", ctx.org.id).eq("kind", "meeting"),
    supabase.from("contacts").select("id", head).eq("org_id", ctx.org.id).eq("status", "won"),
    supabase.from("contacts").select("status").eq("org_id", ctx.org.id).limit(10000),
    supabase
      .from("contacts")
      .select("id, first_name, last_name, status, next_action, next_action_at, companies(name)")
      .eq("org_id", ctx.org.id)
      .eq("owner_id", ctx.user.id)
      .not("next_action", "is", null)
      .order("next_action_at", { ascending: true, nullsFirst: false })
      .limit(6),
    supabase.from("contact_emails").select("contact_id").eq("org_id", ctx.org.id).or("source.ilike.%Hunter%,source.ilike.%ContactOut%,source.ilike.%Recherche web%").limit(10000),
    supabase.from("email_messages").select("id", head).eq("org_id", ctx.org.id).eq("status", "sent").gte("sent_at", since),
    supabase.from("campaign_members").select("id", head).eq("org_id", ctx.org.id).eq("status", "replied"),
    supabase.from("tasks").select("id", head).eq("org_id", ctx.org.id).eq("kind", "follow_up").is("done_at", null),
    getIntegrationStatuses(ctx.org.id),
  ]);
  const values: Record<string, number | undefined> = {
    enriched: new Set((enrichedRows.data ?? []).map((r) => r.contact_id)).size,
    sent: sentCount.count ?? 0,
    replies: replies.count ?? 0,
    followups: followups.count ?? 0,
    prospects: prospects.count ?? 0,
    newCompanies: newCompanies.count ?? 0,
    verified: verified.count ?? 0,
    meetings: meetings.count ?? 0,
    won: won.count ?? 0,
  };
  const byStatus = new Map<ProspectStatus, number>();
  for (const r of statusRows.data ?? []) byStatus.set(r.status as ProspectStatus, (byStatus.get(r.status as ProspectStatus) ?? 0) + 1);
  const maxStatus = Math.max(1, ...byStatus.values());
  const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

  const team = (members ?? []).map((m) => ({
    role: m.role as MemberRole,
    status: m.status as string,
    ...(m.profiles as unknown as { full_name: string; email: string }),
  }));
  const activeCount = team.filter((m) => m.status === "active").length;

  const steps = [
    { done: true, label: "Sécuriser votre compte", hint: "Mot de passe personnel défini" },
    {
      done: activeCount > 1,
      label: "Inviter votre équipe",
      hint: `${activeCount} membre${activeCount > 1 ? "s" : ""} actif${activeCount > 1 ? "s" : ""}`,
      href: ctx.role === "admin" ? "/settings/members" : undefined,
    },
    {
      done: integrations.hunter.configured || integrations.contactout.configured || integrations.brave.configured,
      label: "Connecter Hunter.io, ContactOut ou la recherche web",
      hint: (["hunter", "contactout", "brave"] as const).filter((p) => integrations[p].configured).length + " fournisseur(s) connecté(s) sur 3",
      href: "/settings/integrations",
    },
    { done: false, label: "Connecter votre messagerie", hint: "Gmail ou Microsoft 365 — prochaine étape (en attendant : E-mails → « Ouvrir dans ma messagerie »)" },
  ];
  const firstName = ctx.profile.fullName.split(" ")[0];

  return (
    <div className="space-y-8">
      {sp.notice === "password_changed" && <Alert tone="success">Votre mot de passe a bien été enregistré.</Alert>}
      {sp.error === "forbidden" && <Alert tone="error">Cette page est réservée aux administrateurs.</Alert>}

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Bonjour{firstName ? ` ${firstName}` : ""} 👋</h1>
        <p className="mt-1 text-sm text-muted">Voici l&apos;activité de {ctx.org.name}.</p>
      </div>

      <section aria-labelledby="kpi-title">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="kpi-title" className="text-sm font-semibold text-ink">Indicateurs commerciaux</h2>
          <p className="text-xs text-muted">Calculés à partir de vos données ; les autres s&apos;activeront avec leur module</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kpis.map(({ key, label, icon: Icon, module, hint }) => {
            const value = values[key];
            return (
              <div key={key} className="pf-card p-4">
                <div className="flex items-center justify-between text-muted">
                  <span className="text-xs font-medium">{label}</span>
                  <Icon size={16} />
                </div>
                {value === undefined ? (
                  <>
                    <p className="mt-3 text-2xl font-semibold text-muted/50" aria-label="Pas encore de données">—</p>
                    <p className="mt-1 text-[11px] text-muted">Module {module} à venir</p>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-2xl font-semibold tabular-nums">{value.toLocaleString("fr-FR")}</p>
                    <p className="mt-1 text-[11px] text-muted">{hint}</p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="pf-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Mes prochaines actions</h2>
            <Link href="/contacts?owner=me" className="text-xs font-medium text-primary hover:underline">Mes contacts</Link>
          </div>
          {myActions.data?.length ? (
            <ul className="mt-4 divide-y divide-line">
              {myActions.data.map((a) => {
                const late = a.next_action_at && a.next_action_at < today;
                const company = a.companies as unknown as { name: string } | null;
                return (
                  <li key={a.id} className="flex items-center gap-3 py-2.5">
                    <span className={`w-14 shrink-0 text-xs font-medium ${late ? "text-danger" : "text-muted"}`}>
                      {a.next_action_at ? dayFmt.format(new Date(a.next_action_at)) : "—"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{a.next_action}</p>
                      <Link href={`/contacts/${a.id}`} className="text-xs text-muted hover:text-primary">
                        {a.first_name} {a.last_name}{company ? ` · ${company.name}` : ""}
                      </Link>
                    </div>
                    <StatusBadge status={a.status as ProspectStatus} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Aucune action planifiée. Renseignez une « prochaine action » sur vos fiches contacts.</p>
          )}
        </section>

        <section className="pf-card p-6">
          <h2 className="text-sm font-semibold">Répartition des prospects par statut</h2>
          {byStatus.size ? (
            <ul className="mt-4 space-y-2">
              {PROSPECT_STATUSES.filter((st) => byStatus.has(st)).map((st) => (
                <li key={st}>
                  <Link href={`/contacts?status=${st}`} className="group grid grid-cols-[150px_1fr_32px] items-center gap-3 text-xs">
                    <span className="truncate text-muted group-hover:text-ink">{STATUS_LABELS[st]}</span>
                    <span className="h-2 rounded-full bg-surface-2">
                      <span className="block h-2 rounded-full bg-primary" style={{ width: `${(byStatus.get(st)! / maxStatus) * 100}%` }} />
                    </span>
                    <span className="text-right font-medium tabular-nums">{byStatus.get(st)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Aucun prospect pour le moment. <Link href="/contacts/new" className="text-primary hover:underline">Ajouter un contact</Link></p>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="pf-card p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold">Mise en route</h2>
          <p className="mt-1 text-xs text-muted">Les étapes pour rendre votre espace opérationnel.</p>
          <ol className="mt-5 space-y-3">
            {steps.map((s) => (
              <li key={s.label} className="flex items-center gap-3 rounded-lg border border-line px-4 py-3">
                {s.done ? <CheckCircle2 size={20} className="text-success" /> : <Circle size={20} className="text-muted/50" />}
                <div className="flex-1">
                  <p className={`text-sm font-medium ${s.done ? "text-muted line-through decoration-muted/40" : ""}`}>{s.label}</p>
                  <p className="text-xs text-muted">{s.hint}</p>
                </div>
                {s.href && !s.done && (
                  <Link href={s.href} className="pf-btn-secondary px-3 py-1.5 text-xs">
                    Ouvrir
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="pf-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Équipe</h2>
            {ctx.role === "admin" && (
              <Link href="/settings/members" className="text-xs font-medium text-primary hover:underline">Gérer</Link>
            )}
          </div>
          <ul className="mt-4 space-y-3">
            {team.map((m) => (
              <li key={m.email} className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-muted">
                  {(m.full_name || m.email)[0]?.toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.full_name || m.email}</p>
                  <p className="text-xs text-muted">{ROLE_LABELS[m.role]}{m.status !== "active" && " · désactivé"}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {canSeeActivity && (
        <section className="pf-card p-6">
          <h2 className="text-sm font-semibold">Activité récente</h2>
          {activity.data?.length ? (
            <ul className="mt-4 divide-y divide-line">
              {activity.data.map((a) => {
                const who = a.profiles as unknown as { full_name: string; email: string } | null;
                return (
                  <li key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span>
                      <span className="font-medium">{who?.full_name || who?.email || "Système"}</span>
                      <span className="text-muted"> — {ACTION_LABELS[a.action] ?? a.action}</span>
                    </span>
                    <time className="text-xs text-muted">{dateFmt.format(new Date(a.created_at))}</time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Aucune activité enregistrée pour le moment.</p>
          )}
        </section>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2, CalendarCheck, CheckCircle2, Circle, Handshake, Mail, MailCheck,
  MessageSquareReply, Repeat, Sparkles, Target, Users,
} from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS, type MemberRole } from "@/lib/auth/roles";
import { Alert } from "@/components/ui/alert";

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export const metadata: Metadata = { title: "Tableau de bord" };

// Indicateurs commerciaux : ils seront calculés à partir des données réelles
// dès que les modules correspondants (CRM, e-mails, campagnes) seront livrés.
const kpis = [
  { label: "Prospects", icon: Users, module: "CRM" },
  { label: "Nouvelles entreprises", icon: Building2, module: "CRM" },
  { label: "Contacts enrichis", icon: Sparkles, module: "Recherche" },
  { label: "E-mails vérifiés", icon: MailCheck, module: "Recherche" },
  { label: "E-mails envoyés", icon: Mail, module: "E-mails" },
  { label: "Réponses reçues", icon: MessageSquareReply, module: "E-mails" },
  { label: "Relances programmées", icon: Repeat, module: "Relances" },
  { label: "Rendez-vous", icon: CalendarCheck, module: "Suivi" },
  { label: "Opportunités", icon: Target, module: "Pipeline" },
  { label: "Clients convertis", icon: Handshake, module: "Pipeline" },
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
    { done: false, label: "Connecter Hunter.io et ContactOut", hint: "Disponible avec le module Intégrations" },
    { done: false, label: "Connecter votre messagerie", hint: "Gmail ou Microsoft 365 — module E-mails" },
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
          <p className="text-xs text-muted">Alimentés automatiquement par chaque module dès sa mise en service</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kpis.map(({ label, icon: Icon, module }) => (
            <div key={label} className="pf-card p-4">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-medium">{label}</span>
                <Icon size={16} />
              </div>
              <p className="mt-3 text-2xl font-semibold text-muted/50" aria-label="Pas encore de données">—</p>
              <p className="mt-1 text-[11px] text-muted">Module {module} à venir</p>
            </div>
          ))}
        </div>
      </section>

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

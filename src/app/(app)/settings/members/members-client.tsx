"use client";

import { useActionState, useState, useTransition } from "react";
import { Copy, KeyRound, Loader2, UserPlus, X } from "lucide-react";
import { changeRole, createMember, resetMemberPassword, setMemberStatus, type MemberState } from "./actions";
import { ROLE_LABELS, ROLES, type MemberRole } from "@/lib/auth/roles";
import { Alert } from "@/components/ui/alert";

export type MemberRow = {
  id: string;
  fullName: string;
  email: string;
  role: MemberRole;
  status: "active" | "disabled";
  isSelf: boolean;
  createdAt: string;
};

function SecretBox({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-success/25 bg-success-soft p-4 text-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-success">Mot de passe provisoire pour {email}</p>
          <p className="mt-1 text-xs text-muted">
            Transmettez-le de façon sécurisée. Il ne sera plus affiché ; le membre devra le changer à sa première connexion.
          </p>
        </div>
        <button onClick={onClose} className="text-muted hover:text-ink" aria-label="Fermer"><X size={16} /></button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <code className="rounded-md bg-surface px-3 py-1.5 font-mono text-[13px] text-ink ring-1 ring-line">{password}</code>
        <button
          type="button"
          className="pf-btn-secondary px-2.5 py-1.5 text-xs"
          onClick={async () => {
            await navigator.clipboard.writeText(password);
            setCopied(true);
          }}
        >
          <Copy size={14} /> {copied ? "Copié" : "Copier"}
        </button>
      </div>
    </div>
  );
}

export function MembersClient({ rows }: { rows: MemberRow[] }) {
  const [state, action, pending] = useActionState<MemberState, FormData>(createMember, undefined);
  const [showForm, setShowForm] = useState(false);
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const [dismissed, setDismissed] = useState<object | null>(null);

  const created = state?.created && state.created !== dismissed ? state.created : null;
  const shownSecret = secret ?? created;

  const run = (fn: () => Promise<{ error?: string; password?: string }>, email?: string) =>
    startTransition(async () => {
      setRowError(null);
      const res = await fn();
      if (res.error) setRowError(res.error);
      if (res.password && email) setSecret({ email, password: res.password });
    });

  return (
    <div className="space-y-5">
      {shownSecret && <SecretBox {...shownSecret} onClose={() => { setSecret(null); setDismissed(state?.created ?? null); setShowForm(false); }} />}
      {rowError && <Alert tone="error">{rowError}</Alert>}

      <div className="flex justify-end">
        <button className="pf-btn-primary" onClick={() => setShowForm((v) => !v)}>
          <UserPlus size={16} /> Ajouter un membre
        </button>
      </div>

      {showForm && (
        <form action={action} className="pf-card grid gap-4 p-5 md:grid-cols-[1fr_1fr_220px_auto] md:items-end">
          <div>
            <label className="pf-label" htmlFor="full_name">Nom complet</label>
            <input id="full_name" name="full_name" required className="pf-input" placeholder="Camille Martin" />
          </div>
          <div>
            <label className="pf-label" htmlFor="m-email">Adresse e-mail</label>
            <input id="m-email" name="email" type="email" required className="pf-input" placeholder="camille@entreprise.fr" />
          </div>
          <div>
            <label className="pf-label" htmlFor="role">Rôle</label>
            <select id="role" name="role" defaultValue="sales" className="pf-input">
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <button type="submit" disabled={pending} className="pf-btn-primary">
            {pending && <Loader2 size={16} className="animate-spin" />} Créer le compte
          </button>
          {state?.error && <div className="md:col-span-4"><Alert tone="error">{state.error}</Alert></div>}
        </form>
      )}

      <div className="pf-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-5 py-3 font-medium">Membre</th>
              <th className="px-5 py-3 font-medium">Rôle</th>
              <th className="px-5 py-3 font-medium">Statut</th>
              <th className="px-5 py-3 font-medium">Ajouté le</th>
              <th className="px-5 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((m) => (
              <tr key={m.id} className={busy ? "opacity-70" : ""}>
                <td className="px-5 py-3.5">
                  <p className="font-medium">{m.fullName || "—"} {m.isSelf && <span className="text-xs font-normal text-muted">(vous)</span>}</p>
                  <p className="text-xs text-muted">{m.email}</p>
                </td>
                <td className="px-5 py-3.5">
                  {m.isSelf ? (
                    ROLE_LABELS[m.role]
                  ) : (
                    <select
                      aria-label={`Rôle de ${m.email}`}
                      value={m.role}
                      disabled={busy}
                      onChange={(e) => run(() => changeRole(m.id, e.target.value))}
                      className="rounded-md border border-line bg-surface px-2 py-1 text-sm"
                    >
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${m.status === "active" ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`}>
                    {m.status === "active" ? "Actif" : "Désactivé"}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-muted">{m.createdAt}</td>
                <td className="px-5 py-3.5 text-right">
                  {!m.isSelf && (
                    <div className="inline-flex gap-2">
                      <button
                        className="pf-btn-secondary px-2.5 py-1.5 text-xs"
                        disabled={busy}
                        onClick={() => {
                          if (confirm(`Générer un nouveau mot de passe provisoire pour ${m.email} ?`)) run(() => resetMemberPassword(m.id), m.email);
                        }}
                      >
                        <KeyRound size={14} /> Mot de passe
                      </button>
                      <button
                        className="pf-btn-secondary px-2.5 py-1.5 text-xs"
                        disabled={busy}
                        onClick={() => {
                          const activate = m.status !== "active";
                          if (activate || confirm(`Désactiver ${m.email} ? Il ne pourra plus se connecter.`)) run(() => setMemberStatus(m.id, activate));
                        }}
                      >
                        {m.status === "active" ? "Désactiver" : "Réactiver"}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

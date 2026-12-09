"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ExternalLink, Loader2, Mail, Phone, UserPlus, UserRound } from "lucide-react";
import { importOne, importResults } from "@/app/(app)/search-actions";
import type { BatchResult } from "@/lib/search/limits";
import type { VerificationStatus } from "@/lib/crm/constants";
import { formatPhone } from "@/lib/crm/normalize";
import { VerificationBadge } from "@/components/crm/badges";
import { Alert } from "@/components/ui/alert";

export type ResultView = {
  id: string;
  kind: "email" | "phone" | "profile";
  value: string;
  name: string | null;
  position: string | null;
  company: string | null;
  linkedinUrl: string | null;
  sources: { provider: string; label: string; url?: string | null }[];
  verification: VerificationStatus;
  confidence: number | null;
  contactId: string | null; // déjà dans le CRM / ajouté
};

const KIND_ICON = { email: Mail, phone: Phone, profile: UserRound };

export function ResultsTable({ runId, rows, attachTo }: { runId: string; rows: ResultView[]; attachTo: string | null }) {
  const [state, action, pending] = useActionState<BatchResult | undefined, FormData>(importResults.bind(null, runId), undefined);
  const [one, setOne] = useState<BatchResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const importable = rows.filter((r) => !r.contactId);
  const feedback = one ?? state;

  return (
    <form action={action} className="space-y-3">
      {feedback?.error && <Alert tone="error">{feedback.error}</Alert>}
      {feedback?.summary && <Alert tone="success">{feedback.summary}</Alert>}
      {importable.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              onChange={(e) => document.querySelectorAll<HTMLInputElement>('input[name="ids"]').forEach((c) => (c.checked = e.target.checked))}
            />
            Tout sélectionner
          </label>
          <button disabled={pending} className="pf-btn-primary py-2">
            {pending ? <><Loader2 size={15} className="animate-spin" /> Ajout…</> : <><UserPlus size={15} /> {attachTo ? "Ajouter la sélection à la fiche" : "Ajouter la sélection au CRM"}</>}
          </button>
        </div>
      )}
      <div className="pf-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <th className="w-10 px-4 py-3"><span className="sr-only">Sélection</span></th>
              <th className="px-4 py-3 font-medium">Coordonnée</th>
              <th className="px-4 py-3 font-medium">Personne</th>
              <th className="px-4 py-3 font-medium">Sources</th>
              <th className="px-4 py-3 font-medium">Vérification</th>
              <th className="px-4 py-3 font-medium">Confiance</th>
              <th className="px-4 py-3 font-medium"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const Icon = KIND_ICON[r.kind];
              return (
                <tr key={r.id} className="align-top hover:bg-surface-2/60">
                  <td className="px-4 py-3">
                    {!r.contactId && <input type="checkbox" name="ids" value={r.id} aria-label={`Sélectionner ${r.value}`} />}
                  </td>
                  <td className="px-4 py-3">
                    <p className="flex items-center gap-2 font-medium">
                      <Icon size={14} className="shrink-0 text-muted" />
                      {r.kind === "profile" ? (
                        <a href={r.value} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Profil LinkedIn</a>
                      ) : r.kind === "phone" ? formatPhone(r.value) : r.value}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{r.name ?? <span className="text-muted">Titulaire non indiqué</span>}</p>
                    <p className="text-xs text-muted">{[r.position, r.company].filter(Boolean).join(" · ")}</p>
                    {r.linkedinUrl && r.kind !== "profile" && (
                      <a href={r.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">LinkedIn</a>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-0.5 text-xs">
                      {r.sources.map((s, i) => (
                        <li key={i}>
                          {s.url ? (
                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                              {s.label} <ExternalLink size={10} />
                            </a>
                          ) : s.label}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-4 py-3"><VerificationBadge status={r.verification} /></td>
                  <td className="px-4 py-3 tabular-nums text-muted">{r.confidence !== null ? `${r.confidence} %` : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    {r.contactId ? (
                      <Link href={`/contacts/${r.contactId}`} className="whitespace-nowrap text-xs font-medium text-success hover:underline">Dans le CRM →</Link>
                    ) : (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={async () => {
                          setBusy(r.id);
                          setOne(await importOne(runId, r.id));
                          setBusy(null);
                        }}
                        className="pf-btn-secondary whitespace-nowrap px-2.5 py-1.5 text-xs"
                      >
                        {busy === r.id ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />} Ajouter
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </form>
  );
}

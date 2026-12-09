"use client";

import { useActionState, useState, useTransition } from "react";
import { Loader2, Trash2, UserPlus, Wand2 } from "lucide-react";
import { addCampaignMembers, generateDrafts, removeMember, saveCampaign, setMemberStatus } from "@/app/(app)/module-actions";
import type { ActionResult } from "@/lib/crm/form";
import { CAMPAIGN_STATUS_LABELS, CAMPAIGN_STATUSES, MEMBER_STATUS_LABELS, MEMBER_STATUSES } from "@/lib/modules/constants";
import { PROSPECT_STATUSES, STATUS_LABELS } from "@/lib/crm/constants";
import { Alert } from "@/components/ui/alert";

type Option = { id: string; name: string };

export function CampaignForm({ initial, templates }: { initial?: { id: string; name: string; description: string | null; template_id: string | null; status: string }; templates: Option[] }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(saveCampaign, undefined);
  return (
    <form action={action} className="space-y-3">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.ok && <Alert tone="success">Campagne enregistrée.</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="c-name" className="pf-label">Nom *</label><input id="c-name" name="name" required maxLength={150} defaultValue={initial?.name} className="pf-input" placeholder="Ex. : Salon Industrie — janvier" /></div>
        <div>
          <label htmlFor="c-tpl" className="pf-label">Modèle d&apos;e-mail</label>
          <select id="c-tpl" name="template_id" defaultValue={initial?.template_id ?? ""} className="pf-input">
            <option value="">— Aucun —</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div><label htmlFor="c-desc" className="pf-label">Description</label><input id="c-desc" name="description" maxLength={2000} defaultValue={initial?.description ?? ""} className="pf-input" /></div>
        <div>
          <label htmlFor="c-status" className="pf-label">Statut</label>
          <select id="c-status" name="status" defaultValue={initial?.status ?? "draft"} className="pf-input">
            {CAMPAIGN_STATUSES.map((s) => <option key={s} value={s}>{CAMPAIGN_STATUS_LABELS[s]}</option>)}
          </select>
        </div>
      </div>
      <div className="flex justify-end"><button disabled={pending} className="pf-btn-primary py-2">{pending && <Loader2 size={15} className="animate-spin" />} {initial ? "Enregistrer" : "Créer la campagne"}</button></div>
    </form>
  );
}

export function AddMembersForm({ campaignId, members, companies }: { campaignId: string; members: Option[]; companies: Option[] }) {
  const [state, action, pending] = useActionState(addCampaignMembers.bind(null, campaignId), undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.summary && <Alert tone="success">{state.summary}</Alert>}
      <div className="grid gap-3 sm:grid-cols-3">
        <select name="status" defaultValue="" className="pf-input" aria-label="Statut">
          <option value="">Tous les statuts</option>
          {PROSPECT_STATUSES.filter((s) => s !== "do_not_contact").map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select name="owner" defaultValue="" className="pf-input" aria-label="Responsable">
          <option value="">Tous les responsables</option>
          <option value="me">Mes contacts</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select name="company_id" defaultValue="" className="pf-input" aria-label="Entreprise">
          <option value="">Toutes les entreprises</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="with_email" defaultChecked /> Uniquement les contacts ayant une adresse e-mail</label>
        <button disabled={pending} className="pf-btn-secondary py-2">{pending ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />} Ajouter les contacts correspondants</button>
      </div>
      <p className="text-xs text-muted">Les contacts au statut « Ne plus contacter » ne sont jamais ajoutés.</p>
    </form>
  );
}

export function GenerateDraftsButton({ campaignId, pendingCount, hasTemplate }: { campaignId: string; pendingCount: number; hasTemplate: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; summary?: string } | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending || pendingCount === 0 || !hasTemplate}
        title={!hasTemplate ? "Choisissez d'abord un modèle d'e-mail" : undefined}
        onClick={() => start(async () => setResult(await generateDrafts(campaignId)))}
        className="pf-btn-primary py-2"
      >
        {pending ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />} Préparer les brouillons ({pendingCount})
      </button>
      {!hasTemplate && <p className="text-xs text-muted">Choisissez un modèle d&apos;e-mail dans les réglages de la campagne.</p>}
      {result?.error && <Alert tone="error">{result.error}</Alert>}
      {result?.summary && <Alert tone="success">{result.summary}</Alert>}
    </div>
  );
}

export function MemberControls({ id, status, name }: { id: string; status: string; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1">
      {error && <span className="text-xs text-danger">{error}</span>}
      <select
        aria-label={`Statut de ${name}`}
        value={status}
        disabled={pending}
        onChange={(e) => { const v = e.target.value; start(async () => { const r = await setMemberStatus(id, v); if (r.error) setError(r.error); }); }}
        className="rounded-md border border-line bg-surface px-1.5 py-1 text-xs"
      >
        {MEMBER_STATUSES.map((s) => <option key={s} value={s}>{MEMBER_STATUS_LABELS[s]}</option>)}
      </select>
      <button
        type="button"
        aria-label={`Retirer ${name} de la campagne`}
        disabled={pending}
        onClick={() => start(async () => { const r = await removeMember(id); if (r.error) setError(r.error); })}
        className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
      >
        <Trash2 size={14} />
      </button>
    </span>
  );
}

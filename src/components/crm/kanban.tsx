"use client";

import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { updateContactStatus } from "@/app/(app)/crm-actions";
import { PROSPECT_STATUSES, STATUS_LABELS, type ProspectStatus } from "@/lib/crm/constants";
import { Alert } from "@/components/ui/alert";

export type KanbanCard = { id: string; name: string; company: string | null; jobTitle: string | null; status: ProspectStatus };

/** Vue Kanban : glisser une carte vers une autre colonne change le statut commercial. */
export function Kanban({ cards }: { cards: KanbanCard[] }) {
  const [optimistic, move] = useOptimistic(cards, (state, { id, status }: { id: string; status: ProspectStatus }) =>
    state.map((c) => (c.id === id ? { ...c, status } : c)),
  );
  const [, start] = useTransition();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<ProspectStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const board = useRef<HTMLDivElement>(null);

  // Défilement automatique quand on approche une carte du bord du tableau.
  const autoScroll = (clientX: number) => {
    const el = board.current;
    if (!el) return;
    const { left, right } = el.getBoundingClientRect();
    if (clientX > right - 80) el.scrollBy({ left: 24 });
    else if (clientX < left + 80) el.scrollBy({ left: -24 });
  };

  const moveTo = (id: string | null, status: ProspectStatus) => {
    const card = optimistic.find((c) => c.id === id);
    if (!id || !card || card.status === status) return;
    start(async () => {
      move({ id: id!, status });
      const res = await updateContactStatus(id!, status);
      if (res.error) setError(res.error);
    });
  };

  const drop = (status: ProspectStatus) => {
    const id = dragging;
    setDragging(null);
    setOver(null);
    moveTo(id, status);
  };

  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div ref={board} onDragOver={(e) => dragging && autoScroll(e.clientX)} className="flex gap-3 overflow-x-auto pb-4">
        {PROSPECT_STATUSES.map((status) => {
          const items = optimistic.filter((c) => c.status === status);
          return (
            <section
              key={status}
              aria-label={STATUS_LABELS[status]}
              onDragOver={(e) => { e.preventDefault(); setOver(status); }}
              onDragLeave={() => setOver((o) => (o === status ? null : o))}
              onDrop={(e) => { e.preventDefault(); drop(status); }}
              className={`flex w-64 shrink-0 flex-col rounded-xl border p-2 transition ${over === status ? "border-primary bg-primary-soft" : "border-line bg-surface-2/60"}`}
            >
              <h3 className="flex items-center justify-between px-2 py-1.5 text-xs font-semibold text-ink">
                {STATUS_LABELS[status]}
                <span className="rounded-full bg-surface px-1.5 text-[11px] font-medium text-muted ring-1 ring-line">{items.length}</span>
              </h3>
              <ul className="mt-1 min-h-16 space-y-2">
                {items.map((c) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={() => setDragging(c.id)}
                    onDragEnd={() => { setDragging(null); setOver(null); }}
                    className={`cursor-grab rounded-lg border border-line bg-surface p-3 shadow-sm active:cursor-grabbing ${dragging === c.id ? "opacity-50" : ""}`}
                  >
                    <Link href={`/contacts/${c.id}`} className="text-sm font-medium hover:text-primary" draggable={false}>{c.name}</Link>
                    <p className="mt-0.5 truncate text-xs text-muted">{[c.jobTitle, c.company].filter(Boolean).join(" · ") || "—"}</p>
                    <select
                      aria-label={`Déplacer ${c.name} vers`}
                      value=""
                      onChange={(e) => moveTo(c.id, e.target.value as ProspectStatus)}
                      className="mt-2 w-full rounded-md border border-line bg-surface px-1.5 py-1 text-[11px] text-muted"
                    >
                      <option value="" disabled>Déplacer vers…</option>
                      {PROSPECT_STATUSES.filter((st) => st !== c.status).map((st) => (
                        <option key={st} value={st}>{STATUS_LABELS[st]}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-muted">Astuce : faites glisser une carte d&apos;une colonne à l&apos;autre (le tableau défile près des bords) ou utilisez « Déplacer vers… ». Chaque changement est inscrit dans l&apos;historique du contact.</p>
    </div>
  );
}

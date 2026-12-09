"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteTask, toggleTask } from "@/app/(app)/module-actions";
import { TASK_KIND_LABELS, type TaskKind } from "@/lib/modules/constants";

export type TaskView = {
  id: string; title: string; kind: string; dueAt: string | null; done: boolean;
  assignee: string | null; contact: { id: string; name: string } | null;
};

const fmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Liste de tâches : cocher = terminée (mise à jour immédiate, enregistrée en base). */
export function TaskList({ tasks, empty, compact = false }: { tasks: TaskView[]; empty: string; compact?: boolean }) {
  const [items, setDone] = useOptimistic(tasks, (state, { id, done }: { id: string; done: boolean }) => state.map((t) => (t.id === id ? { ...t, done } : t)));
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!items.length) return <p className="text-sm text-muted">{empty}</p>;
  const now = new Date().toISOString();

  return (
    <div>
      {error && <p role="alert" className="mb-2 text-xs text-danger">{error}</p>}
      <ul className="divide-y divide-line">
        {items.map((t) => {
          const late = !t.done && t.dueAt && t.dueAt < now;
          return (
            <li key={t.id} className="flex items-start gap-3 py-2.5">
              <input
                type="checkbox"
                checked={t.done}
                aria-label={`Terminer « ${t.title} »`}
                className="mt-1"
                onChange={(e) => {
                  const done = e.target.checked;
                  start(async () => {
                    setDone({ id: t.id, done });
                    const res = await toggleTask(t.id, done);
                    if (res.error) setError(res.error);
                  });
                }}
              />
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${t.done ? "text-muted line-through" : ""}`}>{t.title}</p>
                <p className="text-xs text-muted">
                  {TASK_KIND_LABELS[t.kind as TaskKind] ?? t.kind}
                  {t.dueAt && <span className={late ? "font-medium text-danger" : ""}> · {late ? "en retard — " : ""}{fmt.format(new Date(t.dueAt))}</span>}
                  {!compact && t.assignee && <> · {t.assignee}</>}
                  {!compact && t.contact && <> · <Link href={`/contacts/${t.contact.id}`} className="hover:text-primary">{t.contact.name}</Link></>}
                </p>
              </div>
              {!compact && (
                <button
                  type="button"
                  aria-label={`Supprimer « ${t.title} »`}
                  onClick={() => { if (confirm("Supprimer cette tâche ?")) start(async () => { const r = await deleteTask(t.id); if (r.error) setError(r.error); }); }}
                  className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

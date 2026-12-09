import { CalendarCheck, FileText, Phone, RefreshCw, Mail } from "lucide-react";
import { NOTE_KIND_LABELS, STATUS_LABELS, type NoteKind, type ProspectStatus } from "@/lib/crm/constants";

export type TimelineItem = {
  id: string;
  kind: NoteKind;
  body: string;
  occurredAt: string;
  author: string | null;
  contact?: { id: string; name: string } | null;
};

const icons = { note: FileText, call: Phone, meeting: CalendarCheck, status_change: RefreshCw, email: Mail };
const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function statusText(body: string) {
  const [from, to] = body.split("→") as [ProspectStatus, ProspectStatus];
  return `${STATUS_LABELS[from] ?? from} → ${STATUS_LABELS[to] ?? to}`;
}

/** Historique chronologique des échanges (notes, appels, rendez-vous, statuts). */
export function Timeline({ items }: { items: TimelineItem[] }) {
  if (!items.length) {
    return <p className="py-6 text-center text-sm text-muted">Aucun échange enregistré pour le moment.</p>;
  }
  return (
    <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line">
      {items.map((n) => {
        const Icon = icons[n.kind];
        return (
          <li key={n.id} className="relative flex gap-3">
            <span className="z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface ring-1 ring-line">
              <Icon size={14} className={n.kind === "status_change" ? "text-muted" : "text-primary"} />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-xs text-muted">
                <span className="font-medium text-ink">{NOTE_KIND_LABELS[n.kind]}</span>
                {n.contact && <> · {n.contact.name}</>} · {fmt.format(new Date(n.occurredAt))}
                {n.author && <> · {n.author}</>}
              </p>
              <p className={`mt-1 whitespace-pre-wrap text-sm ${n.kind === "status_change" ? "text-muted" : ""}`}>
                {n.kind === "status_change" ? statusText(n.body) : n.body}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

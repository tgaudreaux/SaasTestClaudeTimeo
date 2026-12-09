import type { Metadata } from "next";
import Link from "next/link";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import { timeMarks } from "@/lib/time";
import { TaskForm } from "@/components/agenda/task-form";
import { TaskList, type TaskView } from "@/components/agenda/task-list";

export const metadata: Metadata = { title: "Agenda commercial" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const scope = sp.scope === "all" ? "all" : "me";
  const contactId = typeof sp.contact === "string" && /^[0-9a-f-]{36}$/.test(sp.contact) ? sp.contact : null;
  const companyId = typeof sp.company === "string" && /^[0-9a-f-]{36}$/.test(sp.company) ? sp.company : null;
  const { today } = await timeMarks(0);
  const supabase = await createClient();

  let open = supabase
    .from("tasks")
    .select("id, title, kind, due_at, done_at, assignee_id, contact_id, contacts(first_name, last_name)")
    .eq("org_id", ctx.org.id)
    .is("done_at", null)
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(300);
  let done = supabase
    .from("tasks")
    .select("id, title, kind, due_at, done_at, assignee_id, contact_id, contacts(first_name, last_name)")
    .eq("org_id", ctx.org.id)
    .not("done_at", "is", null)
    .order("done_at", { ascending: false })
    .limit(10);
  if (scope === "me") {
    open = open.eq("assignee_id", ctx.user.id);
    done = done.eq("assignee_id", ctx.user.id);
  }

  const [{ data: openRows }, { data: doneRows }, members, linkedContact, linkedCompany, { data: nextActions }] = await Promise.all([
    open, done, getMemberOptions(ctx.org.id),
    contactId ? supabase.from("contacts").select("first_name, last_name").eq("id", contactId).eq("org_id", ctx.org.id).maybeSingle() : Promise.resolve({ data: null }),
    companyId ? supabase.from("companies").select("name").eq("id", companyId).eq("org_id", ctx.org.id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("contacts").select("id, first_name, last_name, next_action, next_action_at").eq("org_id", ctx.org.id).eq("owner_id", ctx.user.id)
      .not("next_action_at", "is", null).order("next_action_at").limit(15),
  ]);
  const names = new Map(members.map((m) => [m.id, m.name]));
  const view = (t: NonNullable<typeof openRows>[number]): TaskView => {
    const c = t.contacts as unknown as { first_name: string; last_name: string } | null;
    return { id: t.id, title: t.title, kind: t.kind, dueAt: t.due_at, done: Boolean(t.done_at), assignee: t.assignee_id ? names.get(t.assignee_id) ?? null : null, contact: c && t.contact_id ? { id: t.contact_id, name: `${c.first_name} ${c.last_name}`.trim() } : null };
  };
  const tasks = (openRows ?? []).map(view);
  const day = (t: TaskView) => t.dueAt?.slice(0, 10) ?? null;
  const groups = [
    { title: "En retard", items: tasks.filter((t) => day(t) && day(t)! < today) },
    { title: "Aujourd'hui", items: tasks.filter((t) => day(t) === today) },
    { title: "À venir", items: tasks.filter((t) => day(t) && day(t)! > today) },
    { title: "Sans échéance", items: tasks.filter((t) => !t.dueAt) },
  ];
  const linkedLabel = linkedContact.data ? `${linkedContact.data.first_name} ${linkedContact.data.last_name}` : linkedCompany.data?.name ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agenda commercial</h1>
          <p className="mt-1 text-sm text-muted">{tasks.length} tâche{tasks.length > 1 ? "s" : ""} à faire</p>
        </div>
        <div className="flex rounded-lg border border-line bg-surface p-1 text-sm">
          <Link href="/agenda" aria-current={scope === "me" ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${scope === "me" ? "bg-primary-soft font-medium text-primary" : "text-muted"}`}>Mes tâches</Link>
          <Link href="/agenda?scope=all" aria-current={scope === "all" ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${scope === "all" ? "bg-primary-soft font-medium text-primary" : "text-muted"}`}>Toute l&apos;équipe</Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="pf-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Nouvelle tâche</h2>
            <TaskForm members={members} me={ctx.user.id} contactId={contactId} companyId={companyId} linkedLabel={linkedLabel} />
          </section>
          {groups.map((g) => (
            <section key={g.title} className="pf-card p-5">
              <h2 className={`mb-1 text-sm font-semibold ${g.title === "En retard" && g.items.length ? "text-danger" : ""}`}>{g.title} ({g.items.length})</h2>
              <TaskList tasks={g.items} empty="Rien de prévu." />
            </section>
          ))}
          <section className="pf-card p-5">
            <h2 className="mb-1 text-sm font-semibold">Terminées récemment</h2>
            <TaskList tasks={(doneRows ?? []).map(view)} empty="Aucune tâche terminée." />
          </section>
        </div>
        <aside className="pf-card h-fit p-5">
          <h2 className="text-sm font-semibold">Prochaines actions de mes contacts</h2>
          <p className="mt-1 text-xs text-muted">Renseignées sur les fiches contacts.</p>
          {nextActions?.length ? (
            <ul className="mt-3 space-y-2.5 text-sm">
              {nextActions.map((a) => (
                <li key={a.id}>
                  <span className={`text-xs font-medium ${a.next_action_at! < today ? "text-danger" : "text-muted"}`}>{dayFmt.format(new Date(a.next_action_at!))}</span>
                  <p>{a.next_action ?? "Action à définir"}</p>
                  <Link href={`/contacts/${a.id}`} className="text-xs text-muted hover:text-primary">{a.first_name} {a.last_name}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-muted">Aucune.</p>}
        </aside>
      </div>
    </div>
  );
}

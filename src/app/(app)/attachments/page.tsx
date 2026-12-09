import type { Metadata } from "next";
import { Paperclip } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { formatBytes } from "@/lib/modules/constants";
import { AttachmentActions, UploadForm } from "@/components/modules/attachments";

export const metadata: Metadata = { title: "Pièces jointes" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function AttachmentsPage() {
  const ctx = await requireContext();
  const supabase = await createClient();
  const { data } = await supabase
    .from("attachments")
    .select("id, name, description, mime_type, size_bytes, created_at, created_by, profiles(full_name, email)")
    .eq("org_id", ctx.org.id)
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = data ?? [];
  const total = rows.reduce((s, r) => s + Number(r.size_bytes), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pièces jointes</h1>
        <p className="mt-1 text-sm text-muted">
          Plaquettes, présentations, tarifs… à partager avec vos prospects. {rows.length} fichier{rows.length > 1 ? "s" : ""} · {formatBytes(total)}
        </p>
      </div>
      <section className="pf-card p-5">
        <h2 className="mb-3 text-sm font-semibold">Ajouter des fichiers</h2>
        <UploadForm />
      </section>
      {rows.length === 0 ? (
        <div className="pf-card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary"><Paperclip size={22} /></span>
          <h2 className="mt-4 font-semibold">Bibliothèque vide</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">Les documents ajoutés pourront être partagés par lien dans vos e-mails.</p>
        </div>
      ) : (
        <div className="pf-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-5 py-3 font-medium">Fichier</th>
                <th className="px-5 py-3 font-medium">Taille</th>
                <th className="px-5 py-3 font-medium">Ajouté par</th>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((a) => {
                const p = a.profiles as unknown as { full_name: string; email: string } | null;
                return (
                  <tr key={a.id} className="hover:bg-surface-2/60">
                    <td className="px-5 py-3">
                      <p className="font-medium">{a.name}</p>
                      {a.description && <p className="text-xs text-muted">{a.description}</p>}
                    </td>
                    <td className="px-5 py-3 text-muted">{formatBytes(Number(a.size_bytes))}</td>
                    <td className="px-5 py-3 text-muted">{p?.full_name || p?.email || "—"}</td>
                    <td className="px-5 py-3 text-muted">{fmt.format(new Date(a.created_at))}</td>
                    <td className="px-5 py-3 text-right">
                      <AttachmentActions id={a.id} name={a.name} canDelete={a.created_by === ctx.user.id || ctx.role !== "sales"} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { requireContext } from "@/lib/auth/context";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

/** Coquille de l'application : accessible uniquement aux utilisateurs connectés. */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireContext();
  return (
    <div className="flex min-h-screen">
      <Sidebar appName={ctx.org.appName} isAdmin={ctx.role === "admin"} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar name={ctx.profile.fullName} email={ctx.user.email} role={ctx.role} orgName={ctx.org.name} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</main>
      </div>
    </div>
  );
}

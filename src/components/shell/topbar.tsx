import { LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { ROLE_LABELS, type MemberRole } from "@/lib/auth/roles";

export function Topbar({ name, email, role, orgName }: { name: string; email: string; role: MemberRole; orgName: string }) {
  const initials = (name || email).split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-line bg-surface/85 px-6 backdrop-blur">
      <div className="text-sm text-muted">
        <span className="font-medium text-ink">{orgName}</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium leading-tight text-ink">{name || email}</p>
          <p className="text-xs text-muted">{ROLE_LABELS[role]}</p>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
          {initials}
        </span>
        <form action={logout}>
          <button type="submit" className="pf-btn-ghost px-2.5" title="Se déconnecter" aria-label="Se déconnecter">
            <LogOut size={18} />
          </button>
        </form>
      </div>
    </header>
  );
}

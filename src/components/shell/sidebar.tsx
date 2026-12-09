"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2, CalendarDays, FileText, LayoutDashboard, Mail, Megaphone,
  Paperclip, Search, Settings, ShieldCheck, Users, UserCog, type LucideIcon,
} from "lucide-react";
import { Brand } from "@/components/logo";

type Item = { label: string; href?: string; icon: LucideIcon; soon?: boolean; adminOnly?: boolean };
type Section = { title?: string; items: Item[] };

// Un module sans « href » serait affiché comme « Bientôt » (non cliquable).
const sections: Section[] = [
  { items: [{ label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard }] },
  {
    title: "Prospection",
    items: [
      { label: "Recherche de contacts", href: "/search", icon: Search },
      { label: "Entreprises", href: "/companies", icon: Building2 },
      { label: "Contacts", href: "/contacts", icon: Users },
      { label: "Campagnes", href: "/campaigns", icon: Megaphone },
    ],
  },
  {
    title: "Communication",
    items: [
      { label: "E-mails", href: "/emails", icon: Mail },
      { label: "Modèles", href: "/templates", icon: FileText },
      { label: "Pièces jointes", href: "/attachments", icon: Paperclip },
      { label: "Agenda commercial", href: "/agenda", icon: CalendarDays },
    ],
  },
  {
    title: "Paramètres",
    items: [
      { label: "Membres de l'équipe", href: "/settings/members", icon: UserCog, adminOnly: true },
      { label: "Mon mot de passe", href: "/change-password", icon: ShieldCheck },
      { label: "Intégrations", href: "/settings/integrations", icon: Settings },
    ],
  },
];

export function Sidebar({ appName, isAdmin }: { appName: string; isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="flex h-16 items-center px-5">
        <Brand name={appName} />
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-6" aria-label="Navigation principale">
        {sections.map((section, i) => (
          <div key={i} className="mt-5 first:mt-2">
            {section.title && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted/80">{section.title}</p>
            )}
            <ul className="space-y-0.5">
              {section.items
                .filter((it) => !it.adminOnly || isAdmin)
                .map((it) => {
                  const Icon = it.icon;
                  if (!it.href) {
                    return (
                      <li key={it.label}>
                        <span
                          aria-disabled="true"
                          title="Module en cours de développement"
                          className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted/60"
                        >
                          <Icon size={17} />
                          <span className="flex-1">{it.label}</span>
                          <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">Bientôt</span>
                        </span>
                      </li>
                    );
                  }
                  const active = pathname === it.href || pathname.startsWith(it.href + "/");
                  return (
                    <li key={it.label}>
                      <Link
                        href={it.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                          active ? "bg-primary-soft font-medium text-primary" : "text-ink/80 hover:bg-surface-2 hover:text-ink"
                        }`}
                      >
                        <Icon size={17} />
                        {it.label}
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

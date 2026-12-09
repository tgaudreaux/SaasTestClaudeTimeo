import { Brand } from "@/components/logo";
import { Search, ShieldCheck, Send, Users } from "lucide-react";

const highlights = [
  { icon: Search, text: "Recherche multi-sources des coordonnées professionnelles" },
  { icon: Users, text: "CRM intégré : entreprises, contacts, pipeline" },
  { icon: Send, text: "Campagnes d'e-mails et relances automatiques" },
  { icon: ShieldCheck, text: "Données isolées par entreprise, conformité RGPD" },
];

/** Portail entreprise : panneau de marque à gauche, formulaire à droite. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#0d1b3d] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-primary/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-[26rem] w-[26rem] rounded-full bg-accent/25 blur-3xl" />
        <div className="relative [&_span]:text-white">
          <Brand />
        </div>
        <div className="relative max-w-md">
          <h1 className="text-[2.1rem] font-semibold leading-tight tracking-tight">
            Toute votre prospection B2B, dans un seul espace.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-white/70">
            Trouvez les bons interlocuteurs, vérifiez leurs coordonnées et transformez vos prospects en clients.
          </p>
          <ul className="mt-10 space-y-4">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/85">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Icon size={16} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/45">© Prospect Flow — Espace entreprise sécurisé</p>
      </aside>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 lg:hidden">
            <Brand />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

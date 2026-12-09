/** Logo provisoire de PROSPECT FLOW (remplaçable par le logo de l'entreprise). */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--pf-primary)" />
      <path d="M9 22V10h7.2a4.4 4.4 0 0 1 0 8.8H12.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="22.5" cy="22" r="2.2" fill="#fff" opacity=".85" />
    </svg>
  );
}

export function Brand({ name = "Prospect Flow" }: { name?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Logo />
      <span className="text-[15px] font-semibold tracking-tight text-ink">{name}</span>
    </div>
  );
}

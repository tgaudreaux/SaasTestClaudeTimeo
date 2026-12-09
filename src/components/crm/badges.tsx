import { STATUS_LABELS, STATUS_TONE, VERIFICATION_LABELS, VERIFICATION_TONE, type ProspectStatus, type VerificationStatus } from "@/lib/crm/constants";

const tones = {
  neutral: "bg-surface-2 text-muted ring-line",
  info: "bg-primary-soft text-primary ring-primary/15",
  progress: "bg-[#eef4ff] text-[#3538cd] ring-[#3538cd]/15 dark:bg-[#1d2142] dark:text-[#a4bcfd]",
  hot: "bg-warning-soft text-warning ring-warning/20",
  warning: "bg-warning-soft text-warning ring-warning/20",
  success: "bg-success-soft text-success ring-success/20",
  danger: "bg-danger-soft text-danger ring-danger/20",
};

export function StatusBadge({ status }: { status: ProspectStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[STATUS_TONE[status]]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const tone = VERIFICATION_TONE[status];
  const dot = { success: "bg-success", info: "bg-primary", neutral: "bg-muted/50", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {VERIFICATION_LABELS[status]}
    </span>
  );
}

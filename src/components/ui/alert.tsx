import { AlertCircle, CheckCircle2, Info } from "lucide-react";

const styles = {
  error: "border-danger/20 bg-danger-soft text-danger",
  success: "border-success/20 bg-success-soft text-success",
  info: "border-primary/20 bg-primary-soft text-primary",
};
const icons = { error: AlertCircle, success: CheckCircle2, info: Info };

export function Alert({ tone = "info", children }: { tone?: keyof typeof styles; children: React.ReactNode }) {
  const Icon = icons[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${styles[tone]}`}>
      <Icon size={18} className="mt-px shrink-0" />
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

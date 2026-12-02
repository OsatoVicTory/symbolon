import { Ban, CircleCheck, CircleDashed, FlaskConical, Hourglass, Lock, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Each state has one fixed colour and icon, and always a word. */
export type StatusKind = "success" | "pending" | "warning" | "danger" | "sealed" | "neutral";

export const STATUS: Record<StatusKind, { icon: LucideIcon; text: string; border: string; bg: string }> = {
  success: { icon: CircleCheck, text: "text-success", border: "border-success/50", bg: "bg-success/10" },
  pending: { icon: Hourglass, text: "text-pending", border: "border-pending/50", bg: "bg-pending/10" },
  warning: { icon: TriangleAlert, text: "text-warning", border: "border-warning/50", bg: "bg-warning/10" },
  danger: { icon: Ban, text: "text-danger", border: "border-danger/60", bg: "bg-danger/10" },
  sealed: { icon: Lock, text: "text-sealed", border: "border-line-strong", bg: "bg-white/5" },
  neutral: { icon: CircleDashed, text: "text-muted", border: "border-line-strong", bg: "bg-transparent" },
};

export function StatusTag({ kind, children, icon }: { kind: StatusKind; children: ReactNode; icon?: LucideIcon }) {
  const s = STATUS[kind];
  const Icon = icon ?? s.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs whitespace-nowrap ${s.text} ${s.border} ${s.bg}`}
    >
      <Icon aria-hidden size={13} strokeWidth={2} />
      {children}
    </span>
  );
}

/** Marks demo data the team made on testnet. */
export function DemoTag({ children = "Demo" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-line-strong px-2 py-0.5 font-mono text-[0.7rem] tracking-[0.12em] text-ink-2 uppercase">
      <FlaskConical aria-hidden size={12} />
      {children}
    </span>
  );
}

export function TestnetTag() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/40 bg-signal/10 px-2.5 py-0.5 font-mono text-[0.7rem] tracking-[0.12em] text-signal uppercase">
      <span aria-hidden className="live-dot size-1.5 rounded-full bg-signal" />
      Testnet
    </span>
  );
}

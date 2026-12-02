import { CircleCheck, CircleX, Hourglass, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

export type NoticeKind = "info" | "success" | "error" | "warning" | "pending";

const STYLE: Record<NoticeKind, { icon: typeof Info; cls: string; word: string }> = {
  info: { icon: Info, cls: "border-line-strong text-ink-2", word: "Note" },
  success: { icon: CircleCheck, cls: "border-success/60 bg-success/5 text-success", word: "Done" },
  error: { icon: CircleX, cls: "border-danger/70 bg-danger/5 text-danger", word: "Refused" },
  warning: { icon: TriangleAlert, cls: "border-warning/60 bg-warning/5 text-warning", word: "Good to know" },
  pending: { icon: Hourglass, cls: "border-pending/60 bg-pending/5 text-pending", word: "Waiting" },
};

/** A plain-English status or refusal message, with an icon and a word as well as colour. */
export function Notice({ kind = "info", children, title }: { kind?: NoticeKind; children: ReactNode; title?: string }) {
  const s = STYLE[kind];
  const Icon = s.icon;
  return (
    <div className={`fade-in my-3 flex gap-3 rounded-lg border px-4 py-3 ${s.cls}`} role={kind === "error" ? "alert" : "status"}>
      <Icon aria-hidden size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 text-[0.9375rem] leading-relaxed">
        <span className="sr-only">{title ?? s.word}: </span>
        {title && <strong className="block font-semibold">{title}</strong>}
        <span className={title ? "text-ink-2" : ""}>{children}</span>
      </div>
    </div>
  );
}

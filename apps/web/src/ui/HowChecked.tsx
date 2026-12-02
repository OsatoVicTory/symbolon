import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** "How this is checked": the technical detail, one click away. */
export function HowChecked({ children, title = "How this is checked" }: { children: ReactNode; title?: string }) {
  return (
    <details className="drawer mt-3 rounded-lg border border-line-2 bg-ground/60">
      <summary className="flex min-h-11 items-center justify-between gap-2 px-4 py-2 font-mono text-xs tracking-[0.08em] text-ink-2 uppercase hover:text-signal">
        {title}
        <ChevronDown aria-hidden size={16} className="drawer-chevron transition-transform" />
      </summary>
      <div className="space-y-2 border-t border-line px-4 py-3 text-sm leading-relaxed text-muted">{children}</div>
    </details>
  );
}

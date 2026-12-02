import type { ReactNode } from "react";

/** The top of a task page: a small label, the title and one short sentence. */
export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-8">
      <p className="eyebrow text-signal">{eyebrow}</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-[2.75rem]">{title}</h1>
      {children && <div className="mt-3 text-base leading-relaxed text-muted sm:text-lg">{children}</div>}
    </header>
  );
}

/** A numbered block inside a step page. */
export function StepBlock({ n, title, children, done }: { n: number; title: string; children: ReactNode; done?: boolean }) {
  return (
    <section className="panel p-5 sm:p-6" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="flex items-center gap-3 text-lg font-semibold text-ink">
        <span
          className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs ${
            done ? "border-success bg-success/10 text-success" : "border-line-strong text-ink-2"
          }`}
        >
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  return (
    <button
      type="button"
      className="btn btn-secondary min-h-10 px-3 text-sm"
      onClick={(e) => {
        const b = e.currentTarget;
        void navigator.clipboard?.writeText(text).then(() => {
          b.dataset.copied = "1";
          b.querySelector("span[data-l]")!.textContent = "Copied";
          setTimeout(() => {
            const l = b.querySelector("span[data-l]");
            if (l) l.textContent = label;
          }, 1600);
        });
      }}
    >
      <span data-l aria-live="polite">
        {label}
      </span>
    </button>
  );
}

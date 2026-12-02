import { Check } from "lucide-react";

/** "Step n of N" with the names of the steps. */
export function StepIndicator({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="mb-6">
      <p className="eyebrow mb-2">
        Step {current + 1} of {steps.length}
      </p>
      <ol className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <li
            key={s}
            aria-current={i === current ? "step" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs ${
              i === current ? "border-signal text-signal" : i < current ? "border-line-strong text-ink-2" : "border-line-2 text-subtle"
            }`}
          >
            {i < current ? <Check aria-hidden size={12} /> : <span aria-hidden>{i + 1}</span>}
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

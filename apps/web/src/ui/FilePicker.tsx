import { FileKey, Upload } from "lucide-react";
import { useId, useState } from "react";

/** Pick a small JSON file by button or by dropping it. */
export function FilePicker(props: { label: string; hint?: string; disabled?: boolean; onFile: (file: File) => void; picked?: string | null }) {
  const id = useId();
  const [over, setOver] = useState(false);
  return (
    <div>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f && !props.disabled) props.onFile(f);
        }}
        className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-3 transition-colors focus-within:outline-2 focus-within:outline-signal ${
          over ? "border-signal bg-signal/5" : "border-line-strong hover:border-signal"
        } ${props.disabled ? "pointer-events-none opacity-55" : ""}`}
      >
        {props.picked ? <FileKey aria-hidden size={20} className="text-signal" /> : <Upload aria-hidden size={20} className="text-muted" />}
        <span className="min-w-0">
          <span className="block font-medium text-ink">{props.picked ?? props.label}</span>
          {props.hint && <span className="block text-sm text-muted">{props.hint}</span>}
        </span>
        <input
          id={id}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          disabled={props.disabled}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) props.onFile(f);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}

/**
 * What a thief sees: the secret exists only on the owner's device; the chain
 * holds three sealed shares that anyone can download, and a stranger's key
 * opens none of them. Sizes and hashes come from the BackupCreated event.
 */
import { ArrowRight, CircleX, Download, KeyRound, Mail, Smartphone } from "lucide-react";
import { useState } from "react";
import { hexToBytes } from "viem";

import type { SealedShare } from "../chain/backupEvents";
import { HowChecked } from "./HowChecked";
import { bytes, shortHex } from "./format";
import { tryStrangerKey, type StrangerResult } from "./strangerKey";

export function ThiefView({ shares, backupId, example = true }: { shares: SealedShare[]; backupId: bigint; example?: boolean }) {
  const [results, setResults] = useState<StrangerResult[] | null>(null);
  const [busy, setBusy] = useState(false);

  function tryKey() {
    setBusy(true);
    // Let the button repaint before the work runs.
    setTimeout(() => {
      setResults(tryStrangerKey(shares.map((s) => hexToBytes(s.hex))));
      setBusy(false);
    }, 30);
  }

  function downloadAll() {
    const text = JSON.stringify({ backupId: backupId.toString(), sealedShares: shares.map((s) => s.hex) }, null, 2);
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `symbolon-backup-${backupId}-sealed-shares.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const allRefused = results && results.every((r) => !r.opened);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_auto_minmax(0,7fr)] lg:items-stretch">
      <div className="panel flex flex-col p-5">
        <p className="eyebrow flex items-center gap-2">
          <Smartphone aria-hidden size={14} /> On your device
        </p>
        {example ? (
          <>
            <p className="mt-4 rounded-lg border border-line-2 bg-ground p-4 font-mono text-sm leading-relaxed text-ink-2">
              “correct horse battery staple …”
            </p>
            <p className="mt-3 text-sm text-muted">An example secret. Your real one is typed only on your own device and is cleared once it's sealed.</p>
          </>
        ) : (
          <p className="mt-4 text-sm text-muted">Your secret was cleared from this page.</p>
        )}
      </div>
      <div className="hidden items-center justify-center text-signal lg:flex" aria-hidden>
        <ArrowRight size={22} />
      </div>
      <div className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow">Anyone on QoreChain · backup #{backupId.toString()}</p>
          <button type="button" className="btn btn-quiet min-h-9 text-sm" onClick={downloadAll}>
            <Download aria-hidden size={15} /> Download all
          </button>
        </div>
        <ul className="mt-3 divide-y divide-line">
          {shares.map((s, i) => {
            const r = results?.[i];
            return (
              <li key={s.hash} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-ink">
                  <Mail aria-hidden size={14} className="text-sealed" /> G{i + 1}
                </span>
                <code className="font-mono text-sm text-ink-2">
                  {s.hex.slice(0, 10)}…{s.hex.slice(-8)}
                </code>
                <span className="font-mono text-xs text-muted">{bytes(s.bytes)}</span>
                <span className="font-mono text-xs text-muted">hash {shortHex(s.hash)}</span>
                {r && (
                  <span className={`ml-auto inline-flex items-center gap-1 font-mono text-xs ${r.opened ? "text-warning" : "text-danger"}`}>
                    {r.opened ? "Opened" : <><CircleX aria-hidden size={13} /> Refused</>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-secondary" onClick={tryKey} disabled={busy}>
            <KeyRound aria-hidden size={16} />
            {busy ? "Trying a stranger's key…" : "Try a stranger's key"}
          </button>
          <div aria-live="polite" className="min-w-0 flex-1">
            {allRefused && (
              <p className="fade-in flex items-start gap-2 text-sm text-danger">
                <CircleX aria-hidden size={16} className="mt-0.5 shrink-0" />
                <span>
                  Refused: this key can't open any of the three envelopes.{" "}
                  <span className="font-mono text-xs text-muted">({[...new Set(results!.map((r) => r.code))].join(", ")})</span>
                </span>
              </p>
            )}
          </div>
        </div>
        <HowChecked>
          <p>
            The button makes a fresh ML-KEM-1024 + X25519 key pair in this page and runs the same open call a guardian's page runs, on the
            exact bytes recorded in the backup's <code className="font-mono text-ink-2">BackupCreated</code> event. Each share is sealed to
            one guardian's registered key, so any other key is refused.
          </p>
          <p>Even a guardian's own key opens only their share, and one share on its own reveals nothing: any two are needed.</p>
        </HowChecked>
      </div>
    </div>
  );
}

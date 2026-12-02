import { ExternalLink } from "lucide-react";

import { shortHex } from "./format";
import { txUrl } from "./explorer";

/** A transaction hash, shortened, linking to the explorer. */
export function TxLink({ hash, label }: { hash: string; label?: string }) {
  return (
    <a className="inline-flex items-center gap-1 font-mono text-[0.8125rem] text-signal hover:underline" href={txUrl(hash)} target="_blank" rel="noreferrer">
      {label ?? `tx ${shortHex(hash)}`}
      <ExternalLink aria-hidden size={12} />
      <span className="sr-only">(opens the explorer)</span>
    </a>
  );
}

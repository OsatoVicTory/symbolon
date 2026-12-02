import { AddressFull } from "../../ui/AddressFull";

/** A printable sheet with everything a new device needs to start a recovery. */
export function RecoverySheet({ backupId, owner, guardians }: { backupId: bigint; owner: string; guardians: string[] }) {
  const link = `${window.location.origin}/backup/${backupId}`;
  return (
    <article className="print-sheet panel mt-8 p-6 sm:p-8" aria-labelledby="sheet-title">
      <p className="eyebrow">Symbolon recovery sheet · keep it with your papers</p>
      <h2 id="sheet-title" className="mt-2 text-3xl font-semibold">
        Backup #{backupId.toString()}
      </h2>
      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted">Backup page</dt>
        <dd className="font-mono break-all text-ink-2">{link}</dd>
        <dt className="text-muted">Owner account</dt>
        <dd>
          <AddressFull address={owner} />
        </dd>
        {guardians.map((g, i) => (
          <div key={g} className="contents">
            <dt className="text-muted">Guardian {i + 1}</dt>
            <dd>
              <AddressFull address={g} />
            </dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-6 font-semibold">To recover on a new device</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-2">
        <li>Open Symbolon, choose Recover and enter backup number {backupId.toString()}.</li>
        <li>Save the recovery key file it makes, and keep it until you're done.</li>
        <li>Call two guardians. Read them the check phrase; they approve after the waiting period.</li>
        <li>Open the rebuild page on the same device and pick the recovery key file.</li>
      </ol>
      <p className="mt-4 text-sm text-muted">Your guardians can't open your secret alone. This sheet holds no secret.</p>
    </article>
  );
}

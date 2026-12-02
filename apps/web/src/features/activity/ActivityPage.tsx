import { ArrowRight, Ban, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { usePublicClient, useWalletClient } from "wagmi";

import { DEMO_BACKUP_ID, requestPhase, type BackupView, type RequestView } from "../../chain/backupEvents";
import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { AddressFull } from "../../ui/AddressFull";
import { CheckPhrase } from "../../ui/CheckPhrase";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { HowChecked } from "../../ui/HowChecked";
import { Notice } from "../../ui/Notice";
import { DemoTag, StatusTag } from "../../ui/Status";
import { ThiefView } from "../../ui/ThiefView";
import { TxLink } from "../../ui/TxLink";
import { checkPhrase } from "../../ui/checkPhrase";
import { bytes, localTime, shortHex, utc } from "../../ui/format";
import { refusalMessage } from "../../ui/refusals";
import { BackupConsole } from "./BackupConsole";
import { useBackup, useNow } from "./useBackup";

function parseId(raw: string | undefined): bigint | null {
  if (raw === "demo") return DEMO_BACKUP_ID;
  return raw && /^\d{1,30}$/.test(raw) ? BigInt(raw) : null;
}

function Lookup() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  function go(e: FormEvent) {
    e.preventDefault();
    if (value) navigate(`/backup/${value}`);
  }
  return (
    <section className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-signal">Activity</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Look up a backup</h1>
      <p className="mt-3 text-muted">Anyone can read a backup's record. The backup number is on your recovery sheet.</p>
      <form className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={go}>
        <div className="flex-1">
          <label htmlFor="lookup" className="field-label">
            Backup number
          </label>
          <input
            id="lookup"
            className="field field-mono"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
          />
        </div>
        <button className="btn btn-primary" disabled={!value}>
          <Search aria-hidden size={16} /> Show
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Or see the <Link className="link" to="/backup/demo">demo backup</Link>, which has a finished recovery and a cancelled one.
      </p>
    </section>
  );
}

function CancelBanner({ backup, request, onCancel }: { backup: BackupView; request: RequestView; onCancel: () => void }) {
  return (
    <div className="fade-in mb-6 rounded-xl border border-danger/70 bg-danger/5 p-5" role="alert">
      <p className="flex items-center gap-2 font-semibold text-danger">
        <Ban aria-hidden size={18} /> Someone asked to recover this backup.
      </p>
      <p className="mt-2 text-ink-2">
        Request #{request.requestId.toString()} was made {utc(request.requestedAt)}. Guardians can't approve it before {utc(request.opensAt)}{" "}
        (your time {localTime(request.opensAt)}).
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        Check phrase <CheckPhrase recoveryKeyHash={request.recoveryKeyHash} size="sm" />
      </p>
      <p className="mt-4 flex flex-wrap items-center gap-3">
        <span className="text-ink-2">If this wasn't you:</span>
        <button type="button" className="btn btn-danger" onClick={onCancel}>
          Cancel this request
        </button>
      </p>
      <p className="sr-only">Backup {backup.backupId.toString()}</p>
    </div>
  );
}

type EventRow = { time?: number; kind: string; detail: string; tx: string; block: bigint };

function eventRows(b: BackupView): EventRow[] {
  const rows: EventRow[] = [];
  if (b.created) rows.push({ time: b.created.time, kind: "Backed up", detail: "3 sealed shares recorded", tx: b.created.tx, block: b.created.block });
  for (const r of b.requests) {
    if (r.requested) rows.push({ time: r.requested.time, kind: "Requested", detail: `request #${r.requestId}`, tx: r.requested.tx, block: r.requested.block });
    if (r.veto) rows.push({ time: r.veto.time, kind: "Cancelled", detail: `request #${r.requestId}`, tx: r.veto.tx, block: r.veto.block });
    for (const a of r.approvals) rows.push({ time: a.time, kind: "Approved", detail: `G${a.slot + 1} · request #${r.requestId}`, tx: a.tx, block: a.block });
  }
  return rows.sort((x, y) => (y.block > x.block ? 1 : y.block < x.block ? -1 : 0));
}

export function ActivityPage() {
  const params = useParams();
  const id = parseId(params.backupId);
  if (params.backupId === undefined) return <Lookup />;
  if (id === null)
    return (
      <section className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <Notice kind="error">This isn't a backup number. Check the number on your recovery sheet.</Notice>
      </section>
    );
  return <Activity backupId={id} />;
}

function Activity({ backupId }: { backupId: bigint }) {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { data: backup, error, loading, reload } = useBackup(backupId);
  const now = useNow();
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [confirming, setConfirming] = useState<RequestView | null>(null);
  const [busy, setBusy] = useState(false);

  // The registry's own veto call; unchanged rules: only the owner, only an open request.
  async function veto(requestId: bigint) {
    if (!publicClient || !walletClient) return setMessage({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    try {
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "veto",
        args: [backupId, requestId],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      await publicClient.waitForTransactionReceipt({ hash });
      setMessage({ kind: "success", text: `Request ${requestId} is cancelled (transaction ${hash}).` });
      await reload();
    } catch (err) {
      setMessage({ kind: "error", text: refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const isOwner = backup && walletClient && walletClient.account.address.toLowerCase() === backup.owner.toLowerCase();
  const open = backup?.requests.filter((r) => !r.vetoed && r.approvedSlots.length < 2) ?? [];
  const demo = backupId === DEMO_BACKUP_ID;

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow flex items-center gap-2 text-signal">Activity {demo && <DemoTag />}</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">Backup #{backupId.toString()}</h1>
          {backup && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              Owner <AddressFull address={backup.owner} />
            </p>
          )}
          {demo && <p className="mt-2 text-sm text-muted">Demo backup made by the Symbolon team on testnet.</p>}
        </div>
      </div>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      {error && (
        <div>
          <Notice kind="error">{error}</Notice>
          <button type="button" className="btn btn-secondary" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      )}
      {!backup && !error && (
        <p className="panel p-6 font-mono text-sm text-muted" role="status">
          Reading QoreChain…
        </p>
      )}

      {backup && (
        <>
          {isOwner && open.map((r) => <CancelBanner key={r.requestId.toString()} backup={backup} request={r} onCancel={() => setConfirming(r)} />)}
          {!isOwner && open.length > 0 && (
            <Notice kind="pending">
              A recovery request is open. Only the owner's account can cancel a request; connect QoreX as the owner to see the cancel button.
            </Notice>
          )}

          <BackupConsole backup={backup} now={now} onReload={() => void reload()} loading={loading} />

          <h2 className="mt-14 mb-4 text-2xl font-semibold tracking-tight">Guardians</h2>
          <div className="panel overflow-x-auto">
            <table className="data-table min-w-[680px]">
              <thead>
                <tr>
                  <th scope="col">Guardian</th>
                  <th scope="col">Address</th>
                  <th scope="col">Sealed share</th>
                  <th scope="col">Latest request</th>
                </tr>
              </thead>
              <tbody>
                {backup.guardians.map((g, i) => {
                  const latest = backup.requests.at(-1);
                  const appr = latest?.approvals.find((a) => a.slot === i);
                  return (
                    <tr key={g}>
                      <td className="font-mono text-ink">G{i + 1}</td>
                      <td>
                        <AddressFull address={g} />
                      </td>
                      <td className="font-mono text-xs text-muted">
                        {backup.shares[i] ? (
                          <>
                            <StatusTag kind="sealed">Sealed</StatusTag>
                            <span className="mt-1 block">
                              {shortHex(backup.shares[i].hash)} · {bytes(backup.shares[i].bytes)}
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {!latest ? (
                          <span className="text-muted">—</span>
                        ) : latest.vetoed ? (
                          <StatusTag kind="danger">Cancelled</StatusTag>
                        ) : appr ? (
                          <span className="flex flex-col gap-1">
                            <StatusTag kind="success">Approved{appr.time ? ` ${utc(appr.time)}` : ""}</StatusTag>
                            <TxLink hash={appr.tx} />
                          </span>
                        ) : requestPhase(latest, now) === "waiting" ? (
                          <StatusTag kind="pending">Waiting period</StatusTag>
                        ) : (
                          <StatusTag kind="neutral">Not yet</StatusTag>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h2 id="thief" className="mt-14 mb-4 scroll-mt-32 text-2xl font-semibold tracking-tight">What a thief sees</h2>
          {backup.shares.length === 3 && <ThiefView shares={backup.shares} backupId={backup.backupId} example={false} />}

          <h2 className="mt-14 mb-4 text-2xl font-semibold tracking-tight">Events</h2>
          <div className="panel overflow-x-auto">
            <table className="data-table min-w-[620px]">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Event</th>
                  <th scope="col">Detail</th>
                  <th scope="col">Transaction</th>
                </tr>
              </thead>
              <tbody>
                {eventRows(backup).map((e) => (
                  <tr key={`${e.tx}${e.kind}${e.detail}`}>
                    <td className="font-mono text-xs whitespace-nowrap text-ink-2">{e.time ? utc(e.time) : `block ${e.block}`}</td>
                    <td>
                      <StatusTag kind={e.kind === "Cancelled" ? "danger" : e.kind === "Requested" ? "pending" : e.kind === "Backed up" ? "sealed" : "success"}>
                        {e.kind}
                      </StatusTag>
                    </td>
                    <td className="font-mono text-xs text-muted">{e.detail}</td>
                    <td>
                      <TxLink hash={e.tx} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <HowChecked>
            <p>
              Every row is an event the registry emitted: <code className="font-mono text-ink-2">BackupCreated</code>,{" "}
              <code className="font-mono text-ink-2">RecoveryRequested</code>, <code className="font-mono text-ink-2">Vetoed</code> and{" "}
              <code className="font-mono text-ink-2">Approved</code>. The ring's state comes from{" "}
              <code className="font-mono text-ink-2">getRequest</code>, read from the chain when this page loaded.
            </p>
            <p>
              An approval counts only if QoreX signed it with the guardian's ML-DSA-87 key and the contract checked it with the{" "}
              <code className="font-mono text-ink-2">pqcVerify</code> precompile (0x…0a01) against the key registered on chain, after the
              waiting period.
            </p>
          </HowChecked>
          <p className="mt-8">
            <Link to="/recover" className="link inline-flex items-center gap-1 text-sm">
              Recover from a new device <ArrowRight aria-hidden size={14} />
            </Link>
          </p>
        </>
      )}

      {confirming && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirming(null)}
          title={`Cancel recovery request #${confirming.requestId}?`}
          keepLabel="Keep it"
          confirmLabel={busy ? "Cancelling…" : "Cancel request"}
          danger
          onConfirm={() => {
            const r = confirming;
            setConfirming(null);
            void veto(r.requestId);
          }}
        >
          <p>
            It was made {utc(confirming.requestedAt)} with check phrase{" "}
            <span className="font-mono text-ink">{checkPhrase(confirming.recoveryKeyHash)}</span>. Guardians won't be able to approve it.
          </p>
          <p>You can't undo this; a new request would start a new waiting period. QoreX will ask you to send one transaction.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

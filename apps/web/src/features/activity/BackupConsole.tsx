/**
 * One backup at a glance: the guardian ring for a chosen request, the
 * guardians beside it, the requests to choose from, and the recovery
 * timeline under it. Used in the landing page's hero and on the activity page.
 */
import { RefreshCw } from "lucide-react";
import { useState } from "react";

import { DEMO_BACKUP_ID, requestPhase, type BackupView, type RequestView } from "../../chain/backupEvents";
import { CheckPhrase } from "../../ui/CheckPhrase";
import { GuardianRing } from "../../ui/GuardianRing";
import { RecoveryTimeline } from "../../ui/RecoveryTimeline";
import { DemoTag, StatusTag, type StatusKind } from "../../ui/Status";
import { TxLink } from "../../ui/TxLink";
import { bytes, duration, shortHex, utc, utcClock } from "../../ui/format";
import { ringFor } from "../../ui/ringState";
import { RECOVERY_DELAY_SECONDS } from "../../chain/generated/contracts";
import { DEMO_WAIT } from "../../app/Layout";

const PHASE: Record<ReturnType<typeof requestPhase>, { kind: StatusKind; word: string }> = {
  waiting: { kind: "pending", word: "Waiting" },
  open: { kind: "pending", word: "Approvals open" },
  ready: { kind: "success", word: "2 of 2 approved" },
  vetoed: { kind: "danger", word: "Cancelled" },
};

export function requestStatus(r: RequestView, now: number) {
  return PHASE[requestPhase(r, now)];
}

export function BackupConsole({
  backup,
  now,
  onReload,
  loading,
  size = "page",
  headingLevel = 2,
}: {
  backup: BackupView;
  now: number;
  onReload?: () => void;
  loading?: boolean;
  size?: "hero" | "page";
  headingLevel?: 2 | 3;
}) {
  const latest = backup.requests.at(-1);
  const [chosen, setChosen] = useState<bigint | null>(latest?.requestId ?? null);
  const [selected, setSelected] = useState<number | null>(null);
  const request = backup.requests.find((r) => r.requestId === chosen) ?? latest;
  const ring = ringFor(backup, request, now);
  const demo = backup.backupId === DEMO_BACKUP_ID;
  const H = headingLevel === 2 ? "h2" : "h3";

  return (
    <div className="panel overflow-hidden bg-surface/95 shadow-[0_0_60px_rgba(44,229,107,0.06)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-2 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          {demo && <DemoTag />}
          <H className="font-mono text-sm font-medium tracking-wide text-ink">Backup #{backup.backupId.toString()}</H>
          <StatusTag kind="sealed">Sealed · any 2 of 3</StatusTag>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-muted">
          <span aria-live="polite">{loading ? "Reading QoreChain…" : `read ${utcClock(backup.readAt)}`}</span>
          {onReload && (
            <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={onReload} disabled={loading}>
              <RefreshCw aria-hidden size={14} className={loading ? "motion-safe:animate-spin" : ""} />
              <span className="sr-only">Read again</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
        {/* Guardians */}
        <div className="order-2 border-t border-line-2 p-4 sm:p-5 lg:order-1 lg:border-t-0 lg:border-r">
          <p className="eyebrow mb-3">Guardians</p>
          <ul className="space-y-3">
            {backup.guardians.map((g, i) => {
              const appr = request?.approvals.find((a) => a.slot === i);
              return (
                <li
                  key={g}
                  className={`rounded-lg border px-3 py-2.5 transition-colors ${selected === i ? "border-signal/70 bg-signal/5" : "border-line-2"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink">G{i + 1}</span>
                    {request && !request.vetoed && appr ? (
                      <StatusTag kind="success">Approved</StatusTag>
                    ) : (
                      <StatusTag kind="sealed">Sealed</StatusTag>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs break-all text-ink-2">{shortHex(g, 10, 8)}</p>
                  {backup.shares[i] && <p className="font-mono text-[0.7rem] text-muted">share {bytes(backup.shares[i].bytes)}</p>}
                  {appr?.time && <p className="font-mono text-[0.7rem] text-muted">approved {utc(appr.time)}</p>}
                </li>
              );
            })}
          </ul>
        </div>

        {/* The ring */}
        <div className="order-1 flex flex-col items-center justify-center px-2 py-6 sm:px-6 lg:order-2">
          <GuardianRing {...ring} size={size} selected={selected} onSelect={setSelected} />
          <p className="sr-only" aria-live="polite">
            {ring.summary}
          </p>
        </div>

        {/* Requests */}
        <div className="order-3 border-t border-line-2 p-4 sm:p-5 lg:border-t-0 lg:border-l">
          <p className="eyebrow mb-3">Recovery requests</p>
          {backup.requests.length === 0 ? (
            <p className="text-sm text-muted">No recovery requested.</p>
          ) : (
            <div role="radiogroup" aria-label="Show request" className="space-y-2">
              {[...backup.requests].reverse().map((r) => {
                const st = requestStatus(r, now);
                const on = r.requestId === request?.requestId;
                return (
                  <button
                    key={r.requestId.toString()}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setChosen(r.requestId)}
                    className={`block w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      on ? "border-signal/70 bg-signal/5" : "border-line-2 hover:border-line-strong"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs whitespace-nowrap text-ink">Request #{r.requestId.toString()}</span>
                      <StatusTag kind={st.kind}>{st.word}</StatusTag>
                    </span>
                    <span className="mt-1 block font-mono text-[0.7rem] text-muted">{utc(r.requestedAt)}</span>
                  </button>
                );
              })}
            </div>
          )}
          {request && (
            <div className="mt-4 space-y-2 border-t border-line pt-4">
              <p className="text-xs text-muted">Check phrase</p>
              <CheckPhrase recoveryKeyHash={request.recoveryKeyHash} size="sm" />
              <div className="flex flex-col gap-1 pt-1">
                {request.requested && <TxLink hash={request.requested.tx} label={`requested · ${shortHex(request.requested.tx)}`} />}
                {request.veto && <TxLink hash={request.veto.tx} label={`cancelled · ${shortHex(request.veto.tx)}`} />}
                {request.approvals.map((a) => (
                  <TxLink key={a.tx} hash={a.tx} label={`G${a.slot + 1} approved · ${shortHex(a.tx)}`} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {request && (
        <div className="border-t border-line-2 px-4 py-5 sm:px-5">
          <RecoveryTimeline
            request={request}
            now={now}
            demoNote={DEMO_WAIT ? `DEMO: wait shortened to ${duration(RECOVERY_DELAY_SECONDS)} on this testnet deployment.` : undefined}
          />
        </div>
      )}
    </div>
  );
}

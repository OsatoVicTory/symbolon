/**
 * The recovery timeline: request → waiting period → approvals → rebuild.
 * Segments have fixed proportions so the approvals stay visible next to a
 * long wait; honesty comes from the real times printed under each stop.
 */
import { Ban, CircleCheck, CircleDashed, Hourglass } from "lucide-react";

import { THRESHOLD, requestPhase, type RequestView } from "../chain/backupEvents";
import { STATUS, type StatusKind } from "./Status";
import { localTime, utc } from "./format";

interface Stop {
  name: string;
  kind: StatusKind;
  word: string;
  time?: string;
  sub?: string;
  share: number;
}

export function timelineStops(r: RequestView, now: number, guardianLabel: (slot: number) => string, recovered = false): Stop[] {
  const phase = requestPhase(r, now);
  const n = r.approvedSlots.length;
  const vetoed = phase === "vetoed";
  const approvalsBy = r.approvals.map((a) => `${guardianLabel(a.slot)} ✓`).join("  ");
  return [
    { name: "Requested", kind: "success", word: "Sent", time: utc(r.requestedAt), share: 10 },
    {
      name: "Waiting period",
      kind: vetoed ? "danger" : now < r.opensAt ? "pending" : "success",
      word: vetoed ? "Cancelled" : now < r.opensAt ? "Owner can cancel" : "Over",
      time: `ends ${utc(r.opensAt)}`,
      sub: `your time ${localTime(r.opensAt)}`,
      share: 50,
    },
    {
      name: "Approvals",
      kind: vetoed ? "danger" : n >= THRESHOLD ? "success" : now >= r.opensAt ? "pending" : "neutral",
      word: vetoed ? "Closed" : `${Math.min(n, 3)} of ${THRESHOLD}${n > THRESHOLD ? ` (+${n - THRESHOLD})` : ""}`,
      time: approvalsBy || undefined,
      share: 25,
    },
    {
      name: "Rebuild",
      kind: vetoed ? "danger" : recovered ? "success" : n >= THRESHOLD ? "success" : "neutral",
      word: vetoed ? "Not possible" : recovered ? "Recovered" : n >= THRESHOLD ? "Ready" : "Not yet",
      sub: n >= THRESHOLD && !vetoed && !recovered ? "on the new device" : undefined,
      share: 15,
    },
  ];
}

const ICON: Record<StatusKind, typeof CircleCheck> = {
  success: CircleCheck,
  pending: Hourglass,
  warning: Hourglass,
  danger: Ban,
  sealed: CircleCheck,
  neutral: CircleDashed,
};

export function RecoveryTimeline({
  request,
  now,
  guardianLabel = (s) => `G${s + 1}`,
  recovered,
  demoNote,
}: {
  request: RequestView;
  now: number;
  guardianLabel?: (slot: number) => string;
  recovered?: boolean;
  demoNote?: string;
}) {
  const stops = timelineStops(request, now, guardianLabel, recovered);
  const vetoed = request.vetoed;
  return (
    <div>
      {/* Desktop: a horizontal line with fixed proportions. */}
      <ol className="hidden md:flex" aria-label={`Recovery request ${request.requestId} timeline`}>
        {stops.map((s) => {
          const st = STATUS[s.kind];
          const Icon = ICON[s.kind];
          return (
            <li key={s.name} style={{ flexBasis: `${s.share}%` }} className="min-w-0 pr-3">
              <div className="flex items-center gap-2">
                <Icon aria-hidden size={16} className={`shrink-0 ${st.text}`} />
                <span
                  aria-hidden
                  className={`h-[3px] flex-1 rounded-full ${
                    s.kind === "neutral" ? "bg-line-2" : s.kind === "pending" ? "bg-pending/70" : s.kind === "danger" ? "bg-danger/70" : "bg-success/70"
                  } ${vetoed && s.kind === "danger" ? "bg-[repeating-linear-gradient(90deg,var(--color-danger)_0_6px,transparent_6px_10px)]" : ""}`}
                />
              </div>
              <p className="mt-2 text-sm font-medium text-ink">{s.name}</p>
              <p className={`font-mono text-xs ${st.text}`}>{s.word}</p>
              {s.time && <p className="mt-1 font-mono text-xs text-ink-2">{s.time}</p>}
              {s.sub && <p className="font-mono text-xs text-muted">{s.sub}</p>}
            </li>
          );
        })}
      </ol>
      {/* Phones: the same stops, one per row. */}
      <ol className="space-y-3 md:hidden" aria-label={`Recovery request ${request.requestId} timeline`}>
        {stops.map((s) => {
          const st = STATUS[s.kind];
          const Icon = ICON[s.kind];
          return (
            <li key={s.name} className={`flex gap-3 border-l-2 pl-3 ${st.border}`}>
              <Icon aria-hidden size={16} className={`mt-0.5 shrink-0 ${st.text}`} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {s.name} <span className={`font-mono text-xs ${st.text}`}>· {s.word}</span>
                </p>
                {s.time && <p className="font-mono text-xs break-words text-ink-2">{s.time}</p>}
                {s.sub && <p className="font-mono text-xs text-muted">{s.sub}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {demoNote && <p className="mt-3 font-mono text-xs text-muted">{demoNote}</p>}
    </div>
  );
}

/** Turns one backup and one of its requests into what the guardian ring draws. */
import { THRESHOLD, requestPhase, type BackupView, type RequestView } from "../chain/backupEvents";
import type { DeviceState, RingProps } from "./GuardianRing";

export function ringFor(backup: BackupView, request: RequestView | undefined, now: number, opts: { you?: number; recovered?: boolean } = {}): RingProps {
  const phase = request ? requestPhase(request, now) : undefined;
  const nodes = backup.guardians.map((address, i) => ({
    address,
    state: request && !request.vetoed && request.approvedSlots.includes(i) ? ("approved" as const) : ("sealed" as const),
  }));
  const device: RingProps["device"] = request
    ? {
        state: (opts.recovered ? "recovered" : phase) as DeviceState,
        approvals: request.approvedSlots.length,
        label: `#${request.requestId}`,
      }
    : undefined;
  return {
    nodes,
    you: opts.you,
    centre: opts.recovered ? "recovered" : "sealed",
    device,
    summary: ringSummary(backup, request, phase),
  };
}

export function ringSummary(backup: BackupView, request: RequestView | undefined, phase: ReturnType<typeof requestPhase> | undefined): string {
  const head = `Backup ${backup.backupId}: sealed to 3 guardians, any ${THRESHOLD} can help recover it`;
  if (!request || !phase) return `${head}; no recovery requested.`;
  const n = request.approvedSlots.length;
  const words: Record<typeof phase, string> = {
    vetoed: "the owner cancelled it",
    waiting: "waiting period running",
    open: `${n} of ${THRESHOLD} approvals`,
    ready: `${n} of ${THRESHOLD} approvals, ready to rebuild`,
  };
  return `${head}; recovery request ${request.requestId}: ${words[phase]}.`;
}

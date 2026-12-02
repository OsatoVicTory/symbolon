/**
 * One backup as the pages draw it: the registry's records for the backup and
 * its requests, folded together with the events that made them (who approved,
 * when, and in which transaction).
 */
import { hexToBytes, keccak256, type Hex, type PublicClient } from "viem";

import { RECOVERY_DELAY_SECONDS, REGISTRY_ADDRESS, registryAbi } from "./generated/contracts";
import { registryEvents } from "./registryEvents";

/** The labelled demo backup the team made on testnet: a finished recovery and a cancelled one. */
export const DEMO_BACKUP_ID = 1n;
export const THRESHOLD = 2;

export interface ChainMark {
  tx: Hex;
  block: bigint;
  /** Block time in seconds, when known. */
  time?: number;
}

export interface SealedShare {
  bytes: number;
  hash: Hex;
  hex: Hex;
}

export interface Approval extends ChainMark {
  guardian: string;
  slot: number;
  resealedBytes: number;
}

export interface RequestView {
  requestId: bigint;
  recoveryKeyHash: Hex;
  requestedAt: number;
  opensAt: number;
  vetoed: boolean;
  /** Guardian slots (0–2) that approved, from the registry's bitmask. */
  approvedSlots: number[];
  approvals: Approval[];
  requested?: ChainMark;
  veto?: ChainMark;
}

export interface BackupView {
  backupId: bigint;
  owner: string;
  createdAt: number;
  guardians: string[];
  shares: SealedShare[];
  created?: ChainMark;
  requests: RequestView[];
  readAt: number;
}

export type RequestPhase = "waiting" | "open" | "ready" | "vetoed";

/** Where a request stands at time `now` (seconds). */
export function requestPhase(r: Pick<RequestView, "vetoed" | "approvedSlots" | "opensAt">, now: number): RequestPhase {
  if (r.vetoed) return "vetoed";
  if (r.approvedSlots.length >= THRESHOLD) return "ready";
  if (now < r.opensAt) return "waiting";
  return "open";
}

/** Slots set in the registry's approvals bitmask. */
export function slotsFromBitmask(mask: number): number[] {
  return [0, 1, 2].filter((i) => (mask & (1 << i)) !== 0);
}

export class BackupMissingError extends Error {
  constructor(readonly backupId: bigint) {
    super(`There's no backup #${backupId} on this registry. Check the number on your recovery sheet.`);
    this.name = "BackupMissingError";
  }
}

async function blockTimes(client: PublicClient, blocks: bigint[]): Promise<Map<bigint, number>> {
  const unique = [...new Set(blocks)];
  const out = new Map<bigint, number>();
  await Promise.all(
    unique.map(async (b) => {
      try {
        out.set(b, Number((await client.getBlock({ blockNumber: b })).timestamp));
      } catch {
        // A missing block time only hides a timestamp; the record still shows.
      }
    }),
  );
  return out;
}

export async function loadBackup(client: PublicClient, backupId: bigint, opts: { fresh?: boolean } = {}): Promise<BackupView> {
  const count = await client.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "backupCount" });
  if (backupId < 1n || backupId > count) throw new BackupMissingError(backupId);
  const [b, nRequests, created, requested, vetoed, approved] = await Promise.all([
    client.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getBackup", args: [backupId] }),
    client.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "requestCount", args: [backupId] }),
    registryEvents(client, "BackupCreated", opts),
    registryEvents(client, "RecoveryRequested"),
    registryEvents(client, "Vetoed"),
    registryEvents(client, "Approved"),
  ]);
  const requests = await Promise.all(
    Array.from({ length: Number(nRequests) }, (_, i) => BigInt(i)).map(async (rid) => {
      const r = await client.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getRequest", args: [backupId, rid] });
      return { rid, r };
    }),
  );
  const createdEv = created.find((l) => l.args.backupId === backupId);
  const mine = <T extends { args: { backupId: bigint } }>(xs: T[]) => xs.filter((l) => l.args.backupId === backupId);
  const reqEvs = mine(requested);
  const vetoEvs = mine(vetoed);
  const apprEvs = mine(approved);
  const times = await blockTimes(client, [
    ...(createdEv ? [createdEv.blockNumber] : []),
    ...vetoEvs.map((l) => l.blockNumber),
    ...apprEvs.map((l) => l.blockNumber),
  ]);
  const mark = (l: { transactionHash: Hex; blockNumber: bigint }): ChainMark => ({
    tx: l.transactionHash,
    block: l.blockNumber,
    time: times.get(l.blockNumber),
  });
  const guardians = b.guardians.map((g) => g as string);
  const shares: SealedShare[] = (createdEv?.args.sealedShares ?? []).map((hex) => ({
    hex,
    bytes: hexToBytes(hex).length,
    hash: keccak256(hex),
  }));

  return {
    backupId,
    owner: b.owner,
    createdAt: Number(b.createdAt),
    guardians,
    shares,
    created: createdEv ? mark(createdEv) : undefined,
    readAt: Math.floor(Date.now() / 1000),
    requests: requests.map(({ rid, r }) => {
      const reqEv = reqEvs.find((l) => l.args.requestId === rid);
      const vetoEv = vetoEvs.find((l) => l.args.requestId === rid);
      const approvals = apprEvs
        .filter((l) => l.args.requestId === rid)
        .map((l) => ({
          ...mark(l),
          guardian: l.args.guardian,
          slot: guardians.findIndex((g) => g.toLowerCase() === l.args.guardian.toLowerCase()),
          resealedBytes: hexToBytes(l.args.resealedShare).length,
        }));
      const requestedAt = Number(r.requestedAt);
      return {
        requestId: rid,
        recoveryKeyHash: r.recoveryKeyHash,
        requestedAt,
        opensAt: requestedAt + RECOVERY_DELAY_SECONDS,
        vetoed: r.vetoed,
        approvedSlots: slotsFromBitmask(r.approvals),
        approvals,
        requested: reqEv ? { tx: reqEv.transactionHash, block: reqEv.blockNumber, time: requestedAt } : undefined,
        veto: vetoEv ? mark(vetoEv) : undefined,
      };
    }),
  };
}

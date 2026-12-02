/** Reads the registry's events (cards, backups, requests, approvals). */
import { parseEventLogs, type Log, type PublicClient } from "viem";

import { REGISTRY_ADDRESS, REGISTRY_DEPLOY_BLOCK, registryAbi } from "./generated/contracts";

type EventName = "CardPublished" | "BackupCreated" | "RecoveryRequested" | "Vetoed" | "Approved";

/** The testnet RPC answers eth_getLogs for at most 10,000 blocks at a time. */
export const LOG_WINDOW_BLOCKS = 10_000n;

/** The [from, to] block windows that cover a range, each at most `size` blocks. */
export function logWindows(from: bigint, to: bigint, size: bigint = LOG_WINDOW_BLOCKS): [bigint, bigint][] {
  const out: [bigint, bigint][] = [];
  for (let f = from; f <= to; f += size) out.push([f, f + size - 1n > to ? to : f + size - 1n]);
  return out;
}

async function allLogs(client: PublicClient): Promise<Log[]> {
  const latest = await client.getBlockNumber();
  const windows = logWindows(REGISTRY_DEPLOY_BLOCK, latest);
  const out: Log[][] = new Array(windows.length);
  let next = 0;
  // A few windows at a time, so a long range doesn't flood the RPC.
  const worker = async () => {
    while (next < windows.length) {
      const i = next++;
      const [fromBlock, toBlock] = windows[i];
      out[i] = await client.getLogs({ address: REGISTRY_ADDRESS, fromBlock, toBlock });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out.flat();
}

// Several parts of a page read the same logs; one read serves them for a few seconds.
let cached: { client: PublicClient; at: number; logs: Promise<Log[]> } | null = null;
const CACHE_MS = 5_000;

function registryLogs(client: PublicClient, fresh = false): Promise<Log[]> {
  if (!fresh && cached && cached.client === client && Date.now() - cached.at < CACHE_MS) return cached.logs;
  const logs = allLogs(client);
  cached = { client, at: Date.now(), logs };
  logs.catch(() => {
    if (cached?.logs === logs) cached = null;
  });
  return logs;
}

export async function registryEvents<N extends EventName>(client: PublicClient, eventName: N, opts: { fresh?: boolean } = {}) {
  const logs = await registryLogs(client, opts.fresh);
  return parseEventLogs({ abi: registryAbi, logs, eventName });
}

/** The latest card an account published, or null. */
export async function latestCard(client: PublicClient, account: string) {
  const cards = await registryEvents(client, "CardPublished");
  return cards.filter((c) => c.args.account.toLowerCase() === account.toLowerCase()).at(-1) ?? null;
}

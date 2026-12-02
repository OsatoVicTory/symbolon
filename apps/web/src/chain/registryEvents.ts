/** Reads the registry's events (cards, backups, requests, approvals). */
import { parseEventLogs, type PublicClient } from "viem";

import { REGISTRY_ADDRESS, REGISTRY_DEPLOY_BLOCK, registryAbi } from "./generated/contracts";

type EventName = "CardPublished" | "BackupCreated" | "RecoveryRequested" | "Vetoed" | "Approved";

export async function registryEvents<N extends EventName>(client: PublicClient, eventName: N) {
  const logs = await client.getLogs({ address: REGISTRY_ADDRESS, fromBlock: REGISTRY_DEPLOY_BLOCK, toBlock: "latest" });
  return parseEventLogs({ abi: registryAbi, logs, eventName });
}

/** The latest card an account published, or null. */
export async function latestCard(client: PublicClient, account: string) {
  const cards = await registryEvents(client, "CardPublished");
  return cards.filter((c) => c.args.account.toLowerCase() === account.toLowerCase()).at(-1) ?? null;
}

/**
 * Seals each guardian's share to that guardian. QoreSeal resolves the
 * guardian's ML-KEM-1024 key on chain and checks the card's signature against
 * the guardian's registered ML-DSA-87 key before sealing (hybrid mode).
 */
import type { RecipientCard } from "@qorechain/qoreseal";
import { sealToAddresses } from "@qorechain/qoreseal/network";

import { REST_URL } from "../chain/rest";
import { COSMOS_CHAIN_ID, MAX_SHARE_BYTES, SEAL_PURPOSE, checkSize } from "./limits";

export async function sealShareTo(guardian: string, card: RecipientCard, share: Uint8Array): Promise<Uint8Array> {
  const envelope = await sealToAddresses({
    rest: REST_URL,
    chainId: COSMOS_CHAIN_ID,
    purpose: SEAL_PURPOSE,
    recipients: [{ address: guardian, card }],
    plaintext: share,
  });
  checkSize(envelope.length, MAX_SHARE_BYTES, "sealed share");
  return envelope;
}

export async function sealShares(
  guardians: readonly string[],
  cards: readonly RecipientCard[],
  shares: readonly Uint8Array[],
): Promise<Uint8Array[]> {
  if (guardians.length !== 3 || cards.length !== 3 || shares.length !== 3) throw new Error("A backup has exactly three guardians.");
  const out: Uint8Array[] = [];
  for (let i = 0; i < 3; i++) out.push(await sealShareTo(guardians[i], cards[i], shares[i]));
  return out;
}

/**
 * A guardian's encryption card: published on chain as event data, its hash
 * kept by the registry. The card is size-checked before parsing and must hash
 * to the registry's record.
 */
import type { RecipientCard } from "@qorechain/qoreseal";
import { bytesToString, hexToBytes, keccak256, type Hex } from "viem";

import { MAX_CARD_BYTES, checkSize } from "./limits";

export class NoCardError extends Error {
  constructor(readonly guardian: string) {
    super("This guardian hasn't set up their encryption key yet.");
    this.name = "NoCardError";
  }
}

/**
 * Parses card bytes (as published) after checking their size and hash, and
 * that the card belongs to the account that published it (`expectedAddress`,
 * qor1), so nobody can publish another account's card as their own.
 */
export function parseCard(cardHex: Hex, expectedHash: Hex, expectedAddress: string): RecipientCard {
  const bytes = hexToBytes(cardHex);
  checkSize(bytes.length, MAX_CARD_BYTES, "card");
  if (keccak256(bytes) !== expectedHash) throw new Error("The published card doesn't match the registry's record.");
  const card = JSON.parse(bytesToString(bytes)) as RecipientCard;
  if (card.version !== 1 || typeof card.address !== "string" || typeof card.x25519PublicKey !== "string") {
    throw new Error("This isn't a QoreSeal recipient card.");
  }
  if (card.address !== expectedAddress) {
    throw new Error("This card belongs to another account than the one that published it.");
  }
  return card;
}

/** The card text a guardian's key tool wrote, checked for size and shape before publishing. */
export function cardBytesFromFile(text: string): Uint8Array {
  const bytes = new TextEncoder().encode(text.trim());
  checkSize(bytes.length, MAX_CARD_BYTES, "card");
  const card = JSON.parse(text) as Partial<RecipientCard>;
  if (card.version !== 1 || card.chainId !== "qorechain-diana" || !card.signature) {
    throw new Error("This isn't a Symbolon card for the QoreChain testnet.");
  }
  return bytes;
}

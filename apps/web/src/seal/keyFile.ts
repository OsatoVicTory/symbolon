/**
 * Key files: a guardian's (written by the key tool) and a new device's
 * recovery key file. Both hold only a 32-byte seed; the key pairs are derived
 * in memory. Files are size-checked before parsing, envelopes before opening.
 */
import { open, sealKeysFromSeed, type SealKeyPair } from "@qorechain/qoreseal";

import { COSMOS_CHAIN_ID, MAX_KEY_FILE_BYTES, MAX_SHARE_BYTES, SEAL_PURPOSE, checkSize } from "./limits";

export type KeyFileKind = "symbolon-key-file" | "symbolon-recovery-key";

export interface ParsedKeyFile {
  kind: KeyFileKind;
  address?: string;
  keys: SealKeyPair;
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("This key file is damaged.");
  return Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
}

export function parseKeyFile(text: string, expected: KeyFileKind): ParsedKeyFile {
  checkSize(new TextEncoder().encode(text).length, MAX_KEY_FILE_BYTES, "key file");
  let f: { kind?: string; version?: number; chainId?: string; address?: string; seed?: string };
  try {
    f = JSON.parse(text);
  } catch {
    throw new Error("This isn't a Symbolon key file.");
  }
  if (f.kind !== expected || f.version !== 1 || typeof f.seed !== "string") {
    throw new Error(expected === "symbolon-recovery-key" ? "This isn't a Symbolon recovery key file." : "This isn't a Symbolon key file.");
  }
  if (f.chainId !== COSMOS_CHAIN_ID) throw new Error("This key file is for another network.");
  return { kind: expected, address: f.address, keys: sealKeysFromSeed(hexToBytes(f.seed)) };
}

/** Opens an envelope sealed with Symbolon's purpose string. */
export function openEnvelope(envelope: Uint8Array, keys: SealKeyPair): Uint8Array {
  checkSize(envelope.length, MAX_SHARE_BYTES, "sealed share");
  return open({ chainId: COSMOS_CHAIN_ID, purpose: SEAL_PURPOSE, envelope, keys });
}

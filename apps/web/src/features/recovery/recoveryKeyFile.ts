/**
 * The new device's recovery key: a fresh key pair made in the browser. Its
 * public half (ML-KEM-1024 key followed by the X25519 key, 1,600 bytes) goes
 * into the recovery request; the seed is saved as a file the user keeps.
 */
import { generateSealKeys, recipientOf, type SealKeyPair, type SealRecipient } from "@qorechain/qoreseal";
import { bytesToHex, hexToBytes, keccak256, type Hex } from "viem";

import { COSMOS_CHAIN_ID } from "../../seal/limits";

export const RECOVERY_KEY_BYTES = 1600;

export function recoveryPublicKey(keys: Pick<SealKeyPair, "mlkemPublicKey" | "x25519PublicKey">): Hex {
  const out = new Uint8Array(RECOVERY_KEY_BYTES);
  out.set(keys.mlkemPublicKey, 0);
  out.set(keys.x25519PublicKey, 1568);
  return bytesToHex(out);
}

/** The recipient a guardian re-seals to, read from the request's recovery key. */
export function recipientFromRecoveryKey(recoveryKey: Hex): SealRecipient {
  const bytes = hexToBytes(recoveryKey);
  if (bytes.length !== RECOVERY_KEY_BYTES) throw new Error("This recovery request's key is malformed.");
  return recipientOf({ mlkemPublicKey: bytes.slice(0, 1568), x25519PublicKey: bytes.slice(1568) });
}

export function newRecoveryKey(): { keys: SealKeyPair; publicKey: Hex; fileJson: string } {
  const keys = generateSealKeys();
  const fileJson = `${JSON.stringify(
    { kind: "symbolon-recovery-key", version: 1, chainId: COSMOS_CHAIN_ID, seed: bytesToHex(keys.seed).slice(2) },
    null,
    2,
  )}\n`;
  return { keys, publicKey: recoveryPublicKey(keys), fileJson };
}

export class WrongRecoveryKeyError extends Error {
  constructor() {
    super("This recovery key doesn't match the request.");
    this.name = "WrongRecoveryKeyError";
  }
}

/** Refuses a recovery key file whose public key isn't the request's. */
export function assertMatchesRequest(keys: SealKeyPair, requestKeyHash: Hex): void {
  if (keccak256(recoveryPublicKey(keys)) !== requestKeyHash) throw new WrongRecoveryKeyError();
}

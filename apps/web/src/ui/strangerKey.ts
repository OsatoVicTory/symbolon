/**
 * "Try a stranger's key": a fresh key pair made in this page tries to open
 * each sealed share with the same open call guardians use. It must fail.
 */
import { generateSealKeys, isQoreSealError } from "@qorechain/qoreseal";

import { openEnvelope } from "../seal/keyFile";

export interface StrangerResult {
  opened: boolean;
  /** The sealing library's error code, or the error's name. */
  code: string;
}

export function tryStrangerKey(envelopes: readonly Uint8Array[]): StrangerResult[] {
  const stranger = generateSealKeys();
  try {
    return envelopes.map((envelope) => {
      try {
        const out = openEnvelope(envelope, stranger);
        out.fill(0);
        return { opened: true, code: "OPENED" };
      } catch (err) {
        return { opened: false, code: isQoreSealError(err) ? err.code : ((err as Error)?.name ?? "Error") };
      }
    });
  } finally {
    stranger.seed.fill(0);
  }
}

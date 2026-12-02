/**
 * Re-seals a guardian's share to a recovery request's key. The recovery key
 * belongs to no account, so it is sealed to directly (no card); its 1,600
 * bytes are exactly what the request recorded on chain.
 */
import { seal } from "@qorechain/qoreseal";
import type { Hex } from "viem";

import { COSMOS_CHAIN_ID, MAX_SHARE_BYTES, SEAL_PURPOSE, checkSize } from "../../seal/limits";
import { recipientFromRecoveryKey } from "../recovery/recoveryKeyFile";

export function resealToRecoveryKey(share: Uint8Array, recoveryKey: Hex): Uint8Array {
  const envelope = seal({
    chainId: COSMOS_CHAIN_ID,
    purpose: SEAL_PURPOSE,
    recipients: [recipientFromRecoveryKey(recoveryKey)],
    plaintext: share,
  });
  checkSize(envelope.length, MAX_SHARE_BYTES, "re-sealed share");
  return envelope;
}

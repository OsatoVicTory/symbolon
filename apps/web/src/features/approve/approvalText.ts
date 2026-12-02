/**
 * The exact text a guardian signs in QoreX to approve a recovery request.
 * `ApprovalText.sol` builds the same bytes; both are tested against the
 * shared vectors.
 */

export interface Approval {
  chainId: bigint;
  registry: string;
  guardian: string;
  backupId: bigint;
  requestId: bigint;
  recoveryKeyHash: string;
  resealedHash: string;
  nonce: bigint;
  expiry: bigint;
}

function addr(a: string): string {
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new Error(`Not an address: ${a}`);
  return a.toLowerCase();
}

function b32(h: string): string {
  if (!/^0x[0-9a-fA-F]{64}$/.test(h)) throw new Error(`Not a 32-byte hash: ${h}`);
  return h.toLowerCase();
}

function dec(n: bigint): string {
  if (n < 0n) throw new Error("Numbers in signed texts are never negative");
  return n.toString(10);
}

/** `symbolon-v1|approve|<chainId>|<registry>|<guardian>|<backupId>|<requestId>|<recoveryKeyHash>|<resealedHash>|<nonce>|<expiry>` */
export function approvalText(a: Approval): string {
  return [
    "symbolon-v1",
    "approve",
    dec(a.chainId),
    addr(a.registry),
    addr(a.guardian),
    dec(a.backupId),
    dec(a.requestId),
    b32(a.recoveryKeyHash),
    b32(a.resealedHash),
    dec(a.nonce),
    dec(a.expiry),
  ].join("|");
}

export function randomNonce(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return BigInt(`0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`);
}

import { keccak256 } from "viem";
import { describe, expect, it } from "vitest";

import { resealToRecoveryKey } from "../src/features/approve/reseal";
import { assertMatchesRequest, newRecoveryKey, recipientFromRecoveryKey } from "../src/features/recovery/recoveryKeyFile";
import { openEnvelope, parseKeyFile } from "../src/seal/keyFile";

describe("recovery key files", () => {
  it("round-trip through the saved file", () => {
    const k = newRecoveryKey();
    expect((k.publicKey.length - 2) / 2).toBe(1600);
    const parsed = parseKeyFile(k.fileJson, "symbolon-recovery-key");
    expect(() => assertMatchesRequest(parsed.keys, keccak256(k.publicKey))).not.toThrow();
  });

  it("refuse a file that isn't the request's", () => {
    const a = newRecoveryKey();
    const b = newRecoveryKey();
    expect(() => assertMatchesRequest(parseKeyFile(b.fileJson, "symbolon-recovery-key").keys, keccak256(a.publicKey))).toThrow(
      "This recovery key doesn't match the request.",
    );
  });

  it("open a share a guardian re-sealed to the request's key", () => {
    const k = newRecoveryKey();
    const envelope = resealToRecoveryKey(new TextEncoder().encode("share"), k.publicKey);
    const keys = parseKeyFile(k.fileJson, "symbolon-recovery-key").keys;
    expect(new TextDecoder().decode(openEnvelope(envelope, keys))).toBe("share");
    expect(() => openEnvelope(envelope, newRecoveryKey().keys)).toThrow();
  });

  it("refuse a malformed recovery key", () => {
    expect(() => recipientFromRecoveryKey("0x1234")).toThrow(/malformed/);
  });
});

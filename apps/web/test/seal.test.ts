import { generateSealKeys, seal } from "@qorechain/qoreseal";
import { bytesToHex, keccak256, toHex } from "viem";
import { describe, expect, it } from "vitest";

import { cardBytesFromFile, parseCard } from "../src/seal/cards";
import { openEnvelope, parseKeyFile } from "../src/seal/keyFile";
import { COSMOS_CHAIN_ID, SEAL_PURPOSE } from "../src/seal/limits";

const keyFile = (seed: Uint8Array, kind = "symbolon-key-file", chainId = COSMOS_CHAIN_ID) =>
  JSON.stringify({ kind, version: 1, chainId, address: "qor1x", seed: bytesToHex(seed).slice(2) });

describe("key files", () => {
  it("derive the same keys as the seed", () => {
    const keys = generateSealKeys();
    const parsed = parseKeyFile(keyFile(keys.seed), "symbolon-key-file");
    expect(bytesToHex(parsed.keys.mlkemPublicKey)).toBe(bytesToHex(keys.mlkemPublicKey));
  });

  it("refuse other kinds, other networks, damage and oversized files", () => {
    const { seed } = generateSealKeys();
    expect(() => parseKeyFile(keyFile(seed, "symbolon-recovery-key"), "symbolon-key-file")).toThrow(/isn't a Symbolon key file/);
    expect(() => parseKeyFile(keyFile(seed, "symbolon-key-file", "qorechain-vladi"), "symbolon-key-file")).toThrow(/another network/);
    expect(() => parseKeyFile('{"kind":"symbolon-key-file","version":1,"chainId":"qorechain-diana","seed":"zz"}', "symbolon-key-file")).toThrow(/damaged/);
    expect(() => parseKeyFile("x".repeat(64 * 1024 + 1), "symbolon-key-file")).toThrow(/larger than/);
  });

  it("open an envelope sealed to them, and not one sealed to someone else", () => {
    const mine = generateSealKeys();
    const other = generateSealKeys();
    const envelope = seal({ chainId: COSMOS_CHAIN_ID, purpose: SEAL_PURPOSE, recipients: [mine], plaintext: new TextEncoder().encode("share") });
    expect(new TextDecoder().decode(openEnvelope(envelope, mine))).toBe("share");
    expect(() => openEnvelope(envelope, other)).toThrow();
  });

  it("refuse an oversized envelope before opening", () => {
    expect(() => openEnvelope(new Uint8Array(16 * 1024 + 1), generateSealKeys())).toThrow(/larger than/);
  });

  it("refuse an envelope sealed for another purpose", () => {
    const keys = generateSealKeys();
    const envelope = seal({ chainId: COSMOS_CHAIN_ID, purpose: "other/v1", recipients: [keys], plaintext: new Uint8Array([1]) });
    expect(() => openEnvelope(envelope, keys)).toThrow();
  });
});

describe("cards", () => {
  const card = { version: 1, chainId: "qorechain-diana", address: "qor1guardian", mlkemKeySha3: "00", x25519PublicKey: "11", issuedAt: "2026-12-02T00:00:00Z", signature: {} };
  const hex = toHex(JSON.stringify(card));

  it("parse when the hash and the publisher match", () => {
    expect(parseCard(hex, keccak256(hex), "qor1guardian").address).toBe("qor1guardian");
  });

  it("refuse a card whose hash isn't the registry's", () => {
    expect(() => parseCard(hex, keccak256("0x00"), "qor1guardian")).toThrow(/doesn't match/);
  });

  it("refuse another account's card published as one's own", () => {
    expect(() => parseCard(hex, keccak256(hex), "qor1someoneelse")).toThrow(/another account/);
  });

  it("refuse an oversized card before parsing", () => {
    const big = toHex(new Uint8Array(8 * 1024 + 1));
    expect(() => parseCard(big, keccak256(big), "qor1guardian")).toThrow(/larger than/);
    expect(() => cardBytesFromFile("x".repeat(8 * 1024 + 1))).toThrow(/larger than/);
  });
});

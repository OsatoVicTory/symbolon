import { generateSealKeys, seal } from "@qorechain/qoreseal";
import { describe, expect, it } from "vitest";

import { requestPhase, slotsFromBitmask, type BackupView, type RequestView } from "../src/chain/backupEvents";
import { logWindows } from "../src/chain/registryEvents";
import { tooEarlyText } from "../src/features/approve/GuardianApprove";
import { COSMOS_CHAIN_ID, SEAL_PURPOSE } from "../src/seal/limits";
import { timelineStops } from "../src/ui/RecoveryTimeline";
import { ringFor } from "../src/ui/ringState";
import { tryStrangerKey } from "../src/ui/strangerKey";

const hash = `0x${"ab".repeat(32)}` as const;
const request = (over: Partial<RequestView> = {}): RequestView => ({
  requestId: 0n,
  recoveryKeyHash: hash,
  requestedAt: 1000,
  opensAt: 1300,
  vetoed: false,
  approvedSlots: [],
  approvals: [],
  ...over,
});
const backup = (requests: RequestView[]): BackupView => ({
  backupId: 1n,
  owner: "0x0000000000000000000000000000000000000001",
  createdAt: 900,
  guardians: ["0x00000000000000000000000000000000000000a1", "0x00000000000000000000000000000000000000a2", "0x00000000000000000000000000000000000000a3"],
  shares: [],
  requests,
  readAt: 2000,
});

describe("event reads", () => {
  it("cover a block range in windows of at most 10,000 blocks", () => {
    expect(logWindows(100n, 100n)).toEqual([[100n, 100n]]);
    expect(logWindows(0n, 25_000n)).toEqual([
      [0n, 9_999n],
      [10_000n, 19_999n],
      [20_000n, 25_000n],
    ]);
    expect(logWindows(5n, 4n)).toEqual([]);
  });
});

describe("request state", () => {
  it("reads the approvals bitmask", () => {
    expect(slotsFromBitmask(0)).toEqual([]);
    expect(slotsFromBitmask(5)).toEqual([0, 2]);
    expect(slotsFromBitmask(7)).toEqual([0, 1, 2]);
  });

  it("moves from waiting to open to ready, and a veto wins", () => {
    expect(requestPhase(request(), 1100)).toBe("waiting");
    expect(requestPhase(request(), 1300)).toBe("open");
    expect(requestPhase(request({ approvedSlots: [0, 2] }), 1400)).toBe("ready");
    expect(requestPhase(request({ approvedSlots: [0, 2], vetoed: true }), 1400)).toBe("vetoed");
  });

  it("words the too-early refusal with the UTC time and date", () => {
    expect(tooEarlyText(Date.UTC(2026, 11, 3, 18, 0) / 1000)).toBe("Guardians can approve after 18:00 UTC on 3 Dec.");
  });
});

describe("guardian ring", () => {
  it("connects only the guardians who approved, and says the state in words", () => {
    const r = ringFor(backup([request({ approvedSlots: [0, 2] })]), request({ approvedSlots: [0, 2] }), 1400);
    expect(r.nodes.map((n) => n.state)).toEqual(["approved", "sealed", "approved"]);
    expect(r.device?.state).toBe("ready");
    expect(r.summary).toMatch(/2 of 2 approvals, ready to rebuild/);
  });

  it("shows a cancelled request with no approvals drawn", () => {
    const v = request({ requestId: 1n, vetoed: true });
    const r = ringFor(backup([v]), v, 1400);
    expect(r.nodes.every((n) => n.state === "sealed")).toBe(true);
    expect(r.device?.state).toBe("vetoed");
    expect(r.summary).toMatch(/the owner cancelled it/);
  });

  it("says when no recovery was requested", () => {
    expect(ringFor(backup([]), undefined, 0).summary).toMatch(/no recovery requested/);
  });
});

describe("recovery timeline", () => {
  it("prints the real times and the approval count", () => {
    const stops = timelineStops(request({ approvedSlots: [1] }), 1400, (s) => `G${s + 1}`);
    expect(stops.map((s) => s.name)).toEqual(["Requested", "Waiting period", "Approvals", "Rebuild"]);
    expect(stops[1].time).toMatch(/UTC/);
    expect(stops[2].word).toBe("1 of 2");
    expect(stops[3].word).toBe("Not yet");
  });
});

describe("a stranger's key", () => {
  it("opens none of the envelopes", () => {
    const owners = [generateSealKeys(), generateSealKeys(), generateSealKeys()];
    const envelopes = owners.map((k) =>
      seal({ chainId: COSMOS_CHAIN_ID, purpose: SEAL_PURPOSE, recipients: [k], plaintext: new TextEncoder().encode("share") }),
    );
    const results = tryStrangerKey(envelopes);
    expect(results).toHaveLength(3);
    expect(results.every((r) => !r.opened)).toBe(true);
  });
});

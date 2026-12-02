import { QoreSealError } from "@qorechain/qoreseal";
import { describe, expect, it } from "vitest";

import { registryAbi } from "../src/chain/generated/contracts";
import { SharesDontRebuildError } from "../src/features/backup/encryptAndSplit";
import { WrongRecoveryKeyError } from "../src/features/recovery/recoveryKeyFile";
import { QorexError } from "../src/qorex/wallet";
import { TooLargeError } from "../src/seal/limits";
import { CONTRACT_MESSAGES, refusalMessage } from "../src/ui/refusals";

const contractError = (errorName: string) => ({ shortMessage: "reverted", cause: { cause: { data: { errorName } } } });

describe("refusal messages", () => {
  it("cover every custom error in the registry's ABI", () => {
    const names = registryAbi.filter((x) => x.type === "error").map((x) => (x as { name: string }).name);
    for (const name of names) expect(CONTRACT_MESSAGES[name], name).toBeTruthy();
  });

  it("use the flow's wording", () => {
    expect(refusalMessage(contractError("NoCard"))).toBe("This guardian hasn't set up their encryption key yet.");
    expect(refusalMessage(contractError("IsVetoed"))).toBe("The owner cancelled this recovery request.");
    expect(refusalMessage(contractError("NotGuardian"))).toBe("Only this backup's guardians can approve.");
    expect(refusalMessage(contractError("Expired"))).toBe("This signed approval has expired. Sign it again.");
    expect(refusalMessage(contractError("GuardianKeyChanged"))).toBe(
      "This guardian's post-quantum key changed after the backup was made. Make a new backup with their new card.",
    );
    expect(refusalMessage(new WrongRecoveryKeyError())).toBe("This recovery key doesn't match the request.");
    expect(refusalMessage(new SharesDontRebuildError())).toBe("These shares don't rebuild the secret. Ask another guardian to approve.");
    expect(refusalMessage(new TooLargeError("key file", 1))).toBe("This file is too large to be a Symbolon key file or share.");
    expect(refusalMessage(new QorexError("declined", "x"))).toBe("You declined in QoreX. Nothing was sent.");
  });

  it("explain sealing failures without raw errors", () => {
    expect(refusalMessage(new QoreSealError("DECRYPTION_FAILED", "x"))).toMatch(/can't open this share/);
    expect(refusalMessage(new QoreSealError("CARD_INVALID", "x"))).toMatch(/card doesn't match/);
    expect(refusalMessage(new Error("0xdeadbeef"))).toBe("Something went wrong. Nothing was recorded. Try again.");
  });
});

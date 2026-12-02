/**
 * Every error the app can meet, mapped to one plain-English sentence.
 * Contract errors arrive as viem errors carrying the custom error's name.
 */
import { isQoreSealError } from "@qorechain/qoreseal";

import { RECOVERY_DELAY_SECONDS } from "../chain/generated/contracts";
import { QorexError } from "../qorex/wallet";

const TOO_LARGE = "This file is too large to be a Symbolon key file or share.";

export const CONTRACT_MESSAGES: Record<string, string> = {
  NoCard: "This guardian hasn't set up their encryption key yet.",
  BadGuardians: "Pick three different guardians, none of them yourself.",
  BackupNotFound: "This backup doesn't exist.",
  RequestNotFound: "This recovery request doesn't exist.",
  BadRecoveryKey: "This recovery key is malformed. Make a new one.",
  NotOwner: "Only the backup's owner can cancel a recovery request.",
  NotGuardian: "Only this backup's guardians can approve.",
  TooEarly: `Guardians can approve ${Math.round(RECOVERY_DELAY_SECONDS / 60)} minutes after the request, so the owner has time to cancel it.`,
  IsVetoed: "The owner cancelled this recovery request.",
  AlreadyApproved: "You've already approved this request.",
  NonceUsed: "This signed approval was already used. Sign it again.",
  Expired: "This signed approval has expired. Sign it again.",
  ExpiryTooFar: "This signed approval has expired. Sign it again.",
  ShareTooLarge: TOO_LARGE,
  CardTooLarge: TOO_LARGE,
  GuardianKeyChanged:
    "This guardian's post-quantum key changed after the backup was made. Make a new backup with their new card.",
  BadSignature: "This approval isn't signed by the guardian's post-quantum key.",
  BadSignatureLength: "This approval isn't signed by the guardian's post-quantum key.",
  TextTooLarge: "This approval can't be signed.",
  ReservedPrefix: "This approval can't be signed.",
  KeyNotRegistered: "This account has no post-quantum key yet. Send one transaction from QoreX first.",
  PossessionNotProven: "This account's post-quantum key wasn't registered with proof of possession, so it can't be used.",
  UnsupportedAlgorithm: "This account's post-quantum key isn't ML-DSA-87.",
  PrecompileInactive: "The post-quantum check isn't available on this network, so nothing was recorded.",
  PrecompileCallFailed: "The post-quantum check failed on the network, so nothing was recorded.",
};

const QOREX: Record<QorexError["kind"], string> = {
  missing: "Install QoreX to continue. It holds your post-quantum key.",
  outdated: "Update QoreX: this version can't do that yet.",
  declined: "You declined in QoreX. Nothing was sent.",
  refused: "QoreX wouldn't do this from a website.",
  failed: "QoreX couldn't finish. Try again.",
  badSignature: "QoreX didn't return a post-quantum signature. Update QoreX and try again.",
};

const PLAIN_ERRORS = new Set(["NoCardError", "WrongRecoveryKeyError", "SharesDontRebuildError", "NotEligibleError"]);

function errorName(err: unknown): string | undefined {
  let e = err as { data?: { errorName?: string }; cause?: unknown } | undefined;
  for (let i = 0; e && i < 8; i++) {
    if (e.data?.errorName) return e.data.errorName;
    e = e.cause as typeof e;
  }
  return undefined;
}

export function refusalMessage(err: unknown): string {
  if (err instanceof QorexError) return QOREX[err.kind];
  const name = (err as Error)?.name;
  if (name === "TooLargeError") return TOO_LARGE;
  if (name === "SharesDontRebuildError") return "These shares don't rebuild the secret. Ask another guardian to approve.";
  if (name && PLAIN_ERRORS.has(name)) return (err as Error).message;
  if (isQoreSealError(err, "NOT_A_RECIPIENT") || isQoreSealError(err, "DECRYPTION_FAILED")) {
    return "This key file can't open this share. Check you loaded the right file.";
  }
  if (isQoreSealError(err, "CARD_INVALID")) return "This guardian's card doesn't match their keys on chain. Ask them to run the key tool again.";
  if (isQoreSealError(err, "KEM_KEY_NOT_REGISTERED")) return "This guardian hasn't set up their encryption key yet.";
  if (isQoreSealError(err)) return "The encryption step failed. Nothing was recorded.";
  const contract = errorName(err);
  if (contract && CONTRACT_MESSAGES[contract]) return CONTRACT_MESSAGES[contract];
  const msg = (err as { shortMessage?: string; message?: string })?.shortMessage ?? (err as Error)?.message ?? "";
  if (/user rejected|denied|4001/i.test(msg)) return QOREX.declined;
  if (/insufficient funds/i.test(msg)) return "This account doesn't have enough QOR for the fee.";
  return "Something went wrong. Nothing was recorded. Try again.";
}

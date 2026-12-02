import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { bytesToHex, hexToBytes, keccak256, type Hex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";

import { useNative } from "../../app/Layout";
import { requestPhase } from "../../chain/backupEvents";
import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { registryEvents } from "../../chain/registryEvents";
import { signText } from "../../qorex/wallet";
import { openEnvelope, parseKeyFile } from "../../seal/keyFile";
import { MAX_KEY_FILE_BYTES, readSmallFile } from "../../seal/limits";
import { CheckPhrase } from "../../ui/CheckPhrase";
import { FilePicker } from "../../ui/FilePicker";
import { GuardianRing } from "../../ui/GuardianRing";
import { HowChecked } from "../../ui/HowChecked";
import { Notice } from "../../ui/Notice";
import { PageHead, StepBlock } from "../../ui/PageHead";
import { localTime } from "../../ui/format";
import { refusalMessage } from "../../ui/refusals";
import { ringFor } from "../../ui/ringState";
import { useBackup, useNow } from "../activity/useBackup";
import { approvalText, randomNonce } from "./approvalText";
import { resealToRecoveryKey } from "./reseal";

/** How long a signed approval stays valid; the registry allows at most an hour. */
const SIGNATURE_LIFETIME_SECONDS = 600n;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Guardians can approve after 18:00 UTC on 3 Dec." */
export function tooEarlyText(opensAt: number): string {
  const d = new Date(opensAt * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `Guardians can approve after ${hh}:${mm} UTC on ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}.`;
}

function Pick() {
  const navigate = useNavigate();
  const [b, setB] = useState("");
  const [r, setR] = useState("");
  function go(e: FormEvent) {
    e.preventDefault();
    if (b && r) navigate(`/guardian/approve/${b}/${r}`);
  }
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <PageHead eyebrow="For guardians" title="Approve a recovery">
        The owner sends you a link with both numbers. If you only have the numbers, enter them here.
      </PageHead>
      <form className="panel grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={go}>
        <div>
          <label htmlFor="b" className="field-label">
            Backup number
          </label>
          <input id="b" className="field field-mono" inputMode="numeric" value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ""))} />
        </div>
        <div>
          <label htmlFor="r" className="field-label">
            Request number
          </label>
          <input id="r" className="field field-mono" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value.replace(/\D/g, ""))} />
        </div>
        <button className="btn btn-primary" disabled={!b || !r}>
          Continue
        </button>
      </form>
    </section>
  );
}

export function GuardianApprove() {
  const params = useParams();
  const ok = (s?: string) => Boolean(s && /^\d{1,30}$/.test(s));
  if (!ok(params.backupId) || !ok(params.requestId)) return <Pick />;
  return <Approve backupId={params.backupId!} requestId={params.requestId!} />;
}

function Approve({ backupId, requestId }: { backupId: string; requestId: string }) {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { address: nativeAddress, connect } = useNative();
  const { data: backup, error: readError, reload } = useBackup(BigInt(backupId));
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function approve(file: File) {
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    setResult(null);
    try {
      const id = BigInt(backupId);
      const rid = BigInt(requestId);
      const guardian = walletClient.account.address;
      const backup = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getBackup", args: [id] });
      const slot = backup.guardians.findIndex((g) => g.toLowerCase() === guardian.toLowerCase());
      if (slot < 0) throw Object.assign(new Error("Only this backup's guardians can approve."), { name: "NotEligibleError" });
      const req = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getRequest", args: [id, rid] });
      if (req.vetoed) throw Object.assign(new Error("The owner cancelled this recovery request."), { name: "NotEligibleError" });

      const { keys } = parseKeyFile(await readSmallFile(file, MAX_KEY_FILE_BYTES, "key file"), "symbolon-key-file");
      const created = (await registryEvents(publicClient, "BackupCreated")).find((l) => l.args.backupId === id);
      const requested = (await registryEvents(publicClient, "RecoveryRequested")).find((l) => l.args.backupId === id && l.args.requestId === rid);
      if (!created || !requested) throw new Error("missing events");
      const sealed = hexToBytes(created.args.sealedShares[slot]);
      if (keccak256(sealed) !== backup.shareHashes[slot]) throw new Error("share hash mismatch");
      const share = openEnvelope(sealed, keys);
      const resealed = resealToRecoveryKey(share, requested.args.recoveryKey);
      share.fill(0);

      const block = await publicClient.getBlock();
      const nonce = randomNonce();
      const expiry = block.timestamp + SIGNATURE_LIFETIME_SECONDS;
      const text = approvalText({
        chainId: 9800n,
        registry: REGISTRY_ADDRESS,
        guardian,
        backupId: id,
        requestId: rid,
        recoveryKeyHash: req.recoveryKeyHash,
        resealedHash: keccak256(resealed),
        nonce,
        expiry,
      });
      const signer = nativeAddress ?? (await connect());
      if (!signer) return;
      const signature = await signText(signer, text);
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "approve",
        args: [id, rid, bytesToHex(resealed) as Hex, nonce, expiry, signature],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      await publicClient.waitForTransactionReceipt({ hash });
      setResult({ kind: "success", text: `Approved (transaction ${hash}). Your part is sealed to the new device's recovery key only.` });
      void reload();
    } catch (err) {
      setResult({ kind: "error", text: refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const request = backup?.requests.find((r) => r.requestId.toString() === requestId);
  const account = walletClient?.account.address.toLowerCase();
  const you = backup && account ? backup.guardians.findIndex((g) => g.toLowerCase() === account) : -1;
  const phase = request ? requestPhase(request, now) : undefined;
  const alreadyApproved = request && you >= 0 && request.approvedSlots.includes(you);
  const blocked = phase === "vetoed" || (account !== undefined && you < 0 && Boolean(backup)) || alreadyApproved;

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <PageHead eyebrow="For guardians" title="Approve a recovery">
            Backup #{backupId} · request #{requestId}. Approving opens your part with your key file, here in the page, re-seals it to the new
            device's recovery key, and signs the approval with your post-quantum key in QoreX.
          </PageHead>

          {readError && <Notice kind="error">{readError}</Notice>}
          {backup && !request && <Notice kind="error">This recovery request doesn't exist.</Notice>}
          {phase === "vetoed" && (
            <Notice kind="error" title="The owner cancelled this recovery request.">
              No action needed.
            </Notice>
          )}
          {account && backup && you < 0 && <Notice kind="error">Only this backup's guardians can approve.</Notice>}
          {alreadyApproved && <Notice kind="success">You've already approved this request. Nothing more to do.</Notice>}
          {phase === "ready" && !alreadyApproved && (
            <Notice kind="success">This request already has the 2 approvals it needs. You can still add yours.</Notice>
          )}
          {phase === "waiting" && request && (
            <Notice kind="pending">
              {tooEarlyText(request.opensAt)} (your time: {localTime(request.opensAt)}) You can do steps 1 and 2 now.
            </Notice>
          )}

          {request && (
            <div className="space-y-5">
              <StepBlock n={1} title="Check it's really them" done={checked}>
                <p className="text-ink-2">Call the owner. Approve only if they read you these same characters:</p>
                <p>
                  <CheckPhrase recoveryKeyHash={request.recoveryKeyHash} />
                </p>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ink">
                  <input
                    type="checkbox"
                    className="size-5 accent-[var(--color-signal)]"
                    checked={checked}
                    disabled={Boolean(blocked)}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  They read me the same characters
                </label>
              </StepBlock>

              <StepBlock n={2} title="Pick your key file" done={Boolean(file)}>
                <FilePicker
                  label="Pick your key file"
                  hint="The private key file the key tool wrote when you set up as a guardian. It's opened only in this page."
                  disabled={busy || Boolean(blocked)}
                  picked={file?.name ?? null}
                  onFile={setFile}
                />
              </StepBlock>

              <StepBlock n={3} title="Sign and send">
                <p className="text-ink-2">QoreX will ask twice: sign the approval, then send it.</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !checked || !file || Boolean(blocked) || phase === "waiting"}
                  onClick={() => file && void approve(file)}
                >
                  {busy ? "Approving…" : "Approve this recovery"}
                </button>
                {!checked && !blocked && <p className="text-sm text-muted">Tick the box once the owner has read you the characters.</p>}
                {result && <Notice kind={result.kind}>{result.text}</Notice>}
                {result?.kind === "success" && (
                  <p className="text-sm text-ink-2">Tell the owner you've approved. Your share was re-sealed to their new device; it never left this page unsealed.</p>
                )}
              </StepBlock>
              <HowChecked>
                <p>
                  Your share is opened with your key file in this page, re-sealed with ML-KEM-1024 + X25519 to the recovery key in the request,
                  and only the re-sealed bytes are sent.
                </p>
                <p>
                  QoreX signs an approval text that names this backup, this request, the request's recovery key hash, your address and an
                  expiry, with your ML-DSA-87 key. The contract rebuilds the text and checks the signature with the pqcVerify precompile.
                </p>
              </HowChecked>
            </div>
          )}
          {!backup && !readError && (
            <p className="panel p-6 font-mono text-sm text-muted" role="status">
              Reading QoreChain…
            </p>
          )}
        </div>
        {backup && request && (
          <aside className="lg:pt-24" aria-label="This backup's guardians">
            <div className="panel p-5 lg:sticky lg:top-36">
              <GuardianRing {...ringFor(backup, request, now, { you: you >= 0 ? you : undefined })} />
              {you >= 0 && <p className="mt-2 text-center text-sm text-muted">You are guardian {you + 1}.</p>}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}

import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { keccak256, parseEventLogs, type Hex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";

import { DEMO_WAIT } from "../../app/Layout";
import { RECOVERY_DELAY_SECONDS, REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { parseKeyFile } from "../../seal/keyFile";
import { MAX_KEY_FILE_BYTES, readSmallFile } from "../../seal/limits";
import { AddressFull } from "../../ui/AddressFull";
import { CheckPhrase } from "../../ui/CheckPhrase";
import { FilePicker } from "../../ui/FilePicker";
import { Notice } from "../../ui/Notice";
import { CopyButton, PageHead, StepBlock } from "../../ui/PageHead";
import { TxLink } from "../../ui/TxLink";
import { duration, utc } from "../../ui/format";
import { refusalMessage } from "../../ui/refusals";
import { useBackup } from "../activity/useBackup";
import { newRecoveryKey, recoveryPublicKey } from "./recoveryKeyFile";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const recoveryFileName = (backupId: string) => `symbolon-recovery-key-${backupId}.json`;

export function RequestRecovery() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [backupId, setBackupId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const key = useRef<{ publicKey: Hex; forBackup: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [repicked, setRepicked] = useState<"ok" | "wrong" | null>(null);
  const [sent, setSent] = useState<{ backupId: string; requestId: string; hash: Hex; phraseHash: Hex; at: number } | null>(null);
  const { data: backup, error: readError } = useBackup(backupId ? BigInt(backupId) : null);

  function makeKey() {
    const k = newRecoveryKey();
    download(recoveryFileName(backupId), k.fileJson);
    key.current = { publicKey: k.publicKey, forBackup: backupId };
    k.keys.seed.fill(0);
    setSaved(true);
    setRepicked(null);
  }

  async function repick(f: File) {
    try {
      const { keys } = parseKeyFile(await readSmallFile(f, MAX_KEY_FILE_BYTES, "key file"), "symbolon-recovery-key");
      setRepicked(key.current && recoveryPublicKey(keys) === key.current.publicKey ? "ok" : "wrong");
    } catch {
      setRepicked("wrong");
    }
  }

  async function request() {
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX to pay for the request." });
    if (!key.current) return;
    setBusy(true);
    setResult(null);
    try {
      const id = BigInt(backupId);
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "requestRecovery",
        args: [id, key.current.publicKey],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: registryAbi, logs: receipt.logs, eventName: "RecoveryRequested" });
      const mins = Math.round(RECOVERY_DELAY_SECONDS / 60);
      setResult({
        kind: "success",
        text: `Request ${ev?.args.requestId ?? ""} for backup ${id} is recorded (transaction ${hash}). Your guardians can approve in ${mins} minutes. Keep the recovery key file you just saved.`,
      });
      if (ev)
        setSent({
          backupId,
          requestId: ev.args.requestId.toString(),
          hash,
          phraseHash: keccak256(key.current.publicKey),
          at: Math.floor(Date.now() / 1000),
        });
    } catch (err) {
      const text = refusalMessage(err);
      setResult({ kind: "error", text: /declined/.test(text) ? `${text} Your recovery key file is still valid for a new try.` : text });
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    const approveLink = `${window.location.origin}/guardian/approve/${sent.backupId}/${sent.requestId}`;
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <PageHead eyebrow="Request sent" title={`Request #${sent.requestId}`}>
          Recovery requested for backup #{sent.backupId}.
        </PageHead>
        {result && <Notice kind="success">{result.text}</Notice>}
        <div className="panel space-y-4 p-6">
          <p className="text-ink-2">Your check phrase:</p>
          <CheckPhrase recoveryKeyHash={sent.phraseHash} />
          <p className="text-ink-2">Call each guardian. Read them this phrase. Then send them the approve link:</p>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line-2 bg-ground p-3">
            <code className="min-w-0 flex-1 font-mono text-sm break-all">{approveLink}</code>
            <CopyButton text={approveLink} label="Copy approve link" />
          </div>
          <p className="text-sm text-muted">
            Guardians can approve after {utc(sent.at + RECOVERY_DELAY_SECONDS)} (about {duration(RECOVERY_DELAY_SECONDS)} from now).{" "}
            <TxLink hash={sent.hash} />
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={`/recover/${sent.backupId}/${sent.requestId}`} className="btn btn-primary">
            Go to the rebuild page <ArrowRight aria-hidden size={16} />
          </Link>
          <span className="self-center text-sm text-muted">Bookmark it, and use it on this same device.</span>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <PageHead eyebrow="New device" title="Recover your secret">
        <ol className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono text-sm text-ink-2">
          <li>① Ask</li>
          <li>② Wait {DEMO_WAIT ? duration(RECOVERY_DELAY_SECONDS) : "48 hours"}</li>
          <li>③ 2 guardians approve</li>
          <li>④ Open it here</li>
        </ol>
      </PageHead>
      {DEMO_WAIT && <p className="-mt-4 mb-6 font-mono text-xs text-muted">DEMO: wait shortened to {duration(RECOVERY_DELAY_SECONDS)} (48 hours in production).</p>}

      <div className="space-y-5">
        <StepBlock n={1} title="Which backup?" done={Boolean(backup)}>
          <div>
            <label htmlFor="b" className="field-label">
              Backup number <span className="text-muted">(from your recovery sheet)</span>
            </label>
            <input
              id="b"
              className="field field-mono max-w-[14rem]"
              inputMode="numeric"
              autoComplete="off"
              value={backupId}
              onChange={(e) => {
                setBackupId(e.target.value.replace(/\D/g, ""));
                setSaved(false);
                setRepicked(null);
                key.current = null;
              }}
            />
          </div>
          {readError && <Notice kind="error">{readError}</Notice>}
          {backup && (
            <div className="rounded-lg border border-line-2 p-3 text-sm">
              <p className="text-ink-2">Backup #{backup.backupId.toString()} · is this yours? Its guardians:</p>
              <ul className="mt-2 space-y-1">
                {backup.guardians.map((g, i) => (
                  <li key={g}>
                    <span className="font-mono text-xs text-muted">G{i + 1}</span> <AddressFull address={g} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </StepBlock>

        <StepBlock n={2} title="Make a recovery key for this device" done={repicked === "ok"}>
          <p className="text-ink-2">
            This page makes a fresh recovery key and saves it as a file. Your guardians re-seal their parts to it, and only that file can open
            them.
          </p>
          <button type="button" className="btn btn-secondary" disabled={!backup || busy} onClick={makeKey}>
            {saved ? "Make a new one instead" : "Make and save recovery key file"}
          </button>
          {saved && <p className="text-sm text-success">Saved as {recoveryFileName(backupId)} ✓</p>}
          {saved && (
            <>
              <p className="text-ink-2">Pick it again to prove you can find it:</p>
              <FilePicker
                label="Pick the saved file"
                hint={`Look in your downloads for ${recoveryFileName(backupId)}.`}
                picked={repicked === "ok" ? recoveryFileName(backupId) : null}
                onFile={(f) => void repick(f)}
              />
              {repicked === "ok" && <p className="text-sm text-success">✓ Found. Keep this file until your secret is rebuilt.</p>}
              {repicked === "wrong" && <Notice kind="error">This isn't the recovery key file you just saved. Pick {recoveryFileName(backupId)}.</Notice>}
            </>
          )}
          <p className="text-sm text-muted">
            Without this file, this request can't be finished. You can start a new request, which starts a new waiting period.
          </p>
        </StepBlock>

        <StepBlock n={3} title="Send the request">
          <p className="text-ink-2">QoreX will ask you to send one transaction. The owner's account can cancel a request it didn't make.</p>
          <button type="button" className="btn btn-primary" disabled={busy || !backup || repicked !== "ok"} onClick={() => void request()}>
            {busy ? "Sending…" : "Send recovery request"}
          </button>
          {repicked !== "ok" && <p className="text-sm text-muted">Pick the saved file to continue.</p>}
          {result && <Notice kind={result.kind}>{result.text}</Notice>}
        </StepBlock>
      </div>
      <p className="mt-8 text-sm text-muted">
        Guardians approved?{" "}
        <Link className="link" to="/recover/rebuild">
          Rebuild the secret
        </Link>
        .
      </p>
    </section>
  );
}

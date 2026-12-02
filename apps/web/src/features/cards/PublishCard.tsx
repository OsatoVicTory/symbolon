import { CircleCheck, CircleX, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { bytesToHex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";
import { evmToQor } from "@qorechain/sdk";

import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { latestCard } from "../../chain/registryEvents";
import { cardBytesFromFile } from "../../seal/cards";
import { MAX_CARD_BYTES, readSmallFile } from "../../seal/limits";
import { FilePicker } from "../../ui/FilePicker";
import { HowChecked } from "../../ui/HowChecked";
import { Notice } from "../../ui/Notice";
import { CopyButton, PageHead, StepBlock } from "../../ui/PageHead";
import { TxLink } from "../../ui/TxLink";
import { refusalMessage } from "../../ui/refusals";

export const KEY_TOOL_COMMAND = "pnpm --filter keys keys register";

export function PublishCard() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [file, setFile] = useState<{ file: File; address: string | null } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [already, setAlready] = useState(false);

  const account = walletClient?.account.address;
  useEffect(() => {
    setAlready(false);
    if (!publicClient || !account) return;
    let live = true;
    latestCard(publicClient, account)
      .then((ev) => live && setAlready(Boolean(ev)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [publicClient, account]);

  async function pick(f: File) {
    setFileError(null);
    setResult(null);
    try {
      const text = await readSmallFile(f, MAX_CARD_BYTES, "card");
      cardBytesFromFile(text);
      const address = (JSON.parse(text) as { address?: unknown }).address;
      setFile({ file: f, address: typeof address === "string" ? address : null });
    } catch (err) {
      setFile(null);
      setFileError(err instanceof Error && /Symbolon card/.test(err.message) ? err.message : "This file isn't a Symbolon card. Pick the card.json the key tool wrote.");
    }
  }

  async function publish(f: File) {
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    setResult(null);
    try {
      const bytes = cardBytesFromFile(await readSmallFile(f, MAX_CARD_BYTES, "card"));
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "publishCard",
        args: [bytesToHex(bytes)],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      await publicClient.waitForTransactionReceipt({ hash });
      setDone(hash);
      setResult({ kind: "success", text: `Your card is published (transaction ${hash}). Owners can now pick you as a guardian.` });
    } catch (err) {
      setResult({ kind: "error", text: err instanceof Error && /Symbolon card/.test(err.message) ? err.message : refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const connectedQor = account ? evmToQor(account) : null;
  const mismatch = file?.address && connectedQor && file.address !== connectedQor;

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <PageHead eyebrow="For guardians" title="Be a guardian">
        Someone trusts you to hold one sealed piece of their backup. You can't open their secret or touch their funds.
      </PageHead>
      {already && !done && <Notice kind="success">Your card is already on chain. Nothing more to do, unless you made new keys.</Notice>}

      <div className="space-y-5">
        <StepBlock n={1} title="Make your key (on a computer)">
          <p className="text-ink-2">Run the key tool on your own computer, in the Symbolon repository:</p>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line-2 bg-ground p-3">
            <Terminal aria-hidden size={16} className="text-signal" />
            <code className="min-w-0 flex-1 font-mono text-sm break-all text-ink">{KEY_TOOL_COMMAND}</code>
            <CopyButton text={KEY_TOOL_COMMAND} label="Copy command" />
          </div>
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2 text-ink-2">
              <CircleCheck aria-hidden size={16} className="mt-0.5 shrink-0 text-success" />
              <span>It asks for your QoreX recovery phrase in the terminal (hidden, never saved), never on a web page.</span>
            </li>
            <li className="flex gap-2 text-ink-2">
              <CircleCheck aria-hidden size={16} className="mt-0.5 shrink-0 text-success" />
              <span>
                It registers your encryption key on QoreChain and writes <code className="font-mono">card.json</code> (public) and your key
                file (private: keep it safe).
              </span>
            </li>
            <li className="flex gap-2 text-ink-2">
              <CircleX aria-hidden size={16} className="mt-0.5 shrink-0 text-danger" />
              <span>It never sends your recovery phrase or key file anywhere.</span>
            </li>
          </ul>
          <HowChecked title="What it does, in detail">
            <p>
              The key tool registers your ML-DSA-87 signing key (with proof of possession) and your ML-KEM-1024 encryption key on QoreChain,
              then signs a card that binds that encryption key to your account. Owners' pages check that card before sealing a share to
              you.
            </p>
            <p>You load the key file in this site only when you approve a recovery; it opens your share inside the page.</p>
          </HowChecked>
        </StepBlock>

        <StepBlock n={2} title="Pick card.json" done={Boolean(file)}>
          <FilePicker
            label="Drop card.json here or pick it"
            hint="Pick the card.json the key tool wrote."
            disabled={busy}
            picked={file ? file.file.name : null}
            onFile={(f) => void pick(f)}
          />
          {fileError && <Notice kind="error">{fileError}</Notice>}
          {file?.address && (
            <p className="text-sm text-ink-2">
              Card for <code className="font-mono break-all">{file.address}</code>{" "}
              {connectedQor && !mismatch && <span className="text-success">✓ matches QoreX</span>}
            </p>
          )}
          {mismatch && (
            <Notice kind="error">
              This card belongs to {file?.address} but QoreX is connected as {connectedQor}. Switch account in QoreX.
            </Notice>
          )}
        </StepBlock>

        <StepBlock n={3} title="Publish" done={Boolean(done)}>
          <p className="text-ink-2">QoreX will ask you to send one transaction.</p>
          <button type="button" className="btn btn-primary" disabled={busy || !file || Boolean(mismatch)} onClick={() => file && void publish(file.file)}>
            {busy ? "Publishing…" : "Publish my card"}
          </button>
          {result && <Notice kind={result.kind}>{result.text}</Notice>}
          {done && (
            <p className="text-sm text-ink-2">
              Your card is on chain ✓ <TxLink hash={done} />. Tell the owner you're ready. Keep your key file safe: you'll need it if they ever
              ask you to approve a recovery.
            </p>
          )}
        </StepBlock>
      </div>
      <p className="mt-8 text-sm text-muted">
        Already set up and asked to approve?{" "}
        <Link className="link" to="/guardian/approve">
          Approve a recovery
        </Link>
      </p>
    </section>
  );
}

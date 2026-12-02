import { useState, type FormEvent } from "react";
import { bytesToHex, isAddress, parseEventLogs, type Hex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";
import { evmToQor } from "@qorechain/sdk";

import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { latestCard } from "../../chain/registryEvents";
import { NoCardError, parseCard } from "../../seal/cards";
import { sealShares } from "../../seal/sealShares";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { encryptAndSplit, shareBytes } from "./encryptAndSplit";

export function CreateBackup() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [guardians, setGuardians] = useState(["", "", ""]);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    setResult(null);
    try {
      const addrs = guardians.map((g) => g.trim());
      if (!addrs.every((a) => isAddress(a))) throw new Error("Enter each guardian's 0x address.");
      setStep("Checking the guardians' cards…");
      const cards = await Promise.all(
        addrs.map(async (g) => {
          const ev = await latestCard(publicClient, g);
          if (!ev) throw new NoCardError(g);
          const hash = (await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "cardHash", args: [g as Hex] })) as Hex;
          return parseCard(ev.args.card, hash, evmToQor(g));
        }),
      );
      setStep("Encrypting and sealing…");
      const next = (await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "backupCount" })) + 1n;
      const shares = await encryptAndSplit(secret, next);
      const sealed = await sealShares(addrs.map((a) => evmToQor(a)), cards, shares.map(shareBytes));
      setSecret("");
      setStep("Recording the backup…");
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "createBackup",
        args: [addrs as [Hex, Hex, Hex], sealed.map((s) => bytesToHex(s)) as [Hex, Hex, Hex]],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: registryAbi, logs: receipt.logs, eventName: "BackupCreated" });
      setResult({ kind: "success", text: `Backup ${ev?.args.backupId ?? ""} is recorded (transaction ${hash}). Write the backup number down.` });
    } catch (err) {
      setResult({ kind: "error", text: err instanceof Error && /guardian's 0x address|Enter the secret/.test(err.message) ? err.message : refusalMessage(err) });
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  return (
    <section>
      <h1>Back up a secret</h1>
      <p className="muted">
        Your secret is encrypted here, its key is split so any two of three guardians can rebuild it, and each guardian's part is
        sealed to their post-quantum encryption key. Nobody, alone, can read it.
      </p>
      <form className="card" onSubmit={(e) => void submit(e)}>
        {guardians.map((g, i) => (
          <div key={i}>
            <label htmlFor={`g${i}`}>Guardian {i + 1} (0x address)</label>
            <input id={`g${i}`} value={g} required onChange={(e) => setGuardians(guardians.map((x, j) => (j === i ? e.target.value : x)))} />
          </div>
        ))}
        <label htmlFor="secret">Secret (for example a recovery phrase)</label>
        <textarea id="secret" rows={3} value={secret} autoComplete="off" spellCheck={false} required onChange={(e) => setSecret(e.target.value)} />
        <p>
          <button type="submit" disabled={busy}>
            Encrypt, seal and record
          </button>
        </p>
        {step && <Notice>{step}</Notice>}
      </form>
      {result && <Notice kind={result.kind}>{result.text}</Notice>}
    </section>
  );
}

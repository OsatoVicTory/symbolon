import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { bytesToHex, isAddress, parseEventLogs, type Hex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";
import { evmToQor } from "@qorechain/sdk";

import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { latestCard } from "../../chain/registryEvents";
import { NoCardError, parseCard } from "../../seal/cards";
import { sealShares } from "../../seal/sealShares";
import { GuardianRing, type NodeState } from "../../ui/GuardianRing";
import { Notice } from "../../ui/Notice";
import { CopyButton, PageHead } from "../../ui/PageHead";
import { StepIndicator } from "../../ui/StepIndicator";
import { AddressFull } from "../../ui/AddressFull";
import { refusalMessage } from "../../ui/refusals";
import { encryptAndSplit, shareBytes } from "./encryptAndSplit";
import { RecoverySheet } from "./RecoverySheet";

const STEPS = ["Guardians", "Secret", "Record"];

type Check = "empty" | "malformed" | "checking" | "found" | "missing" | "duplicate" | "self" | "error";

const CHECK_TEXT: Partial<Record<Check, { kind: "error" | "success" | "info"; text: string }>> = {
  malformed: { kind: "error", text: "This doesn't look like a QoreChain address. It should start with 0x, with 40 characters after it." },
  checking: { kind: "info", text: "Checking QoreChain for this guardian's card…" },
  found: { kind: "success", text: "Card found: ready to receive a sealed share." },
  missing: { kind: "error", text: "This guardian hasn't set up their encryption key yet." },
  self: { kind: "error", text: "You can't be your own guardian: losing this device would lose two keys at once." },
  error: { kind: "error", text: "We couldn't reach QoreChain just now. Your data is safe; try again." },
};

/** Live checks for the three guardian addresses: shape, duplicates, the owner, and a published card. */
function useGuardianChecks(guardians: string[], owner: string | undefined): Check[] {
  const publicClient = usePublicClient();
  const [cards, setCards] = useState<Record<string, "checking" | "found" | "missing" | "error">>({});
  const valid = guardians.map((g) => g.trim()).filter((g) => isAddress(g));
  const key = valid.map((g) => g.toLowerCase()).join(",");
  useEffect(() => {
    if (!publicClient) return;
    let live = true;
    const t = setTimeout(() => {
      for (const g of new Set(key.split(",").filter(Boolean))) {
        if (cards[g] === "found" || cards[g] === "missing") continue;
        setCards((c) => ({ ...c, [g]: "checking" }));
        latestCard(publicClient, g)
          .then((ev) => live && setCards((c) => ({ ...c, [g]: ev ? "found" : "missing" })))
          .catch(() => live && setCards((c) => ({ ...c, [g]: "error" })));
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, publicClient]);

  return guardians.map((raw, i) => {
    const g = raw.trim();
    if (!g) return "empty";
    if (!isAddress(g)) return "malformed";
    if (guardians.slice(0, i).some((o) => o.trim().toLowerCase() === g.toLowerCase())) return "duplicate";
    if (owner && owner.toLowerCase() === g.toLowerCase()) return "self";
    return cards[g.toLowerCase()] ?? "checking";
  });
}

function nodeState(c: Check): NodeState {
  if (c === "found") return "found";
  if (c === "missing") return "missing";
  if (c === "duplicate" || c === "self" || c === "malformed") return "duplicate";
  if (c === "checking") return "checking";
  return "empty";
}

export function CreateBackup() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [guardians, setGuardians] = useState(["", "", ""]);
  const [secret, setSecret] = useState("");
  const [show, setShow] = useState(false);
  const [stepIx, setStepIx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [created, setCreated] = useState<{ backupId: bigint; hash: Hex; guardians: string[]; owner: string } | null>(null);
  const checks = useGuardianChecks(guardians, walletClient?.account.address);
  const allFound = checks.every((c) => c === "found");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    setResult(null);
    let cleared = false;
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
      setStep("Sealing on this device. Nothing has been sent.");
      const next = (await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "backupCount" })) + 1n;
      const shares = await encryptAndSplit(secret, next);
      const sealed = await sealShares(addrs.map((a) => evmToQor(a)), cards, shares.map(shareBytes));
      setSecret("");
      cleared = true;
      setStep("Sealed. QoreX will show the fee and ask you to confirm…");
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "createBackup",
        args: [addrs as [Hex, Hex, Hex], sealed.map((s) => bytesToHex(s)) as [Hex, Hex, Hex]],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      setStep("Recording the backup…");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: registryAbi, logs: receipt.logs, eventName: "BackupCreated" });
      if (ev) setCreated({ backupId: ev.args.backupId, hash, guardians: addrs, owner: walletClient.account.address });
      setResult({ kind: "success", text: `Backup ${ev?.args.backupId ?? ""} is recorded (transaction ${hash}). Write the backup number down.` });
    } catch (err) {
      const text = err instanceof Error && /guardian's 0x address|Enter the secret/.test(err.message) ? err.message : refusalMessage(err);
      setResult({ kind: "error", text: cleared ? `${text} Your secret has been cleared; type it again to retry.` : text });
      if (cleared) setStepIx(1);
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  if (created) return <Created created={created} />;

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <PageHead eyebrow="Back up a secret" title="Seal it to three guardians">
            Your secret is encrypted here, its key is split so any two of three guardians can rebuild it, and each guardian's part is
            sealed to their post-quantum encryption key. Nobody, alone, can read it.
          </PageHead>
          <StepIndicator steps={STEPS} current={stepIx} />

          {stepIx === 0 && (
            <div className="space-y-5">
              <p className="text-ink-2">Add three people you trust. Any two of them will be able to help you recover.</p>
              {guardians.map((g, i) => {
                const c = checks[i];
                const msg =
                  c === "duplicate"
                    ? {
                        kind: "error" as const,
                        text: `Each guardian must be a different person. This address is already Guardian ${
                          guardians.findIndex((o) => o.trim().toLowerCase() === g.trim().toLowerCase()) + 1
                        }.`,
                      }
                    : CHECK_TEXT[c];
                return (
                  <div key={i}>
                    <label htmlFor={`g${i}`} className="field-label">
                      Guardian {i + 1} <span className="text-muted">(0x address)</span>
                    </label>
                    <input
                      id={`g${i}`}
                      className="field field-mono"
                      value={g}
                      autoComplete="off"
                      spellCheck={false}
                      autoCapitalize="off"
                      aria-invalid={c === "missing" || c === "malformed" || c === "duplicate" || c === "self"}
                      aria-describedby={`g${i}-msg`}
                      onChange={(e) => setGuardians(guardians.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    <div id={`g${i}-msg`} aria-live="polite">
                      {msg && (
                        <p className={`mt-1.5 text-sm ${msg.kind === "error" ? "text-danger" : msg.kind === "success" ? "text-success" : "text-muted"}`}>
                          {msg.kind === "error" ? "✗ " : msg.kind === "success" ? "✓ " : ""}
                          {msg.text}
                        </p>
                      )}
                      {c === "missing" && (
                        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                          Send them the guardian link: <CopyButton text={`${window.location.origin}/guardian`} label="Copy guardian link" />
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
              <Notice kind="warning" title="Good to know">
                Anyone can see who your three guardians are. No one can read what they hold.
              </Notice>
              <div className="flex justify-end">
                <button type="button" className="btn btn-primary" disabled={!allFound} onClick={() => setStepIx(1)}>
                  Next: the secret <ArrowRight aria-hidden size={16} />
                </button>
              </div>
              {!allFound && <p className="text-right text-sm text-muted">The secret field opens once all three guardians have a card on chain.</p>}
            </div>
          )}

          {stepIx === 1 && (
            <div className="space-y-5">
              {result?.kind === "error" && <Notice kind="error">{result.text}</Notice>}
              <div>
                <label htmlFor="secret" className="field-label">
                  Your secret <span className="text-muted">(stays on this device until sealed)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="secret"
                    className="field field-mono"
                    type={show ? "text" : "password"}
                    value={secret}
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    aria-describedby="secret-help"
                    onChange={(e) => setSecret(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary px-3" aria-pressed={show} onClick={() => setShow((s) => !s)}>
                    {show ? <EyeOff aria-hidden size={16} /> : <Eye aria-hidden size={16} />}
                    {show ? "Hide" : "Show"}
                  </button>
                </div>
                <p id="secret-help" className="mt-1.5 text-sm text-muted">
                  Seed phrase, recovery code or any text.
                </p>
              </div>
              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" className="btn btn-quiet" onClick={() => setStepIx(0)}>
                  <ArrowLeft aria-hidden size={16} /> Guardians
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!secret.trim()}
                  onClick={() => {
                    setResult(null);
                    setStepIx(2);
                  }}
                >
                  Next: record <ArrowRight aria-hidden size={16} />
                </button>
              </div>
              {!secret.trim() && <p className="text-right text-sm text-muted">Type or paste the secret you want to back up.</p>}
            </div>
          )}

          {stepIx === 2 && (
            <form className="space-y-5" onSubmit={(e) => void submit(e)}>
              <div className="panel p-5">
                <p className="font-semibold text-ink">You're about to record:</p>
                <ul className="mt-3 space-y-2 text-ink-2">
                  <li>· 3 sealed shares, one per guardian:</li>
                  {guardians.map((g, i) => (
                    <li key={i} className="pl-4 text-sm">
                      G{i + 1} <AddressFull address={g.trim()} />
                    </li>
                  ))}
                  <li>· any 2 of them can help you recover</li>
                  <li>· guardian addresses become public; the secret doesn't</li>
                </ul>
                <p className="mt-4 text-sm text-muted">
                  Sealing happens on this device first. Then QoreX will show the fee and ask you to confirm one transaction.
                </p>
              </div>
              {result && <Notice kind={result.kind}>{result.text}</Notice>}
              {step && <Notice kind="pending">{step}</Notice>}
              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setStepIx(1)}>
                  <ArrowLeft aria-hidden size={16} /> Secret
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy || !secret}>
                  {busy ? "Sealing and recording…" : "Seal and record on QoreChain"}
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="hidden lg:block" aria-label="Your guardians">
          <div className="panel sticky top-36 p-5">
            <p className="eyebrow mb-2">Your guardian ring</p>
            <GuardianRing
              nodes={guardians.map((g, i) => ({ address: isAddress(g.trim()) ? g.trim() : undefined, state: nodeState(checks[i]) }))}
              centre={busy ? "sealed" : "empty"}
              summary={`Guardians: ${checks.map((c, i) => `guardian ${i + 1} ${c}`).join(", ")}.`}
            />
            <p className="mt-2 text-center text-sm text-muted">Three equal envelopes. Any two can help you recover.</p>
          </div>
        </aside>
        <p className="font-mono text-xs text-muted lg:hidden" aria-hidden>
          {checks.map((c, i) => `G${i + 1} ${c === "found" ? "✓" : c === "empty" ? "·" : c === "checking" ? "…" : "✗"}`).join("   ")}
        </p>
      </div>
    </section>
  );
}

function Created({ created }: { created: { backupId: bigint; hash: Hex; guardians: string[]; owner: string } }) {
  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="no-print">
        <PageHead eyebrow="Backed up" title={`Backup #${created.backupId}`}>
          Backed up. Your secret is sealed to three guardians. Any two can help you recover it.
        </PageHead>
        <div className="panel p-5">
          <GuardianRing
            nodes={created.guardians.map((address) => ({ address, state: "sealed" as const }))}
            centre="sealed"
            summary={`Backup ${created.backupId}: sealed to 3 guardians, any 2 can help recover it.`}
          />
          <p className="mt-3 text-center text-sm text-muted">Your secret was cleared from this page.</p>
        </div>
        <Notice kind="success">
          Recorded on QoreChain (transaction <code className="font-mono break-all">{created.hash}</code>). Write the backup number down.
        </Notice>
        <Notice kind="warning" title="There are no email alerts yet">
          Bookmark your backup page and check it now and then: a recovery can't finish for 48 hours, and you can cancel one you didn't start.
        </Notice>
        <div className="my-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            Save recovery sheet
          </button>
          <Link to={`/backup/${created.backupId}`} className="btn btn-secondary">
            Open my backup page
          </Link>
          <Link to={`/backup/${created.backupId}#thief`} className="btn btn-quiet">
            See what a thief sees
          </Link>
        </div>
      </div>
      <RecoverySheet backupId={created.backupId} owner={created.owner} guardians={created.guardians} />
    </section>
  );
}

import { ArrowRight, CircleCheck, ExternalLink, Hourglass, KeyRound, Lock, Mail, Smartphone, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { DEMO_BACKUP_ID } from "../../chain/backupEvents";
import { RECOVERY_DELAY_SECONDS, REGISTRY_ADDRESS } from "../../chain/generated/contracts";
import { DEMO_WAIT } from "../../app/Layout";
import { HowChecked } from "../../ui/HowChecked";
import { Notice } from "../../ui/Notice";
import { DemoTag } from "../../ui/Status";
import { ThiefView } from "../../ui/ThiefView";
import { addressUrl } from "../../ui/explorer";
import { duration } from "../../ui/format";
import { BackupConsole } from "../activity/BackupConsole";
import { useBackup, useNow } from "../activity/useBackup";

const LASTPASS_URL = "https://krebsonsecurity.com/2025/03/feds-link-150m-cyberheist-to-2022-lastpass-hacks/";

function RingSkeleton({ text }: { text: string }) {
  return (
    <div className="panel flex min-h-[560px] flex-col items-center justify-center gap-6 p-8">
      <div aria-hidden className="relative size-64 rounded-full border border-dashed border-line-strong">
        {[
          "top-0 left-1/2 -translate-x-1/2 -translate-y-1/2",
          "bottom-6 right-0 translate-x-1/3",
          "bottom-6 left-0 -translate-x-1/3",
        ].map((c) => (
          <span key={c} className={`absolute h-14 w-24 rounded-lg border border-line-2 bg-raised ${c}`} />
        ))}
        <span className="absolute top-1/2 left-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line-2" />
      </div>
      <p className="font-mono text-sm text-muted" role="status">
        {text}
      </p>
    </div>
  );
}

function SectionHead({ eyebrow, title, children, id }: { eyebrow: string; title: string; children?: React.ReactNode; id?: string }) {
  return (
    <div className="mb-8 max-w-2xl">
      <p className="eyebrow mb-3 text-signal">{eyebrow}</p>
      <h2 id={id} className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        {title}
      </h2>
      {children && <p className="mt-3 text-base leading-relaxed text-muted sm:text-lg">{children}</p>}
    </div>
  );
}

const STEPS = [
  { icon: Smartphone, title: "Ask from your new device", text: "It makes a fresh recovery key and records a request on QoreChain." },
  {
    icon: Hourglass,
    title: "Wait 48 hours",
    text: "Your old account can cancel a request it didn't make. Nothing can be approved before the wait ends.",
  },
  { icon: Users, title: "Two guardians approve", text: "Each checks the phrase with you by phone, then re-seals their share to your new device." },
  { icon: KeyRound, title: "Your new device opens it", text: "Two shares rebuild the secret, here in the page. Nobody else ever holds two." },
];

export function Landing() {
  const { data, error, loading, reload } = useBackup(DEMO_BACKUP_ID);
  const now = useNow();

  return (
    <div className="tech-grid">
      {/* Hero: centred name, line and actions; the live ring below, cut by the fold. */}
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-24" aria-labelledby="hero-title">
        <div className="mx-auto max-w-3xl text-center">
          <h1 id="hero-title" className="text-[2.75rem] leading-none font-semibold tracking-[-0.03em] text-ink sm:text-7xl">
            Symbolon
          </h1>
          <p className="mt-3 text-xl font-medium tracking-tight text-ink-2 sm:mt-4 sm:text-3xl">
            Steal this backup. <span className="text-signal">You'll get nothing.</span>
          </p>
          <p className="mx-auto mt-4 hidden max-w-2xl text-base leading-relaxed text-muted sm:block sm:text-lg">
            Symbolon seals your seed phrase to three people you trust. Any two can help you recover it. No one else can read it, today or
            after quantum computers arrive.
          </p>
          <div className="mt-6 flex flex-col items-stretch sm:mt-8 justify-center gap-3 sm:flex-row sm:items-center">
            <Link to="/backup/new" className="btn btn-primary px-6">
              Back up a secret <ArrowRight aria-hidden size={17} />
            </Link>
            <a href="#thief" className="btn btn-secondary px-6 font-mono text-sm">
              See what a thief sees
            </a>
          </div>
        </div>

        <div className="relative mt-6 sm:mt-20">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-10 h-40 bg-[radial-gradient(ellipse_at_center,rgba(44,229,107,0.12),transparent_70%)]" />
          {data ? (
            <BackupConsole backup={data} now={now} onReload={() => void reload()} loading={loading} size="hero" />
          ) : error ? (
            <div className="panel p-6">
              <Notice kind="error">{error}</Notice>
              <button type="button" className="btn btn-secondary" onClick={() => void reload()}>
                Try again
              </button>
            </div>
          ) : (
            <RingSkeleton text="Reading QoreChain…" />
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p className="flex flex-wrap items-center gap-2">
              <DemoTag /> Demo backup made by the Symbolon team on testnet: one finished recovery, one cancelled request.
            </p>
            <Link to="/backup/demo" className="link inline-flex items-center gap-1">
              See the live backup <ArrowRight aria-hidden size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* Proof: what a thief sees. */}
      <section id="thief" className="mx-auto max-w-6xl scroll-mt-28 px-4 pt-28 sm:px-6" aria-labelledby="thief-title">
        <SectionHead id="thief-title" eyebrow="Proof, from real chain data" title="What a thief sees">
          Everything on QoreChain is public, so assume a thief has it all. Here is all of it, for the demo backup. Try to open it.
        </SectionHead>
        {data ? (
          data.shares.length === 3 ? (
            <ThiefView shares={data.shares} backupId={data.backupId} />
          ) : (
            <Notice kind="error">We couldn't reach QoreChain just now. Your data is safe; try again.</Notice>
          )
        ) : (
          <div className="panel p-6 font-mono text-sm text-muted">{error ?? "Reading QoreChain…"}</div>
        )}
      </section>

      {/* How recovery works. */}
      <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6" aria-labelledby="how-title">
        <SectionHead id="how-title" eyebrow="If you lose your device" title="How recovery works" />
        <ol className="grid gap-4 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="panel relative p-5">
              <span className="font-mono text-xs text-signal">0{i + 1}</span>
              <s.icon aria-hidden size={22} className="mt-4 text-ink-2" />
              <h3 className="mt-3 text-lg font-semibold text-ink">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        {DEMO_WAIT && (
          <p className="mt-4 font-mono text-xs text-muted">
            DEMO: on this testnet deployment the wait is shortened to {duration(RECOVERY_DELAY_SECONDS)}.
          </p>
        )}
        <div className="mt-6">
          <Link to="/recover" className="link inline-flex items-center gap-1 text-sm">
            Start a recovery <ArrowRight aria-hidden size={14} />
          </Link>
        </div>
      </section>

      {/* Why not just encrypt it? */}
      <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6" aria-labelledby="why-title">
        <SectionHead id="why-title" eyebrow="Stolen now, cracked later" title="Why not just encrypt it?">
          An encrypted copy is only as strong as one password, and it can be stolen today and cracked for years.
        </SectionHead>
        <div className="panel overflow-x-auto">
          <table className="data-table min-w-[620px]">
            <caption className="sr-only">How a stolen or lost backup behaves</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Situation</span>
                </th>
                <th scope="col">Password vault</th>
                <th scope="col">Paper seed phrase</th>
                <th scope="col" className="!text-signal">
                  Symbolon
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                ["A thief copies it", "Can be cracked offline, later", "Full access at once", "Three sealed shares, post-quantum sealed"],
                ["One person turns on you", "—", "—", "One share reveals nothing"],
                ["You lose your device", "You need the master password", "You need the paper", "Any 2 of 3 guardians help"],
              ].map(([k, a, b, c]) => (
                <tr key={k}>
                  <th scope="row" className="!font-sans !text-sm !tracking-normal !normal-case !text-ink">
                    {k}
                  </th>
                  <td className="text-muted">{a}</td>
                  <td className="text-muted">{b}</td>
                  <td className="text-ink">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-muted">
          Password vaults stolen from LastPass in 2022 were later linked to crypto thefts from more than 150 people.{" "}
          <a className="link inline-flex items-center gap-1" href={LASTPASS_URL} target="_blank" rel="noreferrer">
            KrebsOnSecurity, 2025 <ExternalLink aria-hidden size={12} />
          </a>
        </p>
      </section>

      {/* Built on QoreChain. */}
      <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6" aria-labelledby="built-title">
        <SectionHead id="built-title" eyebrow="For judges and builders" title="Built on QoreChain">
          Sealing, cards and approvals all use QoreChain's post-quantum keys, and the contract checks every approval itself.
        </SectionHead>
        <div className="grid gap-4 md:grid-cols-3">
          {(
            [
            [Lock, "Sealed to registered keys", "Each share is sealed with ML-KEM-1024 + X25519 to the key the guardian registered on chain."],
            [Mail, "Signed cards", "A guardian's card is signed with their ML-DSA-87 key and must belong to the account that publishes it."],
            [CircleCheck, "Approvals checked on chain", "The registry checks each approval's ML-DSA-87 signature with the pqcVerify precompile, after the wait."],
            ] as const
          ).map(([Icon, t, d]) => (
            <div key={t} className="panel p-5">
              <Icon aria-hidden size={20} className="text-signal" />
              <h3 className="mt-3 font-semibold text-ink">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
        <HowChecked>
          <p>
            Registry contract{" "}
            <a className="link font-mono break-all" href={addressUrl(REGISTRY_ADDRESS)} target="_blank" rel="noreferrer">
              {REGISTRY_ADDRESS}
            </a>{" "}
            on QoreChain testnet (chain 9800).
          </p>
          <p>
            Approvals: the guardian signs an approval text in QoreX with their ML-DSA-87 key. The contract rebuilds that text, calls the{" "}
            <code className="font-mono text-ink-2">pqcVerify</code> precompile at <code className="font-mono text-ink-2">0x…0a01</code>{" "}
            and checks the key with <code className="font-mono text-ink-2">pqcKeyStatus</code> at{" "}
            <code className="font-mono text-ink-2">0x…0a02</code> (registered, ML-DSA-87, proof of possession). Any failed or inactive
            precompile refuses the approval.
          </p>
          <p>A guardian whose key changed after the backup was made can't approve it: keys are pinned when the backup is recorded.</p>
        </HowChecked>
      </section>

      {/* A door for guardians. */}
      <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6" aria-labelledby="guardian-title">
        <div className="panel flex flex-col items-start justify-between gap-6 p-6 sm:p-8 md:flex-row md:items-center">
          <div>
            <h2 id="guardian-title" className="text-2xl font-semibold text-ink">
              Are you a guardian?
            </h2>
            <p className="mt-2 max-w-xl text-muted">
              Someone asked you to hold one sealed piece of their backup. You can't open their secret or touch their funds.
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link to="/guardian" className="btn btn-secondary">
              Set up as a guardian
            </Link>
            <Link to="/guardian/approve" className="btn btn-quiet">
              Approve a recovery <ArrowRight aria-hidden size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

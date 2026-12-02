import { ConnectButton } from "@rainbow-me/rainbowkit";
import { qorechainTestnet } from "@qorechain/evm";
import { Menu, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAccount } from "wagmi";

import { RECOVERY_DELAY_SECONDS, REGISTRY_ADDRESS } from "../chain/generated/contracts";
import { connectNative } from "../qorex/wallet";
import { Notice } from "../ui/Notice";
import { TestnetTag } from "../ui/Status";
import { addressUrl } from "../ui/explorer";
import { duration, shortHex } from "../ui/format";
import { refusalMessage } from "../ui/refusals";

interface NativeAccount {
  address: string | null;
  connect: () => Promise<string | null>;
}

const NativeContext = createContext<NativeAccount>({ address: null, connect: async () => null });

/** The QoreX native-lane account (qor1…), used for signing approvals. */
export function useNative(): NativeAccount {
  return useContext(NativeContext);
}

function NativeProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const connect = useCallback(async () => {
    setError(null);
    try {
      const a = await connectNative();
      setAddress(a);
      return a;
    } catch (err) {
      setError(refusalMessage(err));
      return null;
    }
  }, []);
  return (
    <NativeContext.Provider value={{ address, connect }}>
      {error && (
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {children}
    </NativeContext.Provider>
  );
}

export const DEMO_WAIT = RECOVERY_DELAY_SECONDS < 3600;

const NAV = [
  { to: "/backup/new", label: "Back up" },
  { to: "/recover", label: "Recover" },
  { to: "/guardian", label: "Guardians" },
  { to: "/backup/demo", label: "Live backup" },
];

/** A mark of our own: three equal points on a ring around a closed centre. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x="0.5" y="0.5" width="31" height="31" rx="7" fill="rgb(44 229 107 / 0.12)" stroke="rgb(44 229 107 / 0.45)" />
      <circle cx="16" cy="16.5" r="8" fill="none" stroke="#2ce56b" strokeWidth="1.2" strokeDasharray="2 2" />
      <circle cx="16" cy="8.5" r="2.4" fill="#2ce56b" />
      <circle cx="22.9" cy="20.5" r="2.4" fill="#2ce56b" />
      <circle cx="9.1" cy="20.5" r="2.4" fill="#2ce56b" />
      <rect x="14" y="14.5" width="4" height="4" rx="1" fill="#f3f5f4" />
    </svg>
  );
}

function Connect() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
        const ready = mounted;
        if (!ready) return <span aria-hidden className="inline-block h-11 w-36" />;
        if (!account || !chain) {
          return (
            <button type="button" className="btn btn-primary min-h-10 px-4 text-sm" onClick={openConnectModal}>
              Connect<span className="hidden sm:inline"> QoreX</span>
            </button>
          );
        }
        if (chain.unsupported || chain.id !== qorechainTestnet.id) {
          return (
            <button type="button" className="btn btn-secondary min-h-10 border-warning px-4 text-sm text-warning" onClick={openChainModal}>
              Wrong network
            </button>
          );
        }
        return (
          <button type="button" className="btn btn-secondary min-h-10 px-3 font-mono text-sm" onClick={openAccountModal}>
            <span aria-hidden className="live-dot size-2 rounded-full bg-signal" />
            <span className="sr-only">Connected as </span>
            {shortHex(account.address, 6, 4)}
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}

function NetworkNotice() {
  const { chain, isConnected } = useAccount();
  if (!isConnected || !chain || chain.id === qorechainTestnet.id) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Notice kind="warning">QoreX is on a different network. Switch it to QoreChain testnet (Diana) and come back.</Notice>
    </div>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return (
    <NativeProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-signal focus:px-3 focus:py-2 focus:text-on-signal">
        Skip to content
      </a>
      <header className="no-print sticky top-0 z-40 border-b border-line bg-ground/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-ink">
            <Mark />
            Symbolon
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm transition-colors ${isActive ? "text-signal" : "text-ink-2 hover:text-ink"}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Connect />
            <button
              type="button"
              className="btn btn-secondary min-h-10 px-2.5 md:hidden"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X aria-hidden size={18} /> : <Menu aria-hidden size={18} />}
              <span className="sr-only">Menu</span>
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Main" className="border-t border-line px-4 py-2 md:hidden">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) => `block rounded-md px-2 py-3 text-base ${isActive ? "text-signal" : "text-ink-2"}`}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="border-t border-line bg-ground-2/80">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 font-mono text-[0.72rem] text-muted sm:px-6">
            <TestnetTag />
            <span><span className="hidden sm:inline">QoreChain </span>Diana · chain 9800 · no real funds</span>
            {DEMO_WAIT && <span className="hidden sm:inline">· demo wait {duration(RECOVERY_DELAY_SECONDS)} (48 hours in production)</span>}
          </div>
        </div>
      </header>
      <NetworkNotice />
      <main id="main" className="min-h-[60vh]">
        <Outlet />
      </main>
      <footer className="no-print mt-24 border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-muted sm:px-6 md:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <p className="flex items-center gap-2 font-medium text-ink">
              <Mark size={22} /> Symbolon
            </p>
            <p>
              Testnet only: QoreChain Diana, no real funds. Records marked <span className="font-mono text-ink-2">DEMO</span> were made by the
              Symbolon team on testnet to show a full recovery and a cancelled one.
            </p>
            <p>
              Your secret is sealed in this page and never leaves it unsealed. Registry{" "}
              <a className="link font-mono" href={addressUrl(REGISTRY_ADDRESS)} target="_blank" rel="noreferrer">
                {shortHex(REGISTRY_ADDRESS)}
              </a>
              .
            </p>
          </div>
          <div className="space-y-2 md:text-right">
            <p>Open source · MIT licence</p>
            <p>Fonts, icons and credits are listed in the README.</p>
          </div>
        </div>
      </footer>
    </NativeProvider>
  );
}

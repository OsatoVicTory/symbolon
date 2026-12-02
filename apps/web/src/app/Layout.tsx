import { ConnectButton } from "@rainbow-me/rainbowkit";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { RECOVERY_DELAY_SECONDS } from "../chain/generated/contracts";
import { connectNative } from "../qorex/wallet";
import { Notice } from "../ui/Notice";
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
      {error && <Notice kind="error">{error}</Notice>}
      {children}
    </NativeContext.Provider>
  );
}

export function Layout() {
  const demo = RECOVERY_DELAY_SECONDS < 3600;
  return (
    <NativeProvider>
      <header className="top">
        <strong>Symbolon</strong>
        <nav>
          <NavLink to="/" end>
            Back up
          </NavLink>
          <NavLink to="/card">Guardian card</NavLink>
          <NavLink to="/approve">Approve</NavLink>
          <NavLink to="/recover">Recover</NavLink>
          <NavLink to="/activity">Activity</NavLink>
        </nav>
        <ConnectButton chainStatus="icon" showBalance={false} />
      </header>
      <main>
        <p className="muted">
          QoreChain testnet. Your secret is encrypted in this page and never leaves it unencrypted.
          {demo && ` Demo mode: recovery requests wait ${Math.round(RECOVERY_DELAY_SECONDS / 60)} minutes (48 hours in production).`}
        </p>
        <Outlet />
      </main>
    </NativeProvider>
  );
}

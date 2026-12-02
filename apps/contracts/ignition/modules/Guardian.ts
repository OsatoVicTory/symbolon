import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys BackupRegistry with the recovery wait in seconds (`delay`).
 * The product default is 48 hours; demo deployments use a few minutes.
 * On QoreChain the deployer needs a registered ML-DSA-87 key and a live EVM
 * authorisation window first (pnpm window register, then open).
 */
export default buildModule("GuardianModule", (m) => {
  const delay = m.getParameter("delay", 172_800n);
  const registry = m.contract("BackupRegistry", [delay]);
  return { registry };
});

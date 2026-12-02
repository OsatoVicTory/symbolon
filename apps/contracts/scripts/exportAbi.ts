/**
 * Writes the BackupRegistry ABI, its deployed address and the deployment's
 * recovery wait into the web app.
 *   pnpm export:abi
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const CHAIN = "chain-9800";
const artifact = JSON.parse(
  readFileSync("artifacts/contracts/backup/BackupRegistry.sol/BackupRegistry.json", "utf8"),
) as { abi: unknown };
const dir = `ignition/deployments/${CHAIN}`;
const deployedFile = `${dir}/deployed_addresses.json`;
const address = existsSync(deployedFile)
  ? (JSON.parse(readFileSync(deployedFile, "utf8")) as Record<string, string>)["GuardianModule#BackupRegistry"]
  : undefined;
if (!address) throw new Error(`No BackupRegistry address in ${deployedFile}: deploy first (pnpm run deploy).`);
const params = JSON.parse(readFileSync("ignition/parameters.json", "utf8")) as { GuardianModule?: { delay?: number } };
const delay = params.GuardianModule?.delay ?? 172_800;
const block = /"blockNumber":(\d+)/.exec(readFileSync(`${dir}/journal.jsonl`, "utf8"))?.[1];
if (!block) throw new Error("No deployment block in the Ignition journal.");

const out = "../web/src/chain/generated";
mkdirSync(out, { recursive: true });
writeFileSync(
  `${out}/contracts.ts`,
  `// Written by apps/contracts/scripts/exportAbi.ts. Do not edit.\n` +
    `export const REGISTRY_ADDRESS = "${address}" as const;\n` +
    `/** The block the registry was deployed in; event reads start here. */\n` +
    `export const REGISTRY_DEPLOY_BLOCK = ${block}n;\n` +
    `/** Seconds between a recovery request and the first approval on this deployment. */\n` +
    `export const RECOVERY_DELAY_SECONDS = ${delay};\n` +
    `export const registryAbi = ${JSON.stringify(artifact.abi, null, 2)} as const;\n`,
);
console.log(`BackupRegistry ${address} (delay ${delay} s) written to ${out}/contracts.ts`);

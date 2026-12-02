/**
 * Symbolon key tool, run by each guardian on their own machine.
 *
 *   pnpm keys register [--index N] [--out DIR]   set up keys, write card.json and the key file
 *   pnpm keys status <qor1… | 0x…>               show the account's keys on chain
 *
 * The recovery phrase is read from a hidden prompt and never saved.
 */
import { register } from "./commands/register.js";
import { status } from "./commands/status.js";
import { promptMnemonic } from "./mnemonicPrompt.js";

function option(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(): Promise<void> {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "register") {
    const index = Number(option(args, "--index") ?? "0");
    if (!Number.isInteger(index) || index < 0) throw new Error("--index must be a whole number");
    const mnemonic = await promptMnemonic();
    await register({ mnemonic, index, outDir: option(args, "--out") ?? process.cwd() });
    return;
  }
  if (cmd === "status" && args[0]) return status(args[0]);
  console.error("Usage: pnpm keys register [--index N] [--out DIR] | pnpm keys status <address>");
  process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});

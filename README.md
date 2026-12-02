# Symbolon

**Social recovery for a secret, sealed with post-quantum encryption.** You back up a secret (for example a wallet's recovery phrase) so that any two of three guardians can bring it back to a new device, and nobody alone — not a guardian, not a thief, not someone who records the chain today and breaks today's encryption later — can read it.

Built for the QoreChain “Build Before Q-Day” fest, **Encrypted Apps** category. Testnet only (`qorechain-diana`, EVM chain 9800).

**Live demo:** [symbolon-zeta.vercel.app](https://symbolon-zeta.vercel.app) · **Network:** QoreChain testnet (`qorechain-diana`, EVM chain id 9800) · **Licence:** MIT

## 1. What's at stake

In November 2022 LastPass disclosed the theft of more than 25 million users' vaults; researchers later linked thefts from more than 150 people to seed phrases stored there, and a 2025 seizure filing concerns a $150 million theft. A single encrypted copy of a seed phrase is one stolen file away from loss — and encrypted data copied today can be decrypted once quantum computers break today's key exchange.

## 2. The design

1. **Guardians set up once.** Each guardian runs the key tool on their own machine. It registers their ML-DSA-87 signing key (with proof of possession) and their ML-KEM-1024 encryption key on QoreChain, signs a QoreSeal recipient card binding that key to their account, and writes `card.json` and a private key file. They publish the card from QoreX.
2. **The owner backs up.** In the page, the secret is encrypted with AES-256-GCM under a random key; that key is split 2-of-3 (Shamir); each guardian's part is sealed to them with QoreSeal (ML-KEM-1024 + X25519, purpose `symbolon/v1`), after QoreSeal checks each card against the guardian's keys on chain. `BackupRegistry.createBackup` stores the sealed parts as event data and **pins each guardian's current ML-DSA key hash**.
3. **A new device asks.** It makes a fresh recovery key pair in the page (saved as a file) and sends `requestRecovery` with its public key. A wait starts (48 hours in production; 5 minutes on the demo deployment).
4. **The owner can cancel.** During the wait the owner sees the request and can `veto` it.
5. **Two guardians approve.** Each loads their key file in the page, opens their part, re-seals it to the request's recovery key, and signs an approval text in QoreX with their post-quantum key. The contract rebuilds the text, checks the signature with the `pqcVerify` precompile against the key `pqcKeyStatus` reports (registered, ML-DSA-87, proof of possession), and refuses it if the guardian's key changed since the backup.
6. **The new device rebuilds** the secret from two re-sealed parts with its recovery key file. AES-GCM refuses a wrong or corrupted part.

### What a guardian signs

```
symbolon-v1|approve|<chainId>|<registry>|<guardian>|<backupId>|<requestId>|<recoveryKeyHash>|<resealedHash>|<nonce>|<expiry>
```

QoreX signs `qorechain-msg-v1|qorechain-diana|` followed by that text, so an approval is bound to the chain, this registry, the guardian, the backup, the request, the new device's key, the exact re-sealed part, a single-use nonce and an expiry at most one hour ahead.

### Security properties enforced in code

- Every precompile call fails closed: a revert or the empty answer of an inactive precompile refuses the approval (`MlDsaCheck.sol`).
- Keys registered without proof of possession are refused.
- Guardian key rotation: approvals from a guardian whose ML-DSA key changed after the backup are refused (`GuardianKeyChanged`); the owner makes a new backup with the new card.
- A card is accepted only if its hash is the registry's record **and** it belongs to the account that published it.
- Sizes are checked before anything is parsed, opened or decrypted: cards 8 KiB, sealed parts 16 KiB, key files 64 KiB, secrets 4 KiB; the recovery key is exactly 1,600 bytes.
- Replay protection (nonces), expiry, wait period and veto, each with a test that fails when the check is removed.

## 3. Live on testnet

| | |
|---|---|
| `BackupRegistry` (demo wait 300 s) | `0xa1E214eAbf52Ad40fE17297355386AD4bd28eD50` (`qor1583pf64l22k5plsh99e42wr26j7j3m2snppumk`) |
| Deploy transaction | `0x7a01543e7caaa9c32c216f7c5892d4e7cac13aa575d6c0b987961086ec84a50c` (block 11,128,188) |
| ABI | `apps/web/src/chain/generated/contracts.ts` (written by `pnpm --filter contracts export:abi`) |

A complete recovery ran on this deployment from test accounts: three guardians registered their keys with the key tool and published cards; a backup of a throwaway demo mnemonic was created (three sealed parts of 2,137 bytes, 462,041 gas); a thief's request was vetoed; an approval before the wait was refused; two guardians approved (about 400,000 gas each); the new device rebuilt the exact secret.

## 4. Run your own copy

Requirements: Node.js 22 or later, pnpm 11.

```
pnpm install
pnpm --filter contracts test
pnpm --filter keys test
pnpm --filter web test
pnpm --filter web dev          # http://localhost:5173
```

### Guardians: the key tool

```
pnpm --filter keys keys register [--index N] [--out DIR]   # hidden prompt for the recovery phrase; never saved
pnpm --filter keys keys status <qor1… or 0x…>
```

The account needs a little QOR for two transactions. `register` writes `card.json` (publish it on the Guardian card page) and `<address>.symbolon-key.json` (keep it private; you load it only to approve a recovery). Use the recovery phrase of the same account you use in QoreX.

### Deploy your own registry

In `apps/contracts`, copy `.env.example` to `.env` with `PRIVATE_KEY` and `QORE_MNEMONIC` of a funded testnet account, set the wait in `ignition/parameters.json` (seconds), then `pnpm window register`, `pnpm window open`, `pnpm run deploy`, `pnpm check:precompiles` and `pnpm export:abi`.

### Settings

| Name | Where | Meaning |
|---|---|---|
| `PRIVATE_KEY`, `QORE_MNEMONIC` | `apps/contracts/.env` | Deployer account (secret) |
| `VITE_QORE_REST` | `apps/web` | Optional REST endpoint (default: public testnet) |
| `QORE_REST`, `QORE_RPC` | key tool environment | Optional endpoints |

## 5. Building blocks

```
apps/contracts   create-qorechain-dapp hardhat template: BackupRegistry, MlDsaCheck, ApprovalText, tests
apps/keys        Node key tool for guardians (register, status)
apps/web         create-qorechain-dapp viem-wagmi template: back up, publish card, approve, recover, activity
```

```
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

QoreChain kits: `@qorechain/qoreseal` (keys, cards, sealing and opening), `@qorechain/sdk` (accounts, PQC and KEM key registration, hybrid signing, addresses), `@qorechain/evm` and `@qorechain/qorex-rainbowkit` (template), `@qorechain/pqc` (test signatures). Shamir splitting: `shamir-secret-sharing`.

## 6. Checks we ran

- **Contracts (27 tests + the template's 2):** every rule of `MlDsaCheck` (length, size, prefix, no key, no proof of possession, wrong algorithm, rotation, forged signature, reverting and inactive precompiles), approval texts against shared vectors, and the registry (cards, guardian rules, sizes, wait, veto, approvals, forged and mismatched signatures, replay, expiry, key pinning). Removing any one of seven checks makes a test fail (break log kept with the project notes).
- **Web (45 tests):** approval texts, the QoreX wrapper, encrypt/split/rebuild (any two parts, corrupted parts), key files and limits, cards (hash, owner, size), sealing and opening with real QoreSeal keys, recovery key files, refusal messages, the check phrase, event-read windows, request states, what the guardian ring and recovery timeline draw, and a stranger's key failing to open sealed shares.
- **Key tool (3 tests):** key file contents and overwrite protection.

## 7. What it doesn't do yet

- The post-quantum precompiles exist on the QoreChain testnet only.
- QoreX doesn't register encryption keys from a website, so guardians use the key tool once.
- QoreX's EVM lane signs only for accounts imported from MetaMask (coin type 60).
- 2-of-3 only; the wait is fixed per deployment.
- The web bundle is large (about 875 kB gzip).

## 8. Sources and credits

QoreChain (`create-qorechain-dapp`, `@qorechain/qoreseal`, `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qorex-rainbowkit`, `@qorechain/pqc`), `shamir-secret-sharing` (Privy, Apache-2.0), Hardhat, viem, wagmi, RainbowKit, React, React Router, Vite, Vitest, Tailwind CSS, Radix UI, Lucide.

### Look

The interface is dark and technical: a green-black ground, one signal green for live and verified states, thin borders and monospaced details for anything that came from the chain. Every state uses a colour, an icon and words; text pairs were checked against WCAG 2.2 AA.

- Fonts, self-hosted through Fontsource: **Space Grotesk** (`@fontsource-variable/space-grotesk`, SIL Open Font License 1.1) and **JetBrains Mono** (`@fontsource-variable/jetbrains-mono`, SIL Open Font License 1.1).
- Icons: **Lucide** (`lucide-react`, ISC).
- Styling: **Tailwind CSS** (`tailwindcss` and `@tailwindcss/vite`, MIT), with design tokens in `apps/web/src/ui/theme.css`.
- Accessible dialog: **Radix UI** Dialog (`@radix-ui/react-dialog`, MIT).
- The look is adapted from “Source — Compute Beyond the Cloud”, a reference design.

## 9. Licence

MIT. See [LICENSE](LICENSE).

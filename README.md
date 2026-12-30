# MintRelay

[**Open the studio**](https://soubhratra-panja.github.io/mintrelay/) · [Run history](https://github.com/Soubhratra-Panja/mintrelay/actions/workflows/check.yml) · [Download the source](https://github.com/Soubhratra-Panja/mintrelay/archive/refs/heads/main.zip)

Turn a client brief into a test coin, simulate a network outage and export a project that can be verified locally.

[![MintRelay coin studio and blockchain simulator](preview.jpg)](https://soubhratra-panja.github.io/mintrelay/)

## Try a split network

1. Select **Create local coin** to start Helio Credits, a fictional coin with seven validator identities.
2. Sign a payment of 100 HLX from Community to Builders. Set the lock to two blocks.
3. Select **Split network** and advance one round. The groups of four and three both fall short of the five required signatures. The payment stays queued.
4. Choose **Rival blocks** and advance again. A five-vote block settles the queue. The other candidate is discarded. The 100 HLX remain locked until height 3.
5. Switch to **Connected** and advance twice. Inspect the released balance and the treasury fee of 0.15 HLX. In **Explorer**, replay the finalized blocks and verify their signatures and state roots.

## Enter a client brief

Edit the fields directly or paste a labelled brief into **Client brief**. The parser is deterministic and local. All eight fields are required. Use only fictional or authorized information.

```text
Name: Helio Credits
Symbol: HLX
Supply: 1000000
Decimals: 6
Validators: 7
Fee: 0.15%
Theme: gold
Allocation: Treasury 45%, Community 30%, Builders 15%, Partners 10%
```

Choose two to eight accounts, whole-number shares totalling 100%, a supply of up to 27 whole digits and a precision of 0–18. The last account gets the remainder after integer rounding. Validator counts can be 4, 7 or 10. Fees range from 0% to 2%. The available coin finishes are gold, ice, jade and coral.

## What clients receive

| Feature | Native simulator | ERC-20 project |
| --- | --- | --- |
| Initial balances | Separate local accounts | Constructor receives ordered recipient addresses |
| Supply | Fixed, integer base units | Fixed, minted once at construction |
| Transfers | Signed transfers, fees, optional block locks | Standard transfers and allowances |
| Governance | Snapshot-weighted votes on fees | No administrator, fee vote or later mint |
| Verification | Node.js replay and public proof file | Solidity compilation and in-memory Ethereum VM tests |

**Export → Download client kit** includes both implementations, coin artwork, a JSON configuration and a runner. It can also include the current public proof by explicit selection. If Studio settings differ from the current session the proof is excluded. In the unpacked kit use Node.js 24 to run the following commands.

```sh
node run.cjs
node verify.cjs demo-proof.json
cd erc20
npm install --ignore-scripts
npm test
```

The contract uses [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/5.x/erc20) 5.6.1 and Solidity 0.8.35. The recipient order is documented in the generated allocations file. Tests use disposable addresses in a local VM. The project follows the [ERC-20 interface](https://eips.ethereum.org/EIPS/eip-20).

## How the lab works

- Each validator keeps a separate state in a single browser tab. One coordinator schedules rounds, partitions, competing candidates and reconnection. On reconnect, a validator replays the certified history it missed.
- The threshold is floor(2N/3) + 1. A validator signs at most one candidate in each simulated round. Only a certified candidate advances the ledger. Offline and minority cases are demonstrations of this quorum rule.
- [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign) generates temporary P-256 identities. Signed messages include a chain identifier. Payments have per-account nonces. Finalized headers include the parent hash and resulting state root. The replay format preserves JSON property order, so use the exported proof without reordering fields.
- The first account collects fees. Fees round down in base units. A locked payment releases at its inclusion height plus the specified delay. Voting power is a snapshot of unlocked units when a proposal takes effect. Two thirds in favour changes the fee. More than one third against rejects it. Voting expires after ten further blocks.
- The queue holds 32 items and a session holds 2,000 finalized blocks. Only the last 50 rounds appear in the fork viewer. Discarded candidates are visual history and carry no finalized ledger state.

## Scope and privacy

MintRelay is a single-operator simulator and code generator. One user controls all local identities. It has no independent peers, mining, network transport, persistent wallets, real-value assets or public deployment. It has no independent security audit. A self-contained proof checks internal consistency. Verify its genesis and tip against an independent record to establish which chain and snapshot it represents.

Test keys exist for the current session and are excluded from exported files. Reloading or starting another chain discards them. Settings, account labels and public history can appear in exported files. Do not enter private keys, passwords or seed phrases.

## Develop and test

The web app has no runtime package dependencies. Use HTTPS or localhost for Web Crypto. For a portable copy, run `node build.cjs` and open `build/MintRelay.html` in a modern browser.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
node build.cjs
```

[GitHub Actions](.github/workflows/check.yml) also exercises the browser at eight viewport widths, downloads a client ZIP, runs the generated proof verifier and tests the exported contract. The workflow saves previews and a portable build.

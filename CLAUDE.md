# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

TypeScript SDK for the Ostium decentralized perpetuals trading platform on Arbitrum. Provides on-chain trading (open/close/modify positions), subgraph queries (positions, orders, history), price feeds, and trade metric calculations (PnL, funding, rollover, liquidation).

## Commands

```bash
bun install          # Install dependencies
bun test             # Run all tests
bun test tests/formulae/formulae.test.ts  # Run a single test file
bun run build        # TypeScript compile (tsc)
bun run typecheck    # Type check without emitting (tsc --noEmit)
```

Default to using Bun instead of Node.js for all operations. Bun automatically loads `.env`.

## Environment Variables

- `PRIVATE_KEY` - Wallet private key (hex, with or without 0x prefix)
- `RPC_URL` - Arbitrum RPC endpoint (required)

## Architecture

**Entry point**: `OstiumSDK` class (`src/sdk.ts`) — orchestrates all sub-modules. Constructed with network ("mainnet"/"testnet"), optional private key, and RPC URL.

**Sub-modules** (instantiated by OstiumSDK):
- `Ostium` (`src/ostium.ts`) — On-chain operations via viem: open/close trades, update TP/SL, add/remove collateral, cancel limit orders, USDC approval. Supports delegation mode for trading on behalf of another address.
- `SubgraphClient` (`src/subgraph.ts`) — GraphQL queries against Ostium's Satsuma subgraph for pairs, trades, orders, and history.
- `Price` (`src/price.ts`) — Fetches live prices from Ostium's metadata backend REST API.
- `Balance` (`src/balance.ts`) — Reads on-chain USDC balances.
- `Faucet` (`src/faucet.ts`) — Testnet-only USDC faucet.

**Math layer**:
- `src/formulae.ts` — Pure functions for trade calculations (TP/SL prices, PnL, rollover fees, funding fees, price impact, liquidation). Uses Decimal.js for precision.
- `src/formulae-wrapper.ts` — `getTradeMetrics()` combines formulae with live price data to produce a complete `TradeMetrics` snapshot.
- `src/funding.ts` — Funding rate calculations (target rate, pending accumulated fees).
- `src/pairinfos.ts` — Liquidation price, trade value, opening fee calculations.
- `src/decimal.ts` — Re-exports Decimal.js configured with 128-digit precision and ROUND_DOWN.

**Config & constants**:
- `src/config.ts` — `NetworkConfig` with hardcoded mainnet/testnet contract addresses and subgraph URLs.
- `src/constants.ts` — Precision constants (PRECISION_2 through PRECISION_18), chain IDs, trading limits.
- `src/abi/` — Contract ABIs for trading, tradingStorage, pairsStorage, pairsInfo, usdc, vault, faucet.

**Key dependencies**: `viem` (Ethereum client), `decimal.js` (arbitrary precision math), `graphql-request` (subgraph queries).

## Conventions

- All source uses `.ts` extension in imports (e.g., `import { Foo } from "./foo.ts"`)
- On-chain values use scaled integers with known precision levels (1e2, 1e6, 1e9, 1e18) — see `src/constants.ts`
- Trade direction: `true` = long, `false` = short
- Collateral is denominated in USDC (6 decimals)
- Prices are scaled to 18 decimals on-chain

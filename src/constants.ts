import { Decimal } from "./decimal.ts";

// Chain IDs
export const CHAIN_ID_ARBITRUM_MAINNET = 42161; // Arbitrum One
export const CHAIN_ID_ARBITRUM_TESTNET = 421614; // Arbitrum Sepolia

// Precision values
export const PRECISION_2 = new Decimal("100");
export const PRECISION_6 = new Decimal("1000000");
export const PRECISION_9 = new Decimal("1000000000");
export const PRECISION_12 = new Decimal("1000000000000");
export const PRECISION_16 = new Decimal("10000000000000000");
export const PRECISION_18 = new Decimal("1000000000000000000");

// Trading limits
export const MAX_PROFIT_P = new Decimal("900"); // 900% max profit
export const MAX_STOP_LOSS_P = new Decimal("85");
export const MIN_LOSS_P = new Decimal("-100");
export const LIQ_THRESHOLD_P = new Decimal("90"); // -90% (of collateral)

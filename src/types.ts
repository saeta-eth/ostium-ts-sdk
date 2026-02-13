import type { Address, Hash, TransactionReceipt } from "viem";

export enum OpenOrderType {
  MARKET = 0,
  LIMIT = 1,
  STOP = 2,
}

export interface TradeParams {
  collateral: number;
  leverage: number;
  asset_type: number; // pairIndex
  direction: boolean; // true = long, false = short
  order_type?: "MARKET" | "LIMIT" | "STOP";
  tp?: number;
  sl?: number;
  builder_address?: string;
  builder_fee?: number;
  trader_address?: string;
}

export interface TradeMetrics {
  pnl: number;
  pnl_percent: number;
  rollover: number;
  funding: number;
  net_pnl: number;
  net_value: number;
  liquidation_price: number;
  price_impact: number;
  is_market_open: boolean;
  bid: number;
  mid: number;
  ask: number;
}

export interface PriceData {
  feed_id: string;
  bid: number;
  mid: number;
  ask: number;
  isMarketOpen: boolean;
  isDayTradingClosed: boolean;
  secondsToToggleIsDayTradingClosed: number;
  from: string;
  to: string;
  timestampSeconds: number;
}

export interface OrderResult {
  receipt: TransactionReceipt;
  order_id: number | null;
}

export interface TradeOnChain {
  collateral: bigint;
  openPrice: bigint;
  tp: bigint;
  sl: bigint;
  trader: Address;
  leverage: number;
  pairIndex: number;
  index: number;
  buy: boolean;
}

export interface BuilderFee {
  builder: Address;
  builderFee: number;
}

export interface PairGroup {
  id: string;
  name: string;
  minLeverage: string;
  maxLeverage: string;
  maxCollateralP: string;
  longCollateral: string;
  shortCollateral: string;
}

export interface PairFee {
  minLevPos: string;
}

export interface PairDetails {
  id: string;
  from: string;
  to: string;
  feed: string;
  overnightMaxLeverage: string;
  longOI: string;
  shortOI: string;
  maxOI: string;
  makerFeeP: string;
  takerFeeP: string;
  makerMaxLeverage: string;
  curFundingLong: string;
  curFundingShort: string;
  curRollover: string;
  totalOpenTrades: string;
  totalOpenLimitOrders: string;
  accRollover: string;
  lastRolloverBlock: string;
  rolloverFeePerBlock: string;
  accFundingLong: string;
  accFundingShort: string;
  lastFundingBlock: string;
  maxFundingFeePerBlock: string;
  lastFundingRate: string;
  hillInflectionPoint: string;
  hillPosScale: string;
  hillNegScale: string;
  springFactor: string;
  sFactorUpScaleP: string;
  sFactorDownScaleP: string;
  lastTradePrice: string;
  maxLeverage: string;
  group: PairGroup;
  fee: PairFee;
}

export interface OpenTrade {
  tradeID: string;
  collateral: string;
  leverage: string;
  highestLeverage: string;
  openPrice: string;
  stopLossPrice: string;
  takeProfitPrice: string;
  isOpen: boolean;
  timestamp: string;
  isBuy: boolean;
  notional: string;
  tradeNotional: string;
  funding: string;
  rollover: string;
  trader: string;
  index: string;
  pair: {
    id: string;
    feed: string;
    from: string;
    to: string;
    accRollover: string;
    lastRolloverBlock: string;
    rolloverFeePerBlock: string;
    accFundingLong: string;
    spreadP: string;
    accFundingShort: string;
    longOI: string;
    shortOI: string;
    maxOI: string;
    maxLeverage: string;
    hillInflectionPoint: string;
    hillPosScale: string;
    hillNegScale: string;
    springFactor: string;
    sFactorUpScaleP: string;
    sFactorDownScaleP: string;
    lastFundingBlock: string;
    maxFundingFeePerBlock: string;
    lastFundingRate: string;
  };
}

export interface LimitOrder {
  collateral: string;
  leverage: string;
  isBuy: boolean;
  isActive: boolean;
  id: string;
  openPrice: string;
  takeProfitPrice: string;
  stopLossPrice: string;
  trader: string;
  initiatedAt: string;
  limitType: string;
  pair: {
    id: string;
    feed: string;
    from: string;
    to: string;
    accRollover: string;
    lastRolloverBlock: string;
    rolloverFeePerBlock: string;
    accFundingLong: string;
    spreadP: string;
    accFundingShort: string;
    longOI: string;
    shortOI: string;
    lastFundingBlock: string;
    maxFundingFeePerBlock: string;
    lastFundingRate: string;
  };
}

export interface OrderHistory {
  id: string;
  isBuy: boolean;
  trader: string;
  notional: string;
  tradeNotional: string;
  collateral: string;
  leverage: string;
  orderType: string;
  orderAction: string;
  price: string;
  initiatedAt: string;
  executedAt: string;
  executedTx: string;
  isCancelled: boolean;
  cancelReason: string | null;
  profitPercent: string;
  totalProfitPercent: string;
  isPending: boolean;
  amountSentToTrader: string;
  rolloverFee: string;
  fundingFee: string;
  pair: {
    id: string;
    from: string;
    to: string;
    feed: string;
    longOI: string;
    shortOI: string;
    group: { name: string };
  };
}

export interface SubgraphOrder {
  id: string;
  trader: string;
  pair: { id: string; from: string; to: string; feed: string };
  tradeID: string;
  limitID: string;
  orderType: string;
  orderAction: string;
  price: string;
  priceAfterImpact: string;
  priceImpactP: string;
  collateral: string;
  notional: string;
  tradeNotional: string;
  profitPercent: string;
  totalProfitPercent: string;
  amountSentToTrader: string;
  isBuy: boolean;
  initiatedAt: string;
  executedAt: string;
  initiatedTx: string;
  executedTx: string;
  initiatedBlock: string;
  executedBlock: string;
  leverage: string;
  isPending: boolean;
  isCancelled: boolean;
  cancelReason: string | null;
  devFee: string;
  vaultFee: string;
  oracleFee: string;
  liquidationFee: string;
  fundingFee: string;
  rolloverFee: string;
  closePercent: string;
}

export interface SubgraphTrade {
  id: string;
  trader: string;
  pair: { id: string; from: string; to: string; feed: string };
  index: string;
  tradeID: string;
  tradeType: string;
  openPrice: string;
  closePrice: string;
  takeProfitPrice: string;
  stopLossPrice: string;
  collateral: string;
  notional: string;
  tradeNotional: string;
  highestLeverage: string;
  leverage: string;
  isBuy: boolean;
  isOpen: boolean;
  closeInitiated: boolean;
  funding: string;
  rollover: string;
  timestamp: string;
}

export interface FormattedPair {
  id: number;
  from: string;
  to: string;
  group: string;
  longOI: number;
  shortOI: number;
  maxOI: number;
  makerFeeP: number;
  takerFeeP: number;
  minLeverage: number;
  maxLeverage: number;
  makerMaxLeverage: number;
  groupMaxCollateralP: number;
  minLevPos: number;
  lastFundingRate: number;
  curFundingLong: number;
  curFundingShort: number;
  lastFundingBlock: number;
  overnightMaxLeverage?: number;
  price?: number;
  isMarketOpen?: boolean;
  isDayTradingClosed?: boolean;
}

export interface FundingRateResult {
  accFundingLong: string;
  accFundingShort: string;
  latestFundingRate: string;
  targetFundingRate: string;
}

export interface TrackResult {
  order: Record<string, unknown> | null;
  trade: Record<string, unknown> | null;
}

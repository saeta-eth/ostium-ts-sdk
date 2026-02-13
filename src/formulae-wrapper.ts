import { Decimal } from "./decimal.ts";
import { PRECISION_2, PRECISION_6, PRECISION_18 } from "./constants.ts";
import {
  GetCurrentRolloverFee,
  GetTradeRolloverFee,
  GetFundingRate,
  GetTradeFundingFee,
  GetPriceImpact,
  CurrentTradeProfitRaw,
  CurrentTotalProfitRaw,
  CurrentTotalProfitP,
} from "./formulae.ts";
import { getTradeLiquidationPrice } from "./pairinfos.ts";
import type { TradeMetrics, OpenTrade, PriceData } from "./types.ts";

export function getTradeMetrics(
  tradeDetails: OpenTrade,
  priceData: PriceData,
  blockNumber: number | bigint,
  pairMaxLeverage: number,
  liqMarginThresholdP: string | number = 25,
  verbose: boolean = false
): TradeMetrics {
  if (!tradeDetails || !priceData || !blockNumber) {
    return {
      pnl: 0,
      pnl_percent: 0,
      rollover: 0,
      funding: 0,
      net_pnl: 0,
      net_value: 0,
      liquidation_price: 0,
      price_impact: 0,
      is_market_open: false,
      bid: 0,
      mid: 0,
      ask: 0,
    };
  }

  const pairInfo = tradeDetails.pair;

  // Calculate current rollover fee
  const currentRolloverRaw = GetCurrentRolloverFee(
    pairInfo.accRollover,
    pairInfo.lastRolloverBlock,
    pairInfo.rolloverFeePerBlock,
    String(blockNumber)
  );

  if (verbose) {
    console.log(`Current rollover fee: ${currentRolloverRaw}`);
  }

  const tradeRolloverFee = GetTradeRolloverFee(
    new Decimal(tradeDetails.rollover).div(PRECISION_18),
    new Decimal(currentRolloverRaw).div(PRECISION_18),
    new Decimal(tradeDetails.collateral).div(PRECISION_6),
    new Decimal(tradeDetails.leverage).div(PRECISION_2)
  );

  if (verbose) {
    console.log(`Trade Rollover fee: ${tradeRolloverFee}`);
  }

  // Get funding rate
  const fundingRateRaw = GetFundingRate(
    pairInfo.accFundingLong,
    pairInfo.accFundingShort,
    pairInfo.lastFundingRate,
    pairInfo.maxFundingFeePerBlock,
    pairInfo.lastFundingBlock,
    String(blockNumber),
    pairInfo.longOI,
    pairInfo.shortOI,
    pairInfo.maxOI,
    pairInfo.hillInflectionPoint,
    pairInfo.hillPosScale,
    pairInfo.hillNegScale,
    pairInfo.springFactor,
    pairInfo.sFactorUpScaleP,
    pairInfo.sFactorDownScaleP,
    verbose
  );

  if (verbose) {
    console.log(`*** Funding rate: ${JSON.stringify(fundingRateRaw)}`);
  }

  // Calculate funding fee
  const tradeFundingFee = GetTradeFundingFee(
    new Decimal(tradeDetails.funding).div(PRECISION_18),
    tradeDetails.isBuy
      ? new Decimal(fundingRateRaw.accFundingLong)
      : new Decimal(fundingRateRaw.accFundingShort),
    new Decimal(tradeDetails.collateral).div(PRECISION_6),
    new Decimal(tradeDetails.leverage).div(PRECISION_2)
  );

  if (verbose) {
    console.log(`*** trade_funding_fee: ${tradeFundingFee}`);
  }

  // Calculate liquidation price
  const tradeLiquidationPrice = getTradeLiquidationPrice(
    new Decimal(liqMarginThresholdP).div(PRECISION_2),
    new Decimal(tradeDetails.openPrice).div(PRECISION_18),
    tradeDetails.isBuy,
    new Decimal(tradeDetails.collateral).div(PRECISION_6),
    new Decimal(tradeDetails.leverage).div(PRECISION_2),
    new Decimal(tradeRolloverFee),
    new Decimal(tradeFundingFee),
    new Decimal(pairMaxLeverage)
  );

  if (verbose) {
    console.log(`trade_liquidation_price: ${tradeLiquidationPrice}`);
  }

  // Calculate price impact
  const isOpen = false; // Get the price assuming a close
  const priceImpactRaw = GetPriceImpact(
    String(
      new Decimal(String(priceData.mid)).mul(PRECISION_18).floor()
    ),
    String(
      new Decimal(String(priceData.bid)).mul(PRECISION_18).floor()
    ),
    String(
      new Decimal(String(priceData.ask)).mul(PRECISION_18).floor()
    ),
    isOpen,
    tradeDetails.isBuy
  );
  const priceAfterImpact = priceImpactRaw.priceAfterImpact;

  // Calculate PNL (abs)
  const pnlRaw = CurrentTradeProfitRaw(
    new Decimal(tradeDetails.openPrice).div(PRECISION_18),
    new Decimal(priceAfterImpact).div(PRECISION_18),
    tradeDetails.isBuy,
    new Decimal(tradeDetails.leverage).div(PRECISION_2),
    new Decimal(tradeDetails.highestLeverage).div(PRECISION_2),
    new Decimal(tradeDetails.collateral).div(PRECISION_6)
  );

  // Calculate total profit
  const totalProfitRaw = CurrentTotalProfitRaw(
    new Decimal(tradeDetails.openPrice).div(PRECISION_18),
    new Decimal(priceAfterImpact).div(PRECISION_18),
    tradeDetails.isBuy,
    new Decimal(tradeDetails.leverage).div(PRECISION_2),
    new Decimal(tradeDetails.highestLeverage).div(PRECISION_2),
    new Decimal(tradeDetails.collateral).div(PRECISION_6),
    new Decimal(tradeRolloverFee),
    new Decimal(tradeFundingFee)
  );

  // Calculate PNL percentage
  const pnlPercentRaw = CurrentTotalProfitP(
    new Decimal(totalProfitRaw),
    new Decimal(tradeDetails.collateral).div(PRECISION_6)
  );

  // Convert values
  const pnl = pnlRaw.toNumber();
  const pnlPercent = pnlPercentRaw.toNumber();
  const netPnl = totalProfitRaw.toNumber();
  const funding = tradeFundingFee.toNumber();
  const rollover = tradeRolloverFee.toNumber();
  const netValue =
    totalProfitRaw.toNumber() +
    new Decimal(tradeDetails.collateral).div(PRECISION_6).toNumber();
  const priceImpact = new Decimal(priceAfterImpact)
    .div(PRECISION_18)
    .toNumber();

  return {
    pnl,
    pnl_percent: pnlPercent,
    rollover,
    funding,
    net_pnl: netPnl,
    net_value: netValue,
    liquidation_price: tradeLiquidationPrice.toNumber(),
    price_impact: priceImpact,
    is_market_open: priceData.isMarketOpen,
    bid: priceData.bid,
    mid: priceData.mid,
    ask: priceData.ask,
  };
}

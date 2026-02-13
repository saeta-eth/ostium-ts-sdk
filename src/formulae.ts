import { Decimal } from "./decimal.ts";
import { MAX_PROFIT_P, MIN_LOSS_P, PRECISION_2, PRECISION_6, PRECISION_18 } from "./constants.ts";
import { getPendingAccFundingFees, getTargetFundingRate } from "./funding.ts";

export function GetTakeProfitPrice(
  openPrice: Decimal | string | number,
  profitP: Decimal | string | number,
  leverage: Decimal | string | number,
  isLong: boolean
): Decimal {
  const op = new Decimal(openPrice);
  const pp = new Decimal(profitP);
  const lev = new Decimal(leverage);

  const priceDiff = op.mul(pp).div(lev.mul(100));

  const tpPrice = isLong ? op.plus(priceDiff) : op.minus(priceDiff);

  return tpPrice.gt(0) ? tpPrice : new Decimal("0");
}

export function GetStopLossPrice(
  openPrice: Decimal | string | number,
  lossP: Decimal | string | number,
  leverage: Decimal | string | number,
  isLong: boolean
): Decimal {
  const op = new Decimal(openPrice);
  const lp = new Decimal(lossP);
  const lev = new Decimal(leverage);

  const priceDiff = op.mul(lp).div(lev.mul(100));

  const slPrice = isLong ? op.minus(priceDiff) : op.plus(priceDiff);
  return slPrice.gt(0) ? slPrice : new Decimal("0");
}

export function CurrentTradeProfitP(
  openPrice: Decimal | string | number,
  currentPrice: Decimal | string | number,
  long: boolean,
  leverage: Decimal | string | number,
  highestLeverage: Decimal | string | number
): Decimal {
  const op = new Decimal(openPrice);
  const cp = new Decimal(currentPrice);
  const lev = new Decimal(leverage);
  const hLev = new Decimal(highestLeverage);

  const leverageToUse = lev.gt(hLev) ? lev : hLev;
  const priceDiff = long ? cp.minus(op) : op.minus(cp);

  let profitP = priceDiff.div(op).mul(leverageToUse).mul(100);

  if (profitP.gte(MAX_PROFIT_P)) {
    profitP = MAX_PROFIT_P;
  }

  profitP = profitP.mul(lev.div(leverageToUse));

  return profitP;
}

export function TopUpWithCollateral(
  leverage: Decimal | string | number,
  collateral: Decimal | string | number,
  addedCollateral: Decimal | string | number
): Decimal {
  const lev = new Decimal(leverage);
  const col = new Decimal(collateral);
  const added = new Decimal(addedCollateral);

  return col.mul(lev).div(col.plus(added));
}

export function TopUpWithLeverage(
  leverage: Decimal | string | number,
  desiredLeverage: Decimal | string | number,
  collateral: Decimal | string | number
): Decimal {
  const lev = new Decimal(leverage);
  const desired = new Decimal(desiredLeverage);
  const col = new Decimal(collateral);

  return col.mul(lev).div(desired).minus(col);
}

export function RemoveCollateralWithCollateral(
  leverage: Decimal | string | number,
  collateral: Decimal | string | number,
  removedCollateral: Decimal | string | number
): Decimal {
  const lev = new Decimal(leverage);
  const col = new Decimal(collateral);
  const removed = new Decimal(removedCollateral);

  return col.mul(lev).div(col.minus(removed));
}

export function RemoveCollateralFromLeverage(
  leverage: Decimal | string | number,
  desiredLeverage: Decimal | string | number,
  collateral: Decimal | string | number
): Decimal {
  const lev = new Decimal(leverage);
  const desired = new Decimal(desiredLeverage);
  const col = new Decimal(collateral);

  return col.minus(col.mul(lev).div(desired));
}

export function GetCurrentRolloverFee(
  accRollover: string,
  lastRolloverBlock: string,
  rolloverFeePerBlock: string,
  latestBlock: string
): Decimal {
  const ar = new Decimal(accRollover);
  const lrb = new Decimal(lastRolloverBlock);
  const rfpb = new Decimal(rolloverFeePerBlock);
  const lb = new Decimal(latestBlock);

  return ar.plus(lb.minus(lrb).mul(rfpb));
}

export function GetTradeRolloverFee(
  tradeRollover: Decimal,
  currentRollover: Decimal,
  collateral: Decimal,
  leverage: Decimal
): Decimal {
  return currentRollover.minus(tradeRollover).mul(collateral).mul(leverage);
}

export function GetTradeFundingFee(
  initialFunding: Decimal,
  currentFunding: Decimal,
  collateral: Decimal,
  leverage: Decimal
): Decimal {
  return currentFunding.minus(initialFunding).mul(collateral).mul(leverage);
}

export function GetPriceImpact(
  midPrice: string,
  bidPrice: string,
  askPrice: string,
  isOpen: boolean,
  isLong: boolean
): { priceImpactP: string; priceAfterImpact: string } {
  const mid = new Decimal(midPrice);
  const bid = new Decimal(bidPrice);
  const ask = new Decimal(askPrice);

  if (mid.eq(0)) {
    return { priceImpactP: "0", priceAfterImpact: "0" };
  }

  const aboveSpot = isOpen === isLong;
  const usedPrice = aboveSpot ? ask : bid;
  const priceImpactP = new Decimal(100).mul(
    mid.minus(usedPrice).abs().div(mid)
  );

  return {
    priceImpactP: priceImpactP.toString(),
    priceAfterImpact: usedPrice.toString(),
  };
}

export function CurrentTradeProfitRaw(
  openPrice: Decimal | string | number,
  currentPrice: Decimal | string | number,
  long: boolean,
  leverage: Decimal | string | number,
  highestLeverage: Decimal | string | number,
  collateral: Decimal | string | number
): Decimal {
  const profitP = CurrentTradeProfitP(
    openPrice,
    currentPrice,
    long,
    leverage,
    highestLeverage
  );
  const col = new Decimal(collateral);
  return col.mul(profitP).div(100);
}

export function CurrentTotalProfitRaw(
  openPrice: Decimal | string | number,
  currentPrice: Decimal | string | number,
  long: boolean,
  leverage: Decimal | string | number,
  highestLeverage: Decimal | string | number,
  collateral: Decimal | string | number,
  rolloverFee: Decimal | string | number,
  fundingFee: Decimal | string | number
): Decimal {
  const tradeProfit = CurrentTradeProfitRaw(
    openPrice,
    currentPrice,
    long,
    leverage,
    highestLeverage,
    collateral
  );
  return tradeProfit
    .minus(new Decimal(rolloverFee))
    .minus(new Decimal(fundingFee));
}

export function CurrentTotalProfitP(
  totalProfit: Decimal | string | number,
  collateral: Decimal | string | number
): Decimal {
  const tp = new Decimal(totalProfit);
  const col = new Decimal(collateral);
  let profitP = tp.mul(100).div(col);
  if (profitP.lte(MIN_LOSS_P)) {
    profitP = MIN_LOSS_P;
  }
  return profitP;
}

export function GetFundingRate(
  accPerOiLong: string,
  accPerOiShort: string,
  lastFundingRate: string,
  maxFundingFeePerBlock: string,
  lastUpdateBlock: string,
  latestBlock: string | number,
  oiLong: string,
  oiShort: string,
  oiCap: string,
  hillInflectionPoint: string,
  hillPosScale: string,
  hillNegScale: string,
  springFactor: string,
  sFactorUpScaleP: string,
  sFactorDownScaleP: string,
  verbose: boolean = false
): {
  accFundingLong: Decimal;
  accFundingShort: Decimal;
  latestFundingRate: Decimal;
  targetFundingRate: Decimal;
} {
  const [accFundingLong, accFundingShort, latestFundingRateResult, targetFundingRate] =
    getPendingAccFundingFees(
      new Decimal(latestBlock),
      new Decimal(lastUpdateBlock),
      new Decimal(accPerOiLong).div(PRECISION_18),
      new Decimal(accPerOiShort).div(PRECISION_18),
      new Decimal(oiLong).div(PRECISION_6),
      new Decimal(oiShort).div(PRECISION_6),
      new Decimal(oiCap).div(PRECISION_6),
      new Decimal(maxFundingFeePerBlock).div(PRECISION_18),
      new Decimal(lastFundingRate).div(PRECISION_18),
      new Decimal(hillInflectionPoint).div(PRECISION_18),
      new Decimal(hillPosScale).div(PRECISION_2),
      new Decimal(hillNegScale).div(PRECISION_2),
      new Decimal(springFactor).div(PRECISION_18),
      new Decimal(sFactorUpScaleP).div(PRECISION_2),
      new Decimal(sFactorDownScaleP).div(PRECISION_2)
    );

  return {
    accFundingLong,
    accFundingShort,
    latestFundingRate: latestFundingRateResult,
    targetFundingRate,
  };
}

// Re-export for convenience
export { getTargetFundingRate, getPendingAccFundingFees } from "./funding.ts";
export { getTradeLiquidationPrice, getTradeValue, getOpeningFee } from "./pairinfos.ts";

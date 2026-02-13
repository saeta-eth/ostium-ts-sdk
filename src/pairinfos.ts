// Port of scscript/pairinfos.py
import { Decimal } from "./decimal.ts";

const Q6 = 6;

function q(value: Decimal, dp: number): Decimal {
  return value.toDecimalPlaces(dp, Decimal.ROUND_DOWN);
}

export function getTradeLiquidationPrice(
  liqMarginThresholdP: Decimal,
  openPrice: Decimal,
  long: boolean,
  collateral: Decimal,
  leverage: Decimal,
  rolloverFee: Decimal,
  fundingFee: Decimal,
  maxLeverage: Decimal
): Decimal {
  const rawAdjustedThreshold = q(
    liqMarginThresholdP.mul(leverage).div(maxLeverage),
    Q6
  );
  const liqMarginValue = q(collateral.mul(rawAdjustedThreshold), Q6);
  const targetCollateralAfterFees = collateral
    .minus(liqMarginValue)
    .minus(rolloverFee)
    .minus(fundingFee);
  const liqPriceDistance = q(
    openPrice
      .mul(targetCollateralAfterFees)
      .div(collateral)
      .div(leverage),
    Q6
  );
  const liqPrice = long
    ? openPrice.minus(liqPriceDistance)
    : openPrice.plus(liqPriceDistance);
  return Decimal.max(new Decimal("0"), liqPrice);
}

export function getTradeValue(
  liqMarginThresholdP: Decimal,
  collateral: Decimal,
  percentProfit: Decimal,
  rolloverFee: Decimal,
  fundingFee: Decimal,
  leverage: Decimal,
  maxLeverage: Decimal
): [Decimal, Decimal] {
  const liqMarginValue = getTradeLiquidationMargin(
    liqMarginThresholdP,
    collateral,
    leverage,
    maxLeverage
  );
  const value = getTradeValuePure(
    collateral,
    percentProfit,
    rolloverFee,
    fundingFee,
    liqMarginValue
  );
  return [value, liqMarginValue];
}

export function getTradeValuePure(
  collateral: Decimal,
  percentProfit: Decimal,
  rolloverFee: Decimal,
  fundingFee: Decimal,
  liqMarginValue: Decimal
): Decimal {
  const profitPart = q(
    collateral.mul(percentProfit).div(100),
    Q6
  );
  const value = collateral
    .plus(profitPart)
    .minus(rolloverFee)
    .minus(fundingFee);
  if (value.lte(liqMarginValue)) {
    return new Decimal("0");
  }
  return value;
}

export function getTradeLiquidationMargin(
  liqMarginThresholdP: Decimal,
  collateral: Decimal,
  leverage: Decimal,
  maxLeverage: Decimal
): Decimal {
  const rawAdjustedThreshold = q(
    liqMarginThresholdP.mul(leverage).div(maxLeverage),
    Q6
  );
  return q(collateral.mul(rawAdjustedThreshold).div(100), Q6);
}

export function getOpeningFee(
  tradeSize: Decimal,
  leverage: Decimal,
  oiDelta: Decimal,
  makerMaxLeverage: Decimal,
  makerFeeP: Decimal,
  takerFeeP: Decimal
): Decimal {
  let makerAmount = new Decimal(0);
  let takerAmount = new Decimal(0);

  // Base Fee
  if (oiDelta.mul(tradeSize).lt(0) && leverage.lte(makerMaxLeverage)) {
    if (oiDelta.mul(oiDelta.plus(tradeSize)).gte(0)) {
      makerAmount = tradeSize.abs();
    } else {
      makerAmount = oiDelta.abs();
      takerAmount = oiDelta.plus(tradeSize).abs();
    }
  } else {
    takerAmount = tradeSize.abs();
  }

  const baseFee = q(makerFeeP.mul(makerAmount), Q6)
    .plus(q(takerFeeP.mul(takerAmount), Q6))
    .div(100);

  return q(baseFee, Q6);
}

// Port of scscript/funding.py
import { Decimal } from "./decimal.ts";

const Q6 = 6; // decimal places for quantization_6
const Q3 = 3;
const Q18 = 18;

function q(value: Decimal, dp: number): Decimal {
  return value.toDecimalPlaces(dp, Decimal.ROUND_DOWN);
}

export function getTargetFundingRate(
  normalizedOiDelta: Decimal,
  hillInflectionPoint: Decimal,
  maxFundingFeePerBlock: Decimal,
  hillPosScale: Decimal,
  hillNegScale: Decimal
): Decimal {
  const a = new Decimal("1.84");
  const n = 2;
  const K = new Decimal("0.16");

  const x = q(a.mul(normalizedOiDelta), Q6);
  const x2 = q(x.pow(n), Q18);
  const hill = q(x2.div(K.plus(x2)), Q18);

  let targetFr: Decimal;
  if (normalizedOiDelta.gte(0)) {
    targetFr = q(hillPosScale.mul(hill), Q18).plus(hillInflectionPoint);
  } else {
    targetFr = q(hillNegScale.neg().mul(hill), Q18).plus(hillInflectionPoint);
  }

  if (targetFr.gt(1)) {
    targetFr = new Decimal("1");
  } else if (targetFr.lt(-1)) {
    targetFr = new Decimal("-1");
  }

  return q(maxFundingFeePerBlock.mul(targetFr), Q18);
}

export function getPendingAccFundingFees(
  blockNumber: Decimal,
  lastUpdateBlock: Decimal,
  valueLong: Decimal,
  valueShort: Decimal,
  openInterestUsdcLong: Decimal,
  openInterestUsdcShort: Decimal,
  oiCap: Decimal,
  maxFundingFeePerBlock: Decimal,
  lastFundingRate: Decimal,
  hillInflectionPoint: Decimal,
  hillPosScale: Decimal,
  hillNegScale: Decimal,
  springFactor: Decimal,
  sFactorUpScale: Decimal,
  sFactorDownScaleP: Decimal
): [Decimal, Decimal, Decimal, Decimal] {
  const numBlocks = blockNumber.minus(lastUpdateBlock);
  const openInterestMax = Decimal.max(
    openInterestUsdcLong,
    openInterestUsdcShort
  );
  const normalizedOiDelta = q(
    q(
      openInterestUsdcLong.minus(openInterestUsdcShort),
      Q6
    ).div(
      q(Decimal.max(oiCap, openInterestMax), Q6)
    ),
    Q6
  );

  const targetFr = getTargetFundingRate(
    normalizedOiDelta,
    hillInflectionPoint,
    maxFundingFeePerBlock,
    hillPosScale,
    hillNegScale
  );

  // Regime selection based on funding rates
  let sFactor: Decimal;
  if (lastFundingRate.mul(targetFr).gte(0)) {
    // Same sign
    if (targetFr.abs().gt(lastFundingRate.abs())) {
      sFactor = springFactor;
    } else {
      sFactor = sFactorDownScaleP.mul(springFactor).div(100);
    }
  } else {
    sFactor = sFactorUpScale.mul(springFactor).div(100);
  }

  const expComp = exponentialApproximation(sFactor.neg().mul(numBlocks));
  const accFundingRate = q(targetFr.mul(numBlocks), Q18).plus(
    q(
      new Decimal(1)
        .minus(expComp)
        .mul(lastFundingRate.minus(targetFr))
        .div(sFactor),
      Q18
    )
  );

  const fr = targetFr.plus(
    q(lastFundingRate.minus(targetFr).mul(expComp), Q18)
  );

  let vLong = valueLong;
  let vShort = valueShort;

  if (accFundingRate.gt(0)) {
    if (openInterestUsdcLong.gt(0)) {
      vLong = vLong.plus(accFundingRate);
      if (openInterestUsdcShort.gt(0)) {
        vShort = vShort.minus(
          q(
            accFundingRate
              .mul(openInterestUsdcLong)
              .div(openInterestUsdcShort),
            Q18
          )
        );
      }
    }
  } else {
    if (openInterestUsdcShort.gt(0)) {
      vShort = vShort.minus(accFundingRate);
      if (openInterestUsdcLong.gt(0)) {
        vLong = vLong.plus(
          q(
            accFundingRate
              .mul(openInterestUsdcShort)
              .div(openInterestUsdcLong),
            Q18
          )
        );
      }
    }
  }

  return [q(vLong, Q18), q(vShort, Q18), q(fr, Q18), q(targetFr, Q18)];
}

function exponentialApproximation(value: Decimal): Decimal {
  if (value.abs().lt("0.7932312589092019")) {
    const numeratorTmp = value.plus(3);
    const numerator = q(numeratorTmp.mul(numeratorTmp), Q18).plus(3);
    const denominatorTmp = value.minus(3);
    const denominator = q(denominatorTmp.mul(denominatorTmp), Q18).plus(3);
    return q(numerator.div(denominator), Q18);
  } else if (value.abs().lte("6.906")) {
    const k = [
      new Decimal("1.648721"),
      new Decimal("1.284025"),
      new Decimal("1.133148"),
      new Decimal("1.064494"),
      new Decimal("1.031743"),
      new Decimal("1.015748"),
      new Decimal("1.007843"),
      new Decimal("1.003915"),
      new Decimal("1.001955"),
      new Decimal("1.000977"),
    ];
    let product = new Decimal("1.0");

    const integerPart = Math.floor(value.abs().toNumber());
    let decimalPart = value.abs().minus(integerPart);

    for (let i = 0; i < k.length; i++) {
      decimalPart = decimalPart.mul(2);
      if (decimalPart.gte(1)) {
        product = product.mul(k[i]!);
        decimalPart = decimalPart.minus(1);
        product = q(product, Q6);
      }
      if (decimalPart.eq(0)) {
        break;
      }
    }
    product = q(product, Q3).mul(new Decimal(2).pow(integerPart));

    return q(
      new Decimal(1).div(q(product, Q18)),
      Q3
    );
  } else {
    return new Decimal(0);
  }
}

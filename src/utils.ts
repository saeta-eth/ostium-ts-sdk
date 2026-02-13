import { Decimal } from "./decimal.ts";
import type { TradeParams } from "./types.ts";

export function formatWithPrecision(
  number: number | string,
  precision: number
): number {
  const floatNumber = Number(number);
  const rounded = Number(floatNumber.toFixed(precision));
  return rounded;
}

export function calculateFeePerHours(
  curFundingRate: string | Decimal,
  hours: number = 24,
  roundToPrecision: number = 5
): number {
  const period = hours * (10 / 3) * 60 * 60 * 100;
  const rate = new Decimal(curFundingRate).mul(period);
  return Number(rate.toFixed(roundToPrecision));
}

export function getTpSlPrices(
  tradeParams: TradeParams
): [number, number] {
  let tpPrice = 0;
  let slPrice = 0;

  if (tradeParams.tp !== undefined && String(tradeParams.tp) !== "0") {
    tpPrice = Number(tradeParams.tp);
  }

  if (tradeParams.sl !== undefined && String(tradeParams.sl) !== "0") {
    slPrice = Number(tradeParams.sl);
  }

  return [tpPrice, slPrice];
}

export function getOrderDetails(orderDetails: Record<string, unknown>) {
  const openPrice = Number(orderDetails["openPrice"]) / 1e18;
  const limitOrderCreatedTime = new Date(
    Number(orderDetails["initiatedAt"]) * 1000
  );
  const leverage = (Number(orderDetails["leverage"]) / 1e3) * 10;
  const collateral = Number(orderDetails["collateral"]) / 1e6;
  const isBuy = orderDetails["isBuy"] as boolean;
  const limitType = orderDetails["limitType"] as string;
  const [pairIndex, index] = parseLimitOrderId(
    orderDetails["id"] as string
  );
  const slPrice = Number(orderDetails["stopLossPrice"]) / 1e18;
  const tpPrice = Number(orderDetails["takeProfitPrice"]) / 1e18;

  let atLeastTradeNotional = 0;
  if (openPrice) {
    atLeastTradeNotional = (collateral * leverage) / openPrice;
  }

  return {
    limitType,
    slPrice,
    tpPrice,
    openPrice,
    leverage,
    limitOrderCreatedTime,
    collateral,
    pairIndex,
    index,
    isBuy,
    atLeastTradeNotional,
  };
}

export function getTradeDetails(tradeDetails: Record<string, unknown>) {
  const openPrice = Number(tradeDetails["openPrice"]) / 1e18;
  const slPrice = Number(tradeDetails["stopLossPrice"]) / 1e18;
  const tpPrice = Number(tradeDetails["takeProfitPrice"]) / 1e18;
  const tradeNotional = Number(tradeDetails["tradeNotional"]) / 1e18;
  const transTime = new Date(Number(tradeDetails["timestamp"]) * 1000);
  const leverage = (Number(tradeDetails["leverage"]) / 1e3) * 10;
  const collateral = Number(tradeDetails["collateral"]) / 1e6;
  const isBuy = tradeDetails["isBuy"] as boolean;
  const pairIndex = (tradeDetails["pair"] as Record<string, string>)["id"];
  const index = tradeDetails["index"] as string;

  return {
    openPrice,
    tradeNotional,
    transTime,
    leverage,
    collateral,
    pairIndex,
    index,
    isBuy,
    slPrice,
    tpPrice,
  };
}

export function parseLimitOrderId(
  limitOrderId: string
): [string, string] {
  const [_trader, pairIndex, index] = limitOrderId.split("_");
  return [pairIndex!, index!];
}

export function isNumeric(value: unknown): boolean {
  return !isNaN(Number(value));
}

export function fromErrorCodeToMessage(
  errorCode: unknown,
  verbose: boolean = false
): [string, string | null] {
  if (verbose) {
    console.log(
      "----->fromErrorCodeToMessage(error_code) called with",
      String(errorCode)
    );
  }

  const errorMap: Record<string, string> = {
    "80a71fc5": "AboveMaxAllowedCollateral()",
    f77a8069: "AlreadyMarketClosed(address,uint16,uint8)",
    eca695e1: "BelowMinLevPos()",
    "5be5878a": "DelegatedActionFailed()",
    "46c4ede2": "ExposureLimits()",
    "4f285592": "IsContract(address)",
    "084986e7": "IsDone()",
    "1309a563": "IsPaused()",
    "5c12ea62": "MaxPendingMarketOrdersReached(address)",
    e6f47fab: "MaxTradesPerPairReached(address,uint16)",
    "2a917859": "NoDelegate(address)",
    a35ee470: "NoLimitFound(address,uint16,uint8)",
    "17e08e97": "NoTradeFound(address,uint16,uint8)",
    efa9e5be: "NoTradeToTimeoutFound(uint256)",
    c7fe4d00: "NotCloseMarketTimeoutOrder(uint256)",
    "502b946d": "NotDelegate(address,address)",
    "093650d5": "NotGov(address)",
    "1add0915": "NotOpenMarketTimeoutOrder(uint256)",
    "432b6c83": "NotTradesUpKeep(address)",
    df17e316: "NotWhitelisted(address)",
    "5ac89f62": "NotYourOrder(uint256,address)",
    f3d0b126: "NullAddr()",
    cb87b762: "PairNotListed(uint16)",
    dd9397bb: "TriggerPending(address,uint16,uint8)",
    "3e0b1869": "WaitTimeout(uint256)",
    "35fe85c5": "WrongLeverage(uint32)",
    "5863f789": "WrongParams()",
    "083fbd78": "WrongSL()",
    a41bb918: "WrongTP()",
  };

  const errorStr = String(errorCode);

  for (const [hashCode, errorMessage] of Object.entries(errorMap)) {
    if (errorStr.includes(hashCode)) {
      if (verbose) {
        console.log(
          "----->fromErrorCodeToMessage(error_code) returns",
          errorMessage
        );
      }
      return [errorMessage, null];
    }
  }

  // Try to parse error object
  if (typeof errorCode === "object" && errorCode !== null) {
    const errObj = errorCode as Record<string, unknown>;
    if ("message" in errObj && typeof errObj["message"] === "string") {
      if (
        errObj["message"].includes(
          "insufficient funds for gas * price + value"
        )
      ) {
        return [
          errObj["message"],
          "Please top up your account with more ETH",
        ];
      }
      return [errObj["message"], null];
    }
  }

  if (
    errorStr.includes(
      "execution reverted: ERC20: transfer amount exceeds balance"
    )
  ) {
    return [
      "execution reverted: ERC20: transfer amount exceeds balance",
      "Please top up your account with more USDC",
    ];
  }

  const ret = "Unknown error (missing in error_map?)";
  if (verbose) {
    console.log(
      "----->Didn't find the error, so returning - fromErrorCodeToMessage(error_code) returns",
      ret
    );
  }
  return [ret, null];
}

export function toBaseUnits(amount: number, decimals: number = 6): number {
  return Math.round(Number(amount) * 10 ** decimals);
}

export function convertToScaledInteger(
  value: number | string,
  precision: number = 5,
  scale: number = 18
): bigint {
  const preciseValue = Math.round(
    new Decimal(value).mul(new Decimal(10).pow(precision)).toNumber()
  );
  const scaledValue = BigInt(preciseValue) * BigInt(10) ** BigInt(scale - precision);
  return scaledValue;
}

export function isValidDecimal(
  s: unknown,
  mustBePositive: boolean = true
): boolean {
  const num = Number(s);
  if (isNaN(num)) return false;
  if (mustBePositive && num < 0) return false;
  return true;
}

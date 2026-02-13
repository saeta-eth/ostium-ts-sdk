import { describe, test, expect } from "bun:test";
import { Decimal } from "../../src/decimal.ts";
import {
  GetTakeProfitPrice,
  GetStopLossPrice,
  CurrentTradeProfitP,
  CurrentTradeProfitRaw,
  CurrentTotalProfitRaw,
  CurrentTotalProfitP,
  TopUpWithCollateral,
  TopUpWithLeverage,
  RemoveCollateralWithCollateral,
  RemoveCollateralFromLeverage,
  GetPriceImpact,
  GetTradeRolloverFee,
  GetTradeFundingFee,
} from "../../src/formulae.ts";
import { getTradeLiquidationPrice, getTradeValue, getOpeningFee } from "../../src/pairinfos.ts";
import { getPendingAccFundingFees } from "../../src/funding.ts";

function approx(actual: Decimal | number, expected: number | string, tolerance: number = 1e-6) {
  const a = typeof actual === "number" ? actual : actual.toNumber();
  const e = typeof expected === "string" ? Number(expected) : expected;
  expect(Math.abs(a - e)).toBeLessThan(tolerance);
}

// ---- GetTakeProfitPrice ----
describe("GetTakeProfitPrice", () => {
  const cases = [
    { name: "ORIGINAL-CASE", openPrice: "100000", profitP: "900", leverage: "100", isLong: true, expected: "109000" },
    { name: "CASE-1", openPrice: "100", profitP: "10", leverage: "10", isLong: true, expected: "101" },
    { name: "CASE-2", openPrice: "100", profitP: "10", leverage: "10", isLong: false, expected: "99" },
    { name: "CASE-3", openPrice: "100", profitP: "900", leverage: "5", isLong: false, expected: "0" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = GetTakeProfitPrice(c.openPrice, c.profitP, c.leverage, c.isLong);
      approx(result, c.expected, 1e-7);
    });
  }
});

// ---- GetStopLossPrice ----
describe("GetStopLossPrice", () => {
  const cases = [
    { name: "CASE-1", openPrice: "100", lossP: "10", leverage: "10", isLong: true, expected: "99" },
    { name: "CASE-2", openPrice: "100", lossP: "10", leverage: "10", isLong: false, expected: "101" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = GetStopLossPrice(c.openPrice, c.lossP, c.leverage, c.isLong);
      approx(result, c.expected, 1e-7);
    });
  }
});

// ---- CurrentTradeProfitP ----
describe("CurrentTradeProfitP", () => {
  const cases = [
    { name: "CASE-1", openPrice: "1824.6", currentPrice: "1985.4", long: true, leverage: "10", highestLeverage: "10", expected: "88.128904" },
    { name: "CASE-2", openPrice: "1345.6", currentPrice: "1349.2", long: false, leverage: "2", highestLeverage: "2", expected: "-0.535077" },
    { name: "CASE-3", openPrice: "12450", currentPrice: "13020", long: false, leverage: "5", highestLeverage: "5", expected: "-22.891566" },
    { name: "CASE-4", openPrice: "100", currentPrice: "101", long: true, leverage: "10", highestLeverage: "10", expected: "10" },
    { name: "CASE-5", openPrice: "100", currentPrice: "99", long: false, leverage: "10", highestLeverage: "10", expected: "10" },
    { name: "CASE-6", openPrice: "100", currentPrice: "99", long: true, leverage: "10", highestLeverage: "10", expected: "-10" },
    { name: "CASE-7", openPrice: "100", currentPrice: "101", long: false, leverage: "10", highestLeverage: "10", expected: "-10" },
    { name: "CASE-8", openPrice: "1550.97411212", currentPrice: "1552.47324651", long: true, leverage: "100", highestLeverage: "100", expected: "9.665760" },
    { name: "CASE-9 (max profit)", openPrice: "100", currentPrice: "1000", long: true, leverage: "1", highestLeverage: "1", expected: "900" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = CurrentTradeProfitP(c.openPrice, c.currentPrice, c.long, c.leverage, c.highestLeverage);
      approx(result, c.expected);
    });
  }
});

// ---- CurrentTotalProfitRaw ----
describe("CurrentTotalProfitRaw", () => {
  const cases = [
    { name: "CASE-1", openPrice: "1493.3", currentPrice: "1528.21", long: true, leverage: "20", highestLeverage: "20", collateral: "500", rolloverFee: "32", fundingFee: "-145", expected: "346.777535" },
    { name: "CASE-2", openPrice: "1253", currentPrice: "1260", long: true, leverage: "500", highestLeverage: "500", collateral: "1", rolloverFee: "23", fundingFee: "-5", expected: "-15.206704" },
    { name: "CASE-3", openPrice: "73000", currentPrice: "71000", long: true, leverage: "20", highestLeverage: "20", collateral: "10000", rolloverFee: "0", fundingFee: "0", expected: "-5479.452000" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = CurrentTotalProfitRaw(c.openPrice, c.currentPrice, c.long, c.leverage, c.highestLeverage, c.collateral, c.rolloverFee, c.fundingFee);
      approx(result, c.expected, 1e-4);
    });
  }
});

// ---- CurrentTotalProfitP ----
describe("CurrentTotalProfitP", () => {
  const cases = [
    { name: "CASE-1", totalProfit: "346.777539", collateral: "500", expected: "69.355507" },
    { name: "CASE-2 (clamped to -100)", totalProfit: "-15.206703", collateral: "1", expected: "-100" },
    { name: "CASE-3", totalProfit: "1000", collateral: "10", expected: "10000" },
    { name: "CASE-4", totalProfit: "-21.90", collateral: "93.5", expected: "-23.422459" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = CurrentTotalProfitP(c.totalProfit, c.collateral);
      approx(result, c.expected);
    });
  }
});

// ---- TopUpWithCollateral ----
describe("TopUpWithCollateral", () => {
  const cases = [
    { name: "CASE-1", leverage: "10", collateral: "1000", added: "1000", expected: "5" },
    { name: "CASE-2", leverage: "10", collateral: "1000", added: "0", expected: "10" },
    { name: "CASE-3", leverage: "50", collateral: "1000", added: "49000", expected: "1" },
    { name: "CASE-4", leverage: "47", collateral: "10000", added: "48750", expected: "8" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = TopUpWithCollateral(c.leverage, c.collateral, c.added);
      approx(result, c.expected);
    });
  }
});

// ---- TopUpWithLeverage ----
describe("TopUpWithLeverage", () => {
  const cases = [
    { name: "CASE-1", leverage: "10", desiredLeverage: "5", collateral: "1000", expected: "1000" },
    { name: "CASE-2", leverage: "10", desiredLeverage: "10", collateral: "1000", expected: "0" },
    { name: "CASE-3", leverage: "50", desiredLeverage: "1", collateral: "1000", expected: "49000" },
    { name: "CASE-4", leverage: "47", desiredLeverage: "8", collateral: "10000", expected: "48750" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = TopUpWithLeverage(c.leverage, c.desiredLeverage, c.collateral);
      approx(result, c.expected);
    });
  }
});

// ---- RemoveCollateralWithCollateral ----
describe("RemoveCollateralWithCollateral", () => {
  const cases = [
    { name: "CASE-1", leverage: "10", collateral: "1000", removed: "900", expected: "100" },
    { name: "CASE-2", leverage: "10", collateral: "1000", removed: "0", expected: "10" },
    { name: "CASE-3", leverage: "1", collateral: "1000", removed: "980", expected: "50" },
    { name: "CASE-4", leverage: "8", collateral: "10000", removed: "8297.872341", expected: "47" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = RemoveCollateralWithCollateral(c.leverage, c.collateral, c.removed);
      approx(result, c.expected);
    });
  }
});

// ---- RemoveCollateralFromLeverage ----
describe("RemoveCollateralFromLeverage", () => {
  const cases = [
    { name: "CASE-1", leverage: "10", desiredLeverage: "100", collateral: "1000", expected: "900" },
    { name: "CASE-2", leverage: "10", desiredLeverage: "10", collateral: "1000", expected: "0" },
    { name: "CASE-3", leverage: "1", desiredLeverage: "50", collateral: "1000", expected: "980" },
    { name: "CASE-4", leverage: "8", desiredLeverage: "47", collateral: "10000", expected: "8297.872341" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = RemoveCollateralFromLeverage(c.leverage, c.desiredLeverage, c.collateral);
      approx(result, c.expected);
    });
  }
});

// ---- GetPriceImpact ----
describe("GetPriceImpact", () => {
  test("zero mid price", () => {
    const result = GetPriceImpact("0", "98", "0", true, true);
    expect(result.priceImpactP).toBe("0");
    expect(result.priceAfterImpact).toBe("0");
  });

  test("open long", () => {
    const result = GetPriceImpact("100", "99", "101", true, true);
    approx(Number(result.priceImpactP), "1.00", 0.01);
    expect(result.priceAfterImpact).toBe("101");
  });

  test("close long", () => {
    const result = GetPriceImpact("100", "99", "101", false, true);
    approx(Number(result.priceImpactP), "1.00", 0.01);
    expect(result.priceAfterImpact).toBe("99");
  });

  test("close short", () => {
    const result = GetPriceImpact("100", "99", "101", false, false);
    approx(Number(result.priceImpactP), "1.00", 0.01);
    expect(result.priceAfterImpact).toBe("101");
  });
});

// ---- getTradeLiquidationPrice ----
describe("getTradeLiquidationPrice", () => {
  const cases = [
    { name: "CASE-0", liqT: "0.25", openPrice: "100", isLong: true, collateral: "10", leverage: "2", rollover: "1", funding: "1", maxLev: "10", expected: "62.50" },
    { name: "CASE-1", liqT: "0.25", openPrice: "1823.52", isLong: false, collateral: "1000", leverage: "100", rollover: "10", funding: "-4", maxLev: "10", expected: "1796.057789" },
    { name: "CASE-2", liqT: "0.1", openPrice: "129.4", isLong: true, collateral: "250", leverage: "20", rollover: "5", funding: "2", maxLev: "10", expected: "124.405160" },
    { name: "CASE-3", liqT: "0.1", openPrice: "27.2", isLong: false, collateral: "100", leverage: "2", rollover: "2", funding: "-0.5", maxLev: "10", expected: "40.324000" },
    { name: "CASE-4", liqT: "0.1", openPrice: "1.34", isLong: false, collateral: "1000", leverage: "50", rollover: "23", funding: "1", maxLev: "10", expected: "1.352756" },
    { name: "CASE-5", liqT: "0.1", openPrice: "8704.50", isLong: true, collateral: "99", leverage: "20", rollover: "0", funding: "0", maxLev: "10", expected: "8356.320000" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = getTradeLiquidationPrice(
        new Decimal(c.liqT), new Decimal(c.openPrice), c.isLong,
        new Decimal(c.collateral), new Decimal(c.leverage),
        new Decimal(c.rollover), new Decimal(c.funding), new Decimal(c.maxLev)
      );
      approx(result, c.expected, 1e-5);
    });
  }
});

// ---- getTradeValue ----
describe("getTradeValue", () => {
  const cases = [
    { name: "CASE-0", liqT: "25", collateral: "100", percentProfit: "1", rollover: "0.000001", funding: "0", leverage: "10", maxLev: "10", expectedValue: "100.999999", expectedMargin: "25" },
    { name: "CASE-1", liqT: "25", collateral: "100", percentProfit: "87.769211", rollover: "1.395969", funding: "2.145623", leverage: "10", maxLev: "10", expectedValue: "184.227619", expectedMargin: "25" },
    { name: "CASE-2", liqT: "25", collateral: "200", percentProfit: "99.900994", rollover: "2.158825", funding: "3.366384", leverage: "5", maxLev: "10", expectedValue: "394.276779", expectedMargin: "25" },
    { name: "CASE-3", liqT: "20", collateral: "200", percentProfit: "99.900994", rollover: "2.158825", funding: "3.366384", leverage: "5", maxLev: "10", expectedValue: "394.276779", expectedMargin: "20" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const [value, margin] = getTradeValue(
        new Decimal(c.liqT), new Decimal(c.collateral), new Decimal(c.percentProfit),
        new Decimal(c.rollover), new Decimal(c.funding),
        new Decimal(c.leverage), new Decimal(c.maxLev)
      );
      approx(value, c.expectedValue, 1e-5);
      approx(margin, c.expectedMargin, 1e-5);
    });
  }
});

// ---- CurrentTradeProfitRaw ----
describe("CurrentTradeProfitRaw", () => {
  const cases = [
    { name: "CASE-1", openPrice: "1530", currentPrice: "1550", long: true, leverage: "30", highestLeverage: "30", collateral: "500", expected: "196.078430" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = CurrentTradeProfitRaw(c.openPrice, c.currentPrice, c.long, c.leverage, c.highestLeverage, c.collateral);
      approx(result, c.expected, 1e-5);
    });
  }
});

// ---- GetTradeRolloverFee ----
describe("GetTradeRolloverFee", () => {
  test("CASE-1", () => {
    const result = GetTradeRolloverFee(
      new Decimal("0.00432345"),
      new Decimal("0.00532355"),
      new Decimal("3000"),
      new Decimal("10")
    );
    approx(result, "30.003", 1e-6);
  });
});

// ---- GetTradeFundingFee ----
describe("GetTradeFundingFee", () => {
  test("CASE-1", () => {
    const result = GetTradeFundingFee(
      new Decimal("0.00432345"),
      new Decimal("0.00532355"),
      new Decimal("3000"),
      new Decimal("10")
    );
    approx(result, "30.003", 1e-6);
  });
});

// ---- getOpeningFee ----
describe("getOpeningFee", () => {
  const cases = [
    { name: "Full Taker", tradeSize: "-10000", leverage: "3", oiDelta: "5000", makerMaxLev: "10", makerFeeP: "0.0001", takerFeeP: "0.0003", expected: "0.02" },
    { name: "Full Maker", tradeSize: "10", leverage: "3", oiDelta: "-5000", makerMaxLev: "10", makerFeeP: "0.0001", takerFeeP: "0.0003", expected: "0.000010" },
    { name: "Maker+Taker", tradeSize: "10", leverage: "3", oiDelta: "-5", makerMaxLev: "10", makerFeeP: "0.0001", takerFeeP: "0.0003", expected: "0.000020" },
    { name: "Lower Fees", tradeSize: "10", leverage: "3", oiDelta: "-5", makerMaxLev: "10", makerFeeP: "0.00005", takerFeeP: "0.0002", expected: "0.000012" },
  ];

  for (const c of cases) {
    test(c.name, () => {
      const result = getOpeningFee(
        new Decimal(c.tradeSize), new Decimal(c.leverage), new Decimal(c.oiDelta),
        new Decimal(c.makerMaxLev), new Decimal(c.makerFeeP), new Decimal(c.takerFeeP)
      );
      approx(result, c.expected, 1e-5);
    });
  }
});

// ---- getPendingAccFundingFees ----
describe("getPendingAccFundingFees", () => {
  const P18 = new Decimal("1e18");
  const P6 = new Decimal("1e6");
  const P2 = new Decimal("100");

  function approxDec(actual: Decimal, expected: string, relTol: number = 1e-12) {
    const a = actual.toNumber();
    const e = Number(expected);
    if (e === 0) {
      expect(Math.abs(a)).toBeLessThan(1e-18);
    } else {
      expect(Math.abs((a - e) / e)).toBeLessThan(relTol);
    }
  }

  test("CASE-0", () => {
    const [accLong, accShort, latestFr] = getPendingAccFundingFees(
      new Decimal("12000"),
      new Decimal("30"),
      new Decimal("0").div(P18),
      new Decimal("0").div(P18),
      new Decimal("999999999").div(P6),
      new Decimal("0").div(P6),
      new Decimal("1000000000000").div(P6),
      new Decimal("47564687975").div(P18),
      new Decimal("19609397").div(P18),
      new Decimal("160000000000000000").div(P18),
      new Decimal("118").div(P2),
      new Decimal("91").div(P2),
      new Decimal("86000000000000").div(P18),
      new Decimal("11000").div(P2),
      new Decimal("9000").div(P2)
    );
    approxDec(accLong, "0.000045646799152794");
    approxDec(accShort, "0");
    approxDec(latestFr, "0.000000003929451136");
  });

  test("CASE-1", () => {
    const [accLong, accShort, latestFr] = getPendingAccFundingFees(
      new Decimal("100"),
      new Decimal("30"),
      new Decimal("0").div(P18),
      new Decimal("0").div(P18),
      new Decimal("999999999").div(P6),
      new Decimal("0").div(P6),
      new Decimal("1000000000000").div(P6),
      new Decimal("47564687975").div(P18),
      new Decimal("19609397").div(P18),
      new Decimal("160000000000000000").div(P18),
      new Decimal("118").div(P2),
      new Decimal("91").div(P2),
      new Decimal("86000000000000").div(P18),
      new Decimal("11000").div(P2),
      new Decimal("9000").div(P2)
    );
    approxDec(accLong, "0.000000002969071461");
    approxDec(accShort, "0");
    approxDec(latestFr, "0.000000000065175499");
  });

  test("CASE-2", () => {
    const [accLong, accShort, latestFr] = getPendingAccFundingFees(
      new Decimal("12000"),
      new Decimal("200"),
      new Decimal("12722273808").div(P18),
      new Decimal("0").div(P18),
      new Decimal("966666666").div(P6),
      new Decimal("499999999").div(P6),
      new Decimal("1000000000000").div(P6),
      new Decimal("47564687975").div(P18),
      new Decimal("129795925").div(P18),
      new Decimal("160000000000000000").div(P18),
      new Decimal("118").div(P2),
      new Decimal("91").div(P2),
      new Decimal("86000000000000").div(P18),
      new Decimal("11000").div(P2),
      new Decimal("9000").div(P2)
    );
    approxDec(accLong, "0.000045715898199632");
    approxDec(accShort, "-0.000088359473572374");
    approxDec(latestFr, "0.000000003922567501");
  });
});

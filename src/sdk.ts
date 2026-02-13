import {
  createPublicClient,
  createWalletClient,
  http,
  type PublicClient,
  type WalletClient,
  type Address,
  type Chain,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { arbitrum, arbitrumSepolia } from "viem/chains";
import { Decimal } from "./decimal.ts";
import { NetworkConfig } from "./config.ts";
import {
  CHAIN_ID_ARBITRUM_MAINNET,
  CHAIN_ID_ARBITRUM_TESTNET,
  PRECISION_2,
  PRECISION_6,
  PRECISION_9,
  PRECISION_12,
  PRECISION_18,
} from "./constants.ts";
import { Ostium } from "./ostium.ts";
import { SubgraphClient } from "./subgraph.ts";
import { Balance } from "./balance.ts";
import { Price } from "./price.ts";
import { Faucet } from "./faucet.ts";
import { getTradeMetrics } from "./formulae-wrapper.ts";
import { GetFundingRate } from "./formulae.ts";
import { getTargetFundingRate } from "./funding.ts";
import { calculateFeePerHours, formatWithPrecision } from "./utils.ts";
import type { TradeMetrics, OpenTrade, FormattedPair } from "./types.ts";

export class OstiumSDK {
  verbose: boolean;
  networkConfig: NetworkConfig;
  ostium: Ostium;
  subgraph: SubgraphClient;
  balance: Balance;
  price: Price;
  faucet: Faucet | null;

  private publicClient: PublicClient;
  private walletClient: WalletClient | null;

  constructor(
    network: string | NetworkConfig,
    privateKey?: string,
    rpcUrl?: string,
    verbose: boolean = false,
    useDelegation: boolean = false
  ) {
    this.verbose = verbose;

    const resolvedPrivateKey = privateKey || process.env["PRIVATE_KEY"];
    const resolvedRpcUrl = rpcUrl || process.env["RPC_URL"];

    if (!resolvedRpcUrl) {
      const networkName =
        typeof network === "string" && network === "mainnet"
          ? "mainnet"
          : "testnet";
      throw new Error(
        `No RPC_URL provided for ${networkName}. Please provide via constructor or RPC_URL environment variable`
      );
    }

    // Get network configuration
    if (network instanceof NetworkConfig) {
      this.networkConfig = network;
    } else if (typeof network === "string") {
      if (network === "mainnet") {
        this.networkConfig = NetworkConfig.mainnet();
      } else if (network === "testnet") {
        this.networkConfig = NetworkConfig.testnet();
      } else {
        throw new Error(
          `Unsupported network: ${network}. Use 'mainnet' or 'testnet'`
        );
      }
    } else {
      throw new Error(
        "Network must be either a NetworkConfig instance or a string ('mainnet' or 'testnet')"
      );
    }

    // Select chain
    const chain: Chain = this.networkConfig.isTestnet
      ? arbitrumSepolia
      : arbitrum;

    // Create public client
    this.publicClient = createPublicClient({
      chain,
      transport: http(resolvedRpcUrl),
    });

    // Create wallet client if private key is available
    if (resolvedPrivateKey) {
      const account = privateKeyToAccount(
        resolvedPrivateKey.startsWith("0x")
          ? (resolvedPrivateKey as `0x${string}`)
          : (`0x${resolvedPrivateKey}` as `0x${string}`)
      );
      this.walletClient = createWalletClient({
        account,
        chain,
        transport: http(resolvedRpcUrl),
      });
    } else {
      this.walletClient = null;
    }

    if (this.verbose) {
      console.log(
        `network_config: ${this.networkConfig.isTestnet ? "TESTNET" : "MAINNET"}`
      );
    }

    // Initialize sub-modules
    this.ostium = new Ostium(
      this.publicClient,
      this.walletClient,
      this.networkConfig.contracts.usdc,
      this.networkConfig.contracts.tradingStorage,
      this.networkConfig.contracts.trading,
      verbose,
      useDelegation
    );

    this.subgraph = new SubgraphClient(
      this.networkConfig.graphUrl,
      verbose
    );

    this.balance = new Balance(
      this.publicClient,
      this.networkConfig.contracts.usdc,
      verbose
    );

    this.price = new Price(verbose);

    this.faucet = this.networkConfig.isTestnet
      ? new Faucet(this.publicClient, this.walletClient, verbose)
      : null;
  }

  private log(message: string): void {
    if (this.verbose) {
      console.log(message);
    }
  }

  async getOpenTrades(
    traderAddress?: string
  ): Promise<[OpenTrade[], string]> {
    let traderPublicAddress: string;

    if (traderAddress) {
      traderPublicAddress = traderAddress;
    } else {
      traderPublicAddress = this.ostium.getPublicAddress();
    }

    this.log(`Trader public address: ${traderPublicAddress}`);
    const openTrades = await this.subgraph.getOpenTrades(traderPublicAddress);
    return [openTrades, traderPublicAddress];
  }

  async getOpenTradeMetrics(
    pairId: number | string,
    tradeIndex: number | string,
    traderAddress?: string
  ): Promise<TradeMetrics> {
    const [openTrades, traderPublicAddress] =
      await this.getOpenTrades(traderAddress);

    const liqMarginThresholdP =
      await this.subgraph.getLiqMarginThresholdP();
    this.log(
      `SDK: get_open_trade_metrics: ${liqMarginThresholdP}`
    );

    if (openTrades.length === 0) {
      throw new Error(`No Open Trades for ${traderPublicAddress}`);
    }

    let tradeDetails: OpenTrade | null = null;
    for (const t of openTrades) {
      if (
        Number(t.pair.id) === Number(pairId) &&
        Number(t.index) === Number(tradeIndex)
      ) {
        tradeDetails = t;
        break;
      }
    }

    if (!tradeDetails) {
      throw new Error(
        `Trade not found for ${traderPublicAddress} pair ${pairId} and index ${tradeIndex}`
      );
    }

    this.log(`\nTrade details: ${JSON.stringify(tradeDetails)}`);

    const priceData = await this.price.getLatestPriceJson(
      tradeDetails.pair.from,
      tradeDetails.pair.to
    );
    this.log(`\nPrice data: ${JSON.stringify(priceData)}`);

    const blockNumber = await this.ostium.getBlockNumber();
    this.log(`\nBlock number: ${blockNumber}`);

    const pairMaxLeverage = await this.getPairMaxLeverage(tradeDetails.pair.id);

    return getTradeMetrics(
      tradeDetails,
      priceData,
      blockNumber,
      pairMaxLeverage,
      liqMarginThresholdP,
      this.verbose
    );
  }

  async getTargetFundingRate(pairId: number | string): Promise<Decimal> {
    const pairDetails = await this.subgraph.getPairDetails(pairId);

    const hillInflectionPoint = new Decimal(
      pairDetails.hillInflectionPoint
    ).div(PRECISION_18);
    const maxFundingFeePerBlock = new Decimal(
      pairDetails.maxFundingFeePerBlock
    ).div(PRECISION_18);
    const hillPosScale = new Decimal(pairDetails.hillPosScale).div(
      PRECISION_2
    );
    const hillNegScale = new Decimal(pairDetails.hillNegScale).div(
      PRECISION_2
    );

    const currLongOI = new Decimal(pairDetails.longOI).div(PRECISION_6);
    const currShortOI = new Decimal(pairDetails.shortOI).div(PRECISION_6);
    const maxOI = new Decimal(pairDetails.maxOI).div(PRECISION_6);

    const openInterestMax = Decimal.max(currLongOI, currShortOI);
    const normalizedOiDelta = currLongOI
      .minus(currShortOI)
      .toDecimalPlaces(6, Decimal.ROUND_DOWN)
      .div(
        Decimal.max(maxOI, openInterestMax).toDecimalPlaces(
          6,
          Decimal.ROUND_DOWN
        )
      )
      .toDecimalPlaces(6, Decimal.ROUND_DOWN);

    const result = getTargetFundingRate(
      normalizedOiDelta,
      hillInflectionPoint,
      maxFundingFeePerBlock,
      hillPosScale,
      hillNegScale
    );

    this.log(
      `${pairDetails.from}${pairDetails.to} Target Funding rate: ${result}`
    );
    return result;
  }

  async getPairOvernightMaxLeverage(
    pairId: number | string
  ): Promise<number | null> {
    const obj = await this.subgraph.getPairDetails(pairId);
    const val = Number(obj.overnightMaxLeverage);
    return val !== 0 ? val / PRECISION_2.toNumber() : null;
  }

  async getPairMaxLeverage(pairId: number | string): Promise<number> {
    const obj = await this.subgraph.getPairDetails(pairId);
    return Number(obj.group.maxLeverage) === 0
      ? Number(obj.maxLeverage) / PRECISION_2.toNumber()
      : Number(obj.group.maxLeverage) / PRECISION_2.toNumber();
  }

  async getRolloverRateForPairId(
    pairId: number | string,
    periodHours: number = 24
  ): Promise<number> {
    const pairDetails = await this.subgraph.getPairDetails(pairId);
    const rolloverFeePerBlock = new Decimal(
      pairDetails.rolloverFeePerBlock
    ).div("1e18");
    return calculateFeePerHours(rolloverFeePerBlock.toString(), periodHours);
  }

  async getFundingRateForPairId(
    pairId: number | string,
    periodHours: number = 24
  ): Promise<[Decimal, Decimal, number, number]> {
    const pairDetails = await this.subgraph.getPairDetails(pairId);
    const blockNumber = await this.ostium.getBlockNumber();

    const lastTradePrice = pairDetails.lastTradePrice;

    const longOi = Math.floor(
      new Decimal(pairDetails.longOI)
        .mul(lastTradePrice)
        .div(PRECISION_18)
        .div(PRECISION_12)
        .toNumber()
    );

    const shortOi = Math.floor(
      new Decimal(pairDetails.shortOI)
        .mul(lastTradePrice)
        .div(PRECISION_18)
        .div(PRECISION_12)
        .toNumber()
    );

    const ret = GetFundingRate(
      pairDetails.accFundingLong,
      pairDetails.accFundingShort,
      pairDetails.lastFundingRate,
      pairDetails.maxFundingFeePerBlock,
      pairDetails.lastFundingBlock,
      String(blockNumber),
      String(longOi),
      String(shortOi),
      String(pairDetails.maxOI),
      pairDetails.hillInflectionPoint,
      pairDetails.hillPosScale,
      pairDetails.hillNegScale,
      pairDetails.springFactor,
      pairDetails.sFactorUpScaleP,
      pairDetails.sFactorDownScaleP,
      this.verbose
    );

    const accFundingLong = ret.accFundingLong;
    const accFundingShort = ret.accFundingShort;
    const fundingRate =
      ret.latestFundingRate.toNumber() *
      (10 / 3) *
      60 *
      60 *
      100 *
      periodHours;
    const targetFundingRate =
      ret.targetFundingRate.toNumber() *
      (10 / 3) *
      60 *
      60 *
      100 *
      periodHours;

    this.log(
      `${pairDetails.from}${pairDetails.to} Funding rate (${periodHours} hours): ${fundingRate}%`
    );
    this.log(
      `${pairDetails.from}${pairDetails.to} Target Funding rate (${periodHours} hours): ${targetFundingRate}%`
    );

    return [accFundingLong, accFundingShort, fundingRate, targetFundingRate];
  }

  async getFormattedPairsDetails(
    includingCurrentPriceAndMarketStatus: boolean = true
  ): Promise<FormattedPair[]> {
    const pairs = await this.subgraph.getPairs();
    const formattedPairs: FormattedPair[] = [];

    for (const pair of pairs) {
      const p2 = PRECISION_2.toNumber();
      const p6 = PRECISION_6.toNumber();
      const p9 = PRECISION_9.toNumber();
      const p18 = PRECISION_18.toNumber();

      const formatted: FormattedPair = {
        id: Number(pair.id),
        from: pair.from,
        to: pair.to,
        group: pair.group.name,
        longOI: Number(pair.longOI) / p18,
        shortOI: Number(pair.shortOI) / p18,
        maxOI: Number(pair.maxOI) / p6,
        makerFeeP: Number(pair.makerFeeP) / p6,
        takerFeeP: Number(pair.takerFeeP) / p6,
        minLeverage:
          Number(pair.group.minLeverage) === 0
            ? Number(pair.maxLeverage) / p2
            : Number(pair.group.minLeverage) / p2,
        maxLeverage:
          Number(pair.group.maxLeverage) === 0
            ? Number(pair.maxLeverage) / p2
            : Number(pair.group.maxLeverage) / p2,
        makerMaxLeverage: Number(pair.makerMaxLeverage) / p2,
        groupMaxCollateralP: Number(pair.group.maxCollateralP) / p2,
        minLevPos: Number(pair.fee.minLevPos) / p6,
        lastFundingRate: Number(pair.lastFundingRate) / p9,
        curFundingLong: Number(pair.curFundingLong) / p9,
        curFundingShort: Number(pair.curFundingShort) / p9,
        lastFundingBlock: Number(pair.lastFundingBlock),
      };

      if (Number(pair.overnightMaxLeverage) !== 0) {
        formatted.overnightMaxLeverage =
          Number(pair.overnightMaxLeverage) / p2;
      }

      if (includingCurrentPriceAndMarketStatus) {
        try {
          const [price, isMarketOpen, isDayTradingClosed] =
            await this.price.getPrice(pair.from, pair.to);
          if (price !== undefined) formatted.price = price;
          if (isMarketOpen !== undefined)
            formatted.isMarketOpen = isMarketOpen;
          if (isDayTradingClosed !== undefined)
            formatted.isDayTradingClosed = isDayTradingClosed;
        } catch {
          // Skip if price not found
        }
      }

      formattedPairs.push(formatted);
    }

    formattedPairs.sort((a, b) => a.id - b.id);
    return formattedPairs;
  }
}

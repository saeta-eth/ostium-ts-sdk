import {
  type PublicClient,
  type WalletClient,
  type Address,
  type Hash,
  type TransactionReceipt,
  type Account,
  encodeFunctionData,
  isAddress,
  keccak256,
  toBytes,
} from "viem";
import { tradingAbi } from "./abi/trading.ts";
import { tradingStorageAbi } from "./abi/tradingStorage.ts";
import { usdcAbi } from "./abi/usdc.ts";
import {
  OpenOrderType,
  type TradeParams,
  type OrderResult,
  type TrackResult,
} from "./types.ts";
import { PRECISION_2 } from "./constants.ts";
import {
  convertToScaledInteger,
  fromErrorCodeToMessage,
  getTpSlPrices,
  toBaseUnits,
} from "./utils.ts";
import type { SubgraphClient } from "./subgraph.ts";
import type { Decimal } from "./decimal.ts";

export class Ostium {
  private publicClient: PublicClient;
  private walletClient: WalletClient | null;
  private verbose: boolean;
  private usdcAddress: Address;
  private tradingStorageAddress: Address;
  private tradingAddress: Address;
  private useDelegation: boolean;
  private slippagePercentage: number = 2; // 2%

  constructor(
    publicClient: PublicClient,
    walletClient: WalletClient | null,
    usdcAddress: Address,
    tradingStorageAddress: Address,
    tradingAddress: Address,
    verbose: boolean = false,
    useDelegation: boolean = false
  ) {
    this.publicClient = publicClient;
    this.walletClient = walletClient;
    this.usdcAddress = usdcAddress;
    this.tradingStorageAddress = tradingStorageAddress;
    this.tradingAddress = tradingAddress;
    this.verbose = verbose;
    this.useDelegation = useDelegation;
  }

  private log(message: string): void {
    if (this.verbose) {
      console.log(message);
    }
  }

  private checkWalletClient(): WalletClient & { account: Account } {
    if (!this.walletClient || !this.walletClient.account) {
      throw new Error(
        "Private key is required for Ostium platform write-operations"
      );
    }
    return this.walletClient as WalletClient & { account: Account };
  }

  getPublicAddress(): Address {
    const wallet = this.checkWalletClient();
    return wallet.account.address;
  }

  async getBlockNumber(): Promise<bigint> {
    const block = await this.publicClient.getBlock({ blockTag: "latest" });
    return block.number;
  }

  setSlippagePercentage(slippage: number): void {
    this.slippagePercentage = slippage;
  }

  getSlippagePercentage(): number {
    return this.slippagePercentage;
  }

  async performTrade(
    tradeParams: TradeParams,
    atPrice: number
  ): Promise<OrderResult> {
    this.log(`Performing trade with params: ${JSON.stringify(tradeParams)}`);
    const wallet = this.checkWalletClient();
    const account = wallet.account;
    const amount = toBaseUnits(tradeParams.collateral, 6);

    await this.approve(
      account.address,
      amount,
      this.useDelegation,
      tradeParams.trader_address
    );

    try {
      const [tpPrice, slPrice] = getTpSlPrices(tradeParams);

      const trade = {
        collateral: convertToScaledInteger(tradeParams.collateral, 5, 6),
        openPrice: convertToScaledInteger(atPrice),
        tp: convertToScaledInteger(tpPrice),
        sl: convertToScaledInteger(slPrice),
        trader: account.address,
        leverage: toBaseUnits(tradeParams.leverage, 2),
        pairIndex: tradeParams.asset_type,
        index: 0,
        buy: tradeParams.direction,
      };

      let orderType = OpenOrderType.MARKET;
      if (tradeParams.order_type) {
        if (tradeParams.order_type === "LIMIT") {
          orderType = OpenOrderType.LIMIT;
        } else if (tradeParams.order_type === "STOP") {
          orderType = OpenOrderType.STOP;
        }
      }

      const slippage = Math.round(
        this.slippagePercentage * PRECISION_2.toNumber()
      );

      let builderFee = {
        builder: "0x0000000000000000000000000000000000000000" as Address,
        builderFee: 0,
      };

      if (tradeParams.builder_address && tradeParams.builder_fee !== undefined) {
        if (!isAddress(tradeParams.builder_address)) {
          throw new Error("Invalid builder address format");
        }
        if (tradeParams.builder_fee > 0.5) {
          throw new Error("Builder fee too high: Max 0.5 (0.5%)");
        }
        builderFee = {
          builder: tradeParams.builder_address as Address,
          builderFee: Number(
            convertToScaledInteger(tradeParams.builder_fee, 4, 6)
          ),
        };
      }

      let hash: Hash;

      if (this.useDelegation && tradeParams.trader_address) {
        this.log(
          `Using delegatedAction to trade on behalf of ${tradeParams.trader_address}`
        );
        const innerData = encodeFunctionData({
          abi: tradingAbi,
          functionName: "openTrade",
          args: [trade, builderFee, orderType, slippage] as any,
        });

        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "delegatedAction",
          args: [tradeParams.trader_address as Address, innerData],
          chain: wallet.chain,
          account: account,
        });
      } else {
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "openTrade",
          args: [trade, builderFee, orderType, slippage] as any,
          chain: wallet.chain,
          account: account,
        });
      }

      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash,
      });

      const orderId = this.extractOrderId(receipt);

      return { receipt, order_id: orderId };
    } catch (e) {
      const [reasonString, suggestion] = fromErrorCodeToMessage(
        e,
        this.verbose
      );
      console.log(
        `An error (${String(e)}) occurred during the trading process - parsed as ${reasonString}`
      );
      throw new Error(
        suggestion ? `${reasonString}\n\n${suggestion}` : reasonString
      );
    }
  }

  async closeTrade(
    pairId: number,
    tradeIndex: number,
    marketPrice: number,
    closePercentage: number = 100,
    traderAddress?: string
  ): Promise<OrderResult> {
    this.log(`Closing trade for pair ${pairId}, index ${tradeIndex}`);
    const wallet = this.checkWalletClient();
    const account = wallet.account;

    const closePercentageScaled = toBaseUnits(closePercentage, 2);
    const marketPriceScaled = convertToScaledInteger(marketPrice);
    const slippage = Math.round(
      this.slippagePercentage * PRECISION_2.toNumber()
    );

    let hash: Hash;

    if (this.useDelegation && traderAddress) {
      this.log(
        `Using delegatedAction to close trade on behalf of ${traderAddress}`
      );
      const innerData = encodeFunctionData({
        abi: tradingAbi,
        functionName: "closeTradeMarket",
        args: [pairId, tradeIndex, closePercentageScaled, marketPriceScaled, slippage] as any,
      });

      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "delegatedAction",
        args: [traderAddress as Address, innerData],
        chain: wallet.chain,
        account: account,
      });
    } else {
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "closeTradeMarket",
        args: [pairId, tradeIndex, closePercentageScaled, marketPriceScaled, slippage] as any,
        chain: wallet.chain,
        account: account,
      });
    }

    const receipt = await this.publicClient.waitForTransactionReceipt({ hash });
    const orderId = this.extractOrderId(receipt);

    return { receipt, order_id: orderId };
  }

  async closeMarketTimeout(
    orderId: number,
    retry: boolean = false,
    traderAddress?: string
  ): Promise<{ receipt: TransactionReceipt; order_id: number; retry: boolean }> {
    this.log(`Closing market timeout for order ${orderId}, retry=${retry}`);
    const wallet = this.checkWalletClient();
    const account = wallet.account;

    try {
      let hash: Hash;

      if (this.useDelegation && traderAddress) {
        const innerData = encodeFunctionData({
          abi: tradingAbi,
          functionName: "closeTradeMarketTimeout",
          args: [BigInt(orderId), retry],
        });
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "delegatedAction",
          args: [traderAddress as Address, innerData],
          chain: wallet.chain,
          account: account,
        });
      } else {
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "closeTradeMarketTimeout",
          args: [BigInt(orderId), retry],
          chain: wallet.chain,
          account: account,
        });
      }

      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash,
      });
      return { receipt, order_id: orderId, retry };
    } catch (e) {
      const [reasonString, suggestion] = fromErrorCodeToMessage(
        e,
        this.verbose
      );
      throw new Error(
        suggestion ? `${reasonString}\n\n${suggestion}` : reasonString
      );
    }
  }

  async openMarketTimeout(
    orderId: number,
    traderAddress?: string
  ): Promise<{ receipt: TransactionReceipt; order_id: number }> {
    this.log(`Opening market timeout for order ${orderId}`);
    const wallet = this.checkWalletClient();
    const account = wallet.account;

    try {
      let hash: Hash;

      if (this.useDelegation && traderAddress) {
        const innerData = encodeFunctionData({
          abi: tradingAbi,
          functionName: "openTradeMarketTimeout",
          args: [BigInt(orderId)],
        });
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "delegatedAction",
          args: [traderAddress as Address, innerData],
          chain: wallet.chain,
          account: account,
        });
      } else {
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "openTradeMarketTimeout",
          args: [BigInt(orderId)],
          chain: wallet.chain,
          account: account,
        });
      }

      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash,
      });
      return { receipt, order_id: orderId };
    } catch (e) {
      const [reasonString, suggestion] = fromErrorCodeToMessage(
        e,
        this.verbose
      );
      throw new Error(
        suggestion ? `${reasonString}\n\n${suggestion}` : reasonString
      );
    }
  }

  async cancelLimitOrder(
    pairId: number,
    tradeIndex: number,
    traderAddress?: string
  ): Promise<TransactionReceipt> {
    const wallet = this.checkWalletClient();
    const account = wallet.account;

    try {
      let hash: Hash;

      if (this.useDelegation && traderAddress) {
        const innerData = encodeFunctionData({
          abi: tradingAbi,
          functionName: "cancelOpenLimitOrder",
          args: [pairId, tradeIndex],
        });
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "delegatedAction",
          args: [traderAddress as Address, innerData],
          chain: wallet.chain,
          account: account,
        });
      } else {
        hash = await wallet.writeContract({
          address: this.tradingAddress,
          abi: tradingAbi,
          functionName: "cancelOpenLimitOrder",
          args: [pairId, tradeIndex],
          chain: wallet.chain,
          account: account,
        });
      }

      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash,
      });
      return receipt;
    } catch (e) {
      const [reasonString, suggestion] = fromErrorCodeToMessage(
        String(e),
        this.verbose
      );
      throw new Error(
        suggestion ? `${reasonString}\n\n${suggestion}` : reasonString
      );
    }
  }

  async removeCollateral(
    pairId: number,
    tradeIndex: number,
    removeAmount: number
  ): Promise<TransactionReceipt> {
    this.log(
      `Remove collateral for trade for pair ${pairId}, index ${tradeIndex}: ${removeAmount} USDC`
    );
    const wallet = this.checkWalletClient();
    const account = wallet.account;
    const amount = toBaseUnits(removeAmount, 6);

    const hash = await wallet.writeContract({
      address: this.tradingAddress,
      abi: tradingAbi,
      functionName: "removeCollateral",
      args: [pairId, tradeIndex, amount] as any,
      chain: wallet.chain,
      account: account,
    });

    return this.publicClient.waitForTransactionReceipt({ hash });
  }

  async addCollateral(
    pairId: number,
    index: number,
    collateral: number,
    traderAddress?: string
  ): Promise<TransactionReceipt> {
    const wallet = this.checkWalletClient();
    const account = wallet.account;
    const amount = toBaseUnits(collateral, 6);

    await this.approve(
      account.address,
      amount,
      this.useDelegation,
      traderAddress
    );

    let hash: Hash;

    if (this.useDelegation && traderAddress) {
      const innerData = encodeFunctionData({
        abi: tradingAbi,
        functionName: "topUpCollateral",
        args: [pairId, index, amount] as any,
      });
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "delegatedAction",
        args: [traderAddress as Address, innerData],
        chain: wallet.chain,
        account: account,
      });
    } else {
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "topUpCollateral",
        args: [pairId, index, amount] as any,
        chain: wallet.chain,
        account: account,
      });
    }

    return this.publicClient.waitForTransactionReceipt({ hash });
  }

  async updateTp(
    pairId: number,
    tradeIndex: number,
    tpPrice: number,
    traderAddress?: string
  ): Promise<TransactionReceipt> {
    this.log(
      `Updating TP for pair ${pairId}, index ${tradeIndex} to ${tpPrice}`
    );
    const wallet = this.checkWalletClient();
    const account = wallet.account;
    const tpValue = toBaseUnits(tpPrice, 18);

    let hash: Hash;

    if (this.useDelegation && traderAddress) {
      const innerData = encodeFunctionData({
        abi: tradingAbi,
        functionName: "updateTp",
        args: [pairId, tradeIndex, BigInt(tpValue)],
      });
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "delegatedAction",
        args: [traderAddress as Address, innerData],
        chain: wallet.chain,
        account: account,
      });
    } else {
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "updateTp",
        args: [pairId, tradeIndex, BigInt(tpValue)],
        chain: wallet.chain,
        account: account,
      });
    }

    return this.publicClient.waitForTransactionReceipt({ hash });
  }

  async updateSl(
    pairId: number,
    index: number,
    sl: number,
    traderAddress?: string
  ): Promise<TransactionReceipt> {
    const wallet = this.checkWalletClient();
    const account = wallet.account;
    const slValue = toBaseUnits(sl, 18);

    let hash: Hash;

    if (this.useDelegation && traderAddress) {
      const innerData = encodeFunctionData({
        abi: tradingAbi,
        functionName: "updateSl",
        args: [pairId, index, BigInt(slValue)],
      });
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "delegatedAction",
        args: [traderAddress as Address, innerData],
        chain: wallet.chain,
        account: account,
      });
    } else {
      hash = await wallet.writeContract({
        address: this.tradingAddress,
        abi: tradingAbi,
        functionName: "updateSl",
        args: [pairId, index, BigInt(slValue)],
        chain: wallet.chain,
        account: account,
      });
    }

    return this.publicClient.waitForTransactionReceipt({ hash });
  }

  async updateLimitOrder(
    pairId: number,
    index: number,
    price?: number,
    tp?: number,
    sl?: number
  ): Promise<TransactionReceipt> {
    const wallet = this.checkWalletClient();
    const account = wallet.account;

    // Get existing order details
    const existingOrder = await this.publicClient.readContract({
      address: this.tradingStorageAddress,
      abi: tradingStorageAbi,
      functionName: "getOpenLimitOrder",
      args: [account.address, pairId, index] as any,
    });

    const order = existingOrder as unknown as unknown[];
    const priceValue =
      price !== undefined ? convertToScaledInteger(price) : (order[1] as bigint);
    const tpValue =
      tp !== undefined ? convertToScaledInteger(tp) : (order[2] as bigint);
    const slValue =
      sl !== undefined ? convertToScaledInteger(sl) : (order[3] as bigint);

    const hash = await wallet.writeContract({
      address: this.tradingAddress,
      abi: tradingAbi,
      functionName: "updateOpenLimitOrder",
      args: [pairId, index, priceValue, tpValue, slValue] as any,
      chain: wallet.chain,
      account: account,
    });

    return this.publicClient.waitForTransactionReceipt({ hash });
  }

  async withdraw(
    amount: number,
    receivingAddress: string
  ): Promise<TransactionReceipt> {
    const wallet = this.checkWalletClient();
    const account = wallet.account;

    if (!isAddress(receivingAddress)) {
      throw new Error("Invalid Arbitrum address format");
    }

    const amountInBaseUnits = toBaseUnits(amount, 6);

    try {
      const hash = await wallet.writeContract({
        address: this.usdcAddress,
        abi: usdcAbi,
        functionName: "transfer",
        args: [receivingAddress as Address, BigInt(amountInBaseUnits)],
        chain: wallet.chain,
        account: account,
      });

      return this.publicClient.waitForTransactionReceipt({ hash });
    } catch (e) {
      const [reasonString, suggestion] = fromErrorCodeToMessage(
        String(e),
        this.verbose
      );
      throw new Error(
        suggestion ? `${reasonString}\n\n${suggestion}` : reasonString
      );
    }
  }

  async trackOrderAndTrade(
    subgraphClient: SubgraphClient,
    orderId: number | string,
    pollingInterval: number = 1,
    maxAttempts: number = 30
  ): Promise<TrackResult> {
    this.log(`Tracking order ID: ${orderId}`);

    if (!orderId) {
      throw new Error("Order ID is required");
    }

    const priceFields = [
      "price",
      "priceAfterImpact",
      "openPrice",
      "closePrice",
      "takeProfitPrice",
      "stopLossPrice",
    ];
    const collateralFields = [
      "collateral",
      "notional",
      "tradeNotional",
      "amountSentToTrader",
      "devFee",
      "vaultFee",
      "oracleFee",
      "liquidationFee",
      "fundingFee",
      "rolloverFee",
    ];
    const percentageFields = [
      "profitPercent",
      "totalProfitPercent",
      "priceImpactP",
      "leverage",
      "highestLeverage",
      "closePercent",
    ];

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const order = await subgraphClient.getOrderById(orderId);

      if (!order) {
        this.log(
          `Order ${orderId} not found yet, waiting... (attempt ${attempt + 1}/${maxAttempts})`
        );
        await new Promise((r) => setTimeout(r, pollingInterval * 1000));
        continue;
      }

      const formattedOrder = this.formatEntityValues(
        order as unknown as Record<string, unknown>,
        priceFields,
        collateralFields,
        percentageFields
      );

      if (!formattedOrder["isPending"]) {
        this.log(`Order ${orderId} has been processed`);

        if (formattedOrder["isCancelled"]) {
          this.log(
            `Order ${orderId} was cancelled: ${formattedOrder["cancelReason"] || "Unknown reason"}`
          );
          return { order: formattedOrder, trade: null };
        }

        const tradeId = formattedOrder["tradeID"] as string | undefined;
        if (tradeId) {
          this.log(`Looking for trade with ID: ${tradeId}`);
          const trade = await subgraphClient.getTradeById(tradeId);

          if (trade) {
            const formattedTrade = this.formatEntityValues(
              trade as unknown as Record<string, unknown>,
              priceFields,
              collateralFields,
              percentageFields
            );

            if (
              formattedOrder["orderAction"] === "Close" &&
              formattedTrade["isOpen"]
            ) {
              this.log(
                `Trade ${tradeId} is closing but not fully closed yet, waiting...`
              );
              await new Promise((r) =>
                setTimeout(r, pollingInterval * 1000)
              );
              continue;
            }

            this.log(`Found trade for order ${orderId}`);
            return { order: formattedOrder, trade: formattedTrade };
          }
          return { order: formattedOrder, trade: null };
        }
        return { order: formattedOrder, trade: null };
      }

      this.log(
        `Order ${orderId} is still pending, waiting... (attempt ${attempt + 1}/${maxAttempts})`
      );
      await new Promise((r) => setTimeout(r, pollingInterval * 1000));
    }

    this.log(`Max polling attempts reached for order ${orderId}`);
    const order = await subgraphClient.getOrderById(orderId);
    if (order) {
      const formattedOrder = this.formatEntityValues(
        order as unknown as Record<string, unknown>,
        priceFields,
        collateralFields,
        percentageFields
      );
      return { order: formattedOrder, trade: null };
    }
    return { order: null, trade: null };
  }

  private formatEntityValues(
    entity: Record<string, unknown>,
    priceFields: string[],
    collateralFields: string[],
    percentageFields: string[]
  ): Record<string, unknown> {
    const formatted: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(entity)) {
      if (value === null || value === undefined) {
        formatted[key] = value;
        continue;
      }

      if (
        priceFields.includes(key) &&
        (typeof value === "number" || typeof value === "string")
      ) {
        formatted[key] = Number(value) / 1e18;
      } else if (
        collateralFields.includes(key) &&
        (typeof value === "number" || typeof value === "string")
      ) {
        formatted[key] = Number(value) / 1e6;
      } else if (
        percentageFields.includes(key) &&
        (typeof value === "number" || typeof value === "string")
      ) {
        formatted[key] = Number(value) / 1e2;
      } else {
        formatted[key] = value;
      }
    }

    return formatted;
  }

  private async approve(
    accountAddress: Address,
    collateral: number,
    useDelegation: boolean,
    traderAddress?: string
  ): Promise<void> {
    const checkAddress =
      traderAddress && useDelegation
        ? (traderAddress as Address)
        : accountAddress;

    const allowance = await this.publicClient.readContract({
      address: this.usdcAddress,
      abi: usdcAbi,
      functionName: "allowance",
      args: [checkAddress, this.tradingStorageAddress],
    });

    if ((allowance as bigint) < BigInt(collateral)) {
      if (!useDelegation) {
        const wallet = this.checkWalletClient();
        const hash = await wallet.writeContract({
          address: this.usdcAddress,
          abi: usdcAbi,
          functionName: "approve",
          args: [this.tradingStorageAddress, BigInt(1000000) * BigInt(1e6)],
          chain: wallet.chain,
          account: wallet.account,
        });
        this.log(`Approval TX Hash: ${hash}`);
        await this.publicClient.waitForTransactionReceipt({ hash });
      } else {
        throw new Error(
          `Sufficient allowance for ${checkAddress} not present. Please approve the trading contract to spend USDC.`
        );
      }
    }
  }

  private extractOrderId(receipt: TransactionReceipt): number | null {
    const priceRequestedSig = keccak256(
      toBytes("PriceRequested(uint256,bytes32,uint256)")
    );

    for (const log of receipt.logs) {
      if (log.topics.length > 0 && log.topics[0] === priceRequestedSig) {
        const orderIdTopic = log.topics[1];
        if (orderIdTopic) {
          const orderId = parseInt(orderIdTopic, 16);
          this.log(`Found orderId from PriceRequested: ${orderId}`);
          return orderId;
        }
      }
    }
    return null;
  }
}

import { GraphQLClient, gql } from "graphql-request";
import type {
  PairDetails,
  OpenTrade,
  LimitOrder,
  OrderHistory,
  SubgraphOrder,
  SubgraphTrade,
} from "./types.ts";

export class SubgraphClient {
  private verbose: boolean;
  private url: string;
  private client: GraphQLClient;

  constructor(url: string, verbose: boolean = false) {
    this.verbose = verbose;
    this.url = url;
    this.client = new GraphQLClient(url);
  }

  private log(message: string): void {
    if (this.verbose) {
      console.log(message);
    }
  }

  async getPairs(): Promise<PairDetails[]> {
    this.log("Fetching available pairs");
    const query = gql`
      query getPairs {
        pairs(first: 1000) {
          id
          from
          to
          feed
          overnightMaxLeverage
          longOI
          shortOI
          maxOI
          makerFeeP
          takerFeeP
          makerMaxLeverage
          curFundingLong
          curFundingShort
          curRollover
          totalOpenTrades
          totalOpenLimitOrders
          accRollover
          lastRolloverBlock
          rolloverFeePerBlock
          accFundingLong
          accFundingShort
          lastFundingBlock
          maxFundingFeePerBlock
          lastFundingRate
          hillInflectionPoint
          hillPosScale
          hillNegScale
          springFactor
          sFactorUpScaleP
          sFactorDownScaleP
          lastTradePrice
          maxLeverage
          group {
            id
            name
            minLeverage
            maxLeverage
            maxCollateralP
            longCollateral
            shortCollateral
          }
          fee {
            minLevPos
          }
        }
      }
    `;
    const result = await this.client.request<{ pairs: PairDetails[] }>(query);
    return result.pairs;
  }

  async getPairDetails(pairId: string | number): Promise<PairDetails> {
    const query = gql`
      query getPairDetails($pair_id: ID!) {
        pair(id: $pair_id) {
          id
          from
          to
          overnightMaxLeverage
          longOI
          shortOI
          maxOI
          makerFeeP
          takerFeeP
          makerMaxLeverage
          curFundingLong
          curFundingShort
          curRollover
          totalOpenTrades
          totalOpenLimitOrders
          accRollover
          lastRolloverBlock
          rolloverFeePerBlock
          accFundingLong
          accFundingShort
          lastFundingBlock
          maxFundingFeePerBlock
          lastFundingRate
          hillInflectionPoint
          hillPosScale
          hillNegScale
          springFactor
          sFactorUpScaleP
          sFactorDownScaleP
          lastTradePrice
          maxLeverage
          group {
            id
            name
            minLeverage
            maxLeverage
            maxCollateralP
            longCollateral
            shortCollateral
          }
          fee {
            minLevPos
          }
        }
      }
    `;
    const result = await this.client.request<{ pair: PairDetails | null }>(
      query,
      { pair_id: String(pairId) }
    );
    if (!result.pair) {
      throw new Error(`No pair details found for pair ID: ${pairId}`);
    }
    return result.pair;
  }

  async getLiqMarginThresholdP(): Promise<string> {
    const query = gql`
      query metaDatas {
        metaDatas {
          liqMarginThresholdP
        }
      }
    `;
    const result = await this.client.request<{
      metaDatas: Array<{ liqMarginThresholdP: string }>;
    }>(query);
    const liqMarginThresholdP = result.metaDatas[0]!.liqMarginThresholdP;
    if (this.verbose) {
      this.log(
        `Fetched get_liq_margin_threshold_p: ${liqMarginThresholdP}%`
      );
    }
    return liqMarginThresholdP;
  }

  async getOpenTrades(address: string): Promise<OpenTrade[]> {
    const query = gql`
      query trades($trader: Bytes!) {
        trades(where: { isOpen: true, trader: $trader }) {
          tradeID
          collateral
          leverage
          highestLeverage
          openPrice
          stopLossPrice
          takeProfitPrice
          isOpen
          timestamp
          isBuy
          notional
          tradeNotional
          funding
          rollover
          trader
          index
          pair {
            id
            feed
            from
            to
            accRollover
            lastRolloverBlock
            rolloverFeePerBlock
            accFundingLong
            spreadP
            accFundingShort
            longOI
            shortOI
            maxOI
            maxLeverage
            hillInflectionPoint
            hillPosScale
            hillNegScale
            springFactor
            sFactorUpScaleP
            sFactorDownScaleP
            lastFundingBlock
            maxFundingFeePerBlock
            lastFundingRate
            maxLeverage
          }
        }
      }
    `;
    const result = await this.client.request<{ trades: OpenTrade[] }>(query, {
      trader: address,
    });
    return result.trades;
  }

  async getOrders(trader: string): Promise<LimitOrder[]> {
    const query = gql`
      query orders($trader: Bytes!) {
        limits(
          where: { trader: $trader, isActive: true }
          orderBy: initiatedAt
          orderDirection: asc
        ) {
          collateral
          leverage
          isBuy
          isActive
          id
          openPrice
          takeProfitPrice
          stopLossPrice
          trader
          initiatedAt
          limitType
          pair {
            id
            feed
            from
            to
            accRollover
            lastRolloverBlock
            rolloverFeePerBlock
            accFundingLong
            spreadP
            accFundingShort
            longOI
            shortOI
            lastFundingBlock
            maxFundingFeePerBlock
            lastFundingRate
          }
        }
      }
    `;
    const result = await this.client.request<{ limits: LimitOrder[] }>(query, {
      trader,
    });
    return result.limits;
  }

  async getRecentHistory(
    trader: string,
    lastNOrders: number = 10
  ): Promise<OrderHistory[]> {
    const query = gql`
      query ListOrdersHistory($trader: Bytes, $last_n_orders: Int) {
        orders(
          where: { trader: $trader, isPending: false }
          first: $last_n_orders
          orderBy: executedAt
          orderDirection: desc
        ) {
          id
          isBuy
          trader
          notional
          tradeNotional
          collateral
          leverage
          orderType
          orderAction
          price
          initiatedAt
          executedAt
          executedTx
          isCancelled
          cancelReason
          profitPercent
          totalProfitPercent
          isPending
          amountSentToTrader
          rolloverFee
          fundingFee
          pair {
            id
            from
            to
            feed
            longOI
            shortOI
            group {
              name
            }
          }
        }
      }
    `;
    const result = await this.client.request<{ orders: OrderHistory[] }>(
      query,
      { trader, last_n_orders: lastNOrders }
    );
    return result.orders.reverse();
  }

  async getOrderById(orderId: string | number): Promise<SubgraphOrder | null> {
    const query = gql`
      query GetOrder($order_id: ID!) {
        orders(where: { id: $order_id }) {
          id
          trader
          pair {
            id
            from
            to
            feed
          }
          tradeID
          limitID
          orderType
          orderAction
          price
          priceAfterImpact
          priceImpactP
          collateral
          notional
          tradeNotional
          profitPercent
          totalProfitPercent
          amountSentToTrader
          isBuy
          initiatedAt
          executedAt
          initiatedTx
          executedTx
          initiatedBlock
          executedBlock
          leverage
          isPending
          isCancelled
          cancelReason
          devFee
          vaultFee
          oracleFee
          liquidationFee
          fundingFee
          rolloverFee
          closePercent
        }
      }
    `;
    const result = await this.client.request<{
      orders: SubgraphOrder[];
    }>(query, { order_id: String(orderId) });
    if (result.orders && result.orders.length > 0) {
      return result.orders[0]!;
    }
    return null;
  }

  async getTradeById(tradeId: string | number): Promise<SubgraphTrade | null> {
    const query = gql`
      query GetTrade($trade_id: ID!) {
        trades(where: { id: $trade_id }) {
          id
          trader
          pair {
            id
            from
            to
            feed
          }
          index
          tradeID
          tradeType
          openPrice
          closePrice
          takeProfitPrice
          stopLossPrice
          collateral
          notional
          tradeNotional
          highestLeverage
          leverage
          isBuy
          isOpen
          closeInitiated
          funding
          rollover
          timestamp
        }
      }
    `;
    const result = await this.client.request<{
      trades: SubgraphTrade[];
    }>(query, { trade_id: String(tradeId) });
    if (result.trades && result.trades.length > 0) {
      return result.trades[0]!;
    }
    return null;
  }
}

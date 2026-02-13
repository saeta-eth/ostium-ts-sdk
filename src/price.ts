import type { PriceData } from "./types.ts";

export class Price {
  private verbose: boolean;
  private baseUrl: string;

  constructor(verbose: boolean = false) {
    this.verbose = verbose;
    this.baseUrl = "https://metadata-backend.ostium.io";
  }

  private log(message: string): void {
    if (this.verbose) {
      console.log(message);
    }
  }

  async getLatestPrices(): Promise<PriceData[]> {
    const response = await fetch(
      `${this.baseUrl}/PricePublish/latest-prices`,
      { signal: AbortSignal.timeout(30000) }
    );
    if (!response.ok) {
      throw new Error(`Failed to fetch prices: ${response.status}`);
    }
    return (await response.json()) as PriceData[];
  }

  async getLatestPriceJson(
    fromAsset: string,
    toAsset: string
  ): Promise<PriceData> {
    const prices = await this.getLatestPrices();
    for (const priceData of prices) {
      if (priceData.from === fromAsset && priceData.to === toAsset) {
        this.log(`get_latest_price_json: ${JSON.stringify(priceData)}`);
        return priceData;
      }
    }
    throw new Error(`No price found for pair: ${fromAsset}/${toAsset}`);
  }

  async getPrice(
    fromCurrency: string,
    toCurrency: string
  ): Promise<[number, boolean, boolean]> {
    this.log(`Getting price for ${fromCurrency}/${toCurrency}`);
    const prices = await this.getLatestPrices();
    for (const priceData of prices) {
      if (priceData.from === fromCurrency && priceData.to === toCurrency) {
        return [
          Number(priceData.mid ?? 0),
          priceData.isMarketOpen ?? false,
          priceData.isDayTradingClosed ?? false,
        ];
      }
    }
    throw new Error(
      `No price found for pair: ${fromCurrency}/${toCurrency}`
    );
  }
}

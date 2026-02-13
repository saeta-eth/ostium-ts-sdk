import { OstiumSDK } from "../src/index.ts";

async function main() {
  const sdk = new OstiumSDK("testnet", undefined, process.env["RPC_URL"]);

  // Get all latest prices
  const prices = await sdk.price.getLatestPrices();
  console.log("\nAll Latest Prices:");
  console.log("----------------------------------------");
  for (const priceData of prices) {
    const [price, isOpen] = await sdk.price.getPrice(priceData.from, priceData.to);
    console.log(
      `${priceData.from}/${priceData.to}: ${price?.toFixed(2)} ${priceData.to} (Market ${isOpen ? "OPEN" : "CLOSED"})`
    );
  }

  // Get specific asset pair prices
  const [btcPrice, btcOpen] = await sdk.price.getPrice("BTC", "USD");
  const [nikPrice, nikOpen] = await sdk.price.getPrice("NIK", "JPY");

  console.log("\nSpecific Pair Prices:");
  console.log("----------------------------------------");
  console.log(`BTC/USD: ${btcPrice?.toFixed(2)} USD (Market ${btcOpen ? "OPEN" : "CLOSED"})`);
  console.log(`NIK/JPY: ${nikPrice?.toFixed(2)} JPY (Market ${nikOpen ? "OPEN" : "CLOSED"})`);
}

main().catch(console.error);

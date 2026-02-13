import { OstiumSDK } from "../src/index.ts";

async function main() {
  const privateKey = process.env["PRIVATE_KEY"];
  if (!privateKey) throw new Error("PRIVATE_KEY not found in environment");

  const rpcUrl = process.env["RPC_URL"];
  if (!rpcUrl) throw new Error("RPC_URL not found in environment");

  const sdk = new OstiumSDK("mainnet", privateKey, rpcUrl, true);

  const tradeParams = {
    collateral: 10,       // USDC amount
    leverage: 100,        // Leverage multiplier
    pairId: 0,            // 0 for BTC, see pair_details for other asset types
    direction: true,      // true for Long, false for Short
    orderType: "MARKET" as const,
  };

  try {
    // Set slippage percentage (default is 2%)
    sdk.ostium.setSlippagePercentage(1);
    console.log(`Slippage percentage set to: ${sdk.ostium.getSlippagePercentage()}%`);

    // Get latest price for BTC
    const [latestPrice] = await sdk.price.getPrice("BTC", "USD");
    console.log(`Latest BTC/USD price: $${latestPrice?.toFixed(2)}`);

    // Execute trade at current market price
    console.log("Placing market order...");
    const tradeResult = await sdk.ostium.performTrade(tradeParams, latestPrice);

    console.log("Order successful!");
    console.log(`Transaction hash: ${tradeResult.receipt.transactionHash}`);
    console.log(`Order ID: ${tradeResult.orderId}`);
  } catch (e) {
    console.error(`Error placing order: ${e}`);
  }
}

main().catch(console.error);

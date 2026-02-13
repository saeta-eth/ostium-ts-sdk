import { OstiumSDK } from "../src/index.ts";

async function main() {
  const sdk = new OstiumSDK("testnet", undefined, process.env["RPC_URL"]);

  // Example address - replace with the address you want to query
  const address = "0x3750A14869d419F1069cbF7cbE47A89b2Dc1d4c4";

  // Fetch all positions for the address using the subgraph client
  const positions = await sdk.subgraph.getOpenTrades(address);

  console.log(`\nPositions for address: ${address}`);
  console.log("----------------------------------------");

  if (positions.length === 0) {
    console.log("No open positions found");
    return;
  }

  for (const position of positions) {
    console.log(`Trade ID: ${position.tradeID}`);
    console.log(`Pair Index: ${position.index}`);
    console.log(`Market: ${position.pair.from}/${position.pair.to}`);
    console.log(`Direction: ${position.isBuy ? "Long" : "Short"}`);
    console.log(`Leverage: ${Number(position.leverage) / 100}x`);
    console.log(`Collateral: ${Number(position.collateral) / 1e6} USDC`);
    console.log(`Open Price: $${(Number(position.openPrice) / 1e18).toFixed(2)}`);
    if (position.takeProfitPrice !== "0") {
      console.log(`Take Profit: $${(Number(position.takeProfitPrice) / 1e18).toFixed(2)}`);
    }
    if (position.stopLossPrice !== "0") {
      console.log(`Stop Loss: $${(Number(position.stopLossPrice) / 1e18).toFixed(2)}`);
    }
    console.log(`Notional: ${Number(position.notional) / 1e6} USDC`);
    console.log(`Funding: ${(Number(position.funding) / 1e18).toFixed(8)}`);
    console.log("----------------------------------------");
  }
}

main().catch(console.error);

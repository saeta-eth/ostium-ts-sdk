import { OstiumSDK } from "../src/index.ts";

async function main() {
  const sdk = new OstiumSDK("testnet", undefined, process.env["RPC_URL"]);

  // Example address - replace with the address you want to query
  const address = "0x3750A14869d419F1069cbF7cbE47A89b2Dc1d4c4";

  const history = await sdk.subgraph.getRecentHistory(address, 10);

  console.log(`\nHistory for address: ${address}`);
  console.log("----------------------------------------");

  if (history.length === 0) {
    console.log("No history found");
    return;
  }

  for (const record of history) {
    console.log(record);
    console.log("----------------------------------------");
  }
}

main().catch(console.error);

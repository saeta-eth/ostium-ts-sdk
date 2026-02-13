import { OstiumSDK } from "../src/index.ts";

async function main() {
  const sdk = new OstiumSDK("testnet", undefined, process.env["RPC_URL"]);

  try {
    const formattedPairs = await sdk.getFormattedPairsDetails();

    console.log("\nFormatted Pair Information:");
    console.log("----------------------------------------");

    for (const pair of formattedPairs) {
      console.log("\nFormatted Pair Details:");
      console.log("----------------------------------------");
      for (const [key, value] of Object.entries(pair)) {
        console.log(`${key}: ${value}`);
      }
      console.log("----------------------------------------");
    }
  } catch (e) {
    console.error(`Error: ${e}`);
  }
}

main().catch(console.error);

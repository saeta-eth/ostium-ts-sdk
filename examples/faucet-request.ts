import { OstiumSDK } from "../src/index.ts";

async function main() {
  const privateKey = process.env["PRIVATE_KEY"];
  if (!privateKey) throw new Error("PRIVATE_KEY not found in environment");

  const rpcUrl = process.env["RPC_URL"];
  if (!rpcUrl) throw new Error("RPC_URL not found in environment");

  const sdk = new OstiumSDK("testnet", privateKey, rpcUrl);

  if (!sdk.faucet) {
    console.log("Faucet is only available on testnet");
    return;
  }

  const address = sdk.ostium.getPublicAddress();

  try {
    const canRequest = await sdk.faucet.canRequestTokens(address as `0x${string}`);
    if (canRequest) {
      const amount = await sdk.faucet.getTokenAmount();
      console.log(`Will receive ${Number(amount) / 1e6} USDC`);

      const hash = await sdk.faucet.requestTokens();
      console.log("Tokens requested successfully!");
      console.log(`Transaction hash: ${hash}`);
    } else {
      const nextTime = await sdk.faucet.getNextRequestTime(address as `0x${string}`);
      const nextTimeStr = new Date(Number(nextTime) * 1000).toISOString();
      console.log(`Cannot request tokens yet. Next request allowed at: ${nextTimeStr}`);
    }
  } catch (e) {
    console.error(`Error: ${e}`);
  }
}

main().catch(console.error);

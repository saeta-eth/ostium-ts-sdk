import { OstiumSDK } from "../src/index.ts";

async function main() {
  const sdk = new OstiumSDK("testnet", undefined, process.env["RPC_URL"]);

  // Address to check (replace with the address you want to check)
  const address = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

  // Get both ETH and USDC balances with forced refresh
  const [ethBalance, usdcBalance] = await sdk.balance.getBalance(address as `0x${string}`, true);

  console.log("\nAddress Balances:");
  console.log("----------------------------------------");
  console.log(`Address: ${address}`);
  console.log(`ETH Balance: ${ethBalance}`);
  console.log(`USDC Balance: ${usdcBalance}`);
}

main().catch(console.error);

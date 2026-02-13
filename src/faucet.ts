import type { PublicClient, WalletClient, Address, Account } from "viem";
import { faucetAbi } from "./abi/faucet.ts";

const FAUCET_ADDRESS: Address = "0x6830C550814105d8B27bDAEC0DB391cAa7B967c8";

export class Faucet {
  private publicClient: PublicClient;
  private walletClient: WalletClient | null;
  private verbose: boolean;
  private faucetAddress: Address = FAUCET_ADDRESS;

  constructor(
    publicClient: PublicClient,
    walletClient: WalletClient | null,
    verbose: boolean = false
  ) {
    this.publicClient = publicClient;
    this.walletClient = walletClient;
    this.verbose = verbose;
  }

  private log(message: string): void {
    if (this.verbose) {
      console.log(message);
    }
  }

  private checkWalletClient(): WalletClient & { account: Account } {
    if (!this.walletClient || !this.walletClient.account) {
      throw new Error("Private key is required for Faucet operations");
    }
    return this.walletClient as WalletClient & { account: Account };
  }

  private formatWaitingTime(nextRequestTime: number): string {
    const currentTime = Math.floor(Date.now() / 1000);
    const waitSeconds = nextRequestTime - currentTime;

    if (waitSeconds <= 0) return "now";

    const waitMinutes = Math.floor(waitSeconds / 60);
    if (waitMinutes < 60) {
      return `${waitMinutes} minute${waitMinutes !== 1 ? "s" : ""}`;
    }

    const waitHours = Math.floor(waitMinutes / 60);
    const remainingMinutes = waitMinutes % 60;
    if (waitHours < 24) {
      let timeStr = `${waitHours} hour${waitHours !== 1 ? "s" : ""}`;
      if (remainingMinutes > 0) {
        timeStr += ` and ${remainingMinutes} minute${remainingMinutes !== 1 ? "s" : ""}`;
      }
      return timeStr;
    }

    const waitDays = Math.floor(waitHours / 24);
    return `${waitDays} day${waitDays !== 1 ? "s" : ""}`;
  }

  async requestTokens(): Promise<unknown> {
    const wallet = this.checkWalletClient();
    this.log("Requesting tokens from faucet");

    try {
      const hash = await wallet.writeContract({
        address: this.faucetAddress,
        abi: faucetAbi,
        functionName: "requestTokens",
        args: [],
        chain: wallet.chain,
        account: wallet.account,
      });

      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash,
      });
      return receipt;
    } catch (e) {
      const errStr = String(e);
      if (errStr.includes("NotAllowed")) {
        const nextTime = await this.getNextRequestTime(
          wallet.account.address
        );
        const waitTime = this.formatWaitingTime(Number(nextTime));
        const nextTimeStr = new Date(Number(nextTime) * 1000).toISOString();
        throw new Error(
          `Cannot request tokens yet. You can request again in ${waitTime} (at ${nextTimeStr})`
        );
      } else if (errStr.includes("NotWhitelisted")) {
        throw new Error("Address is not whitelisted for token requests");
      }
      throw new Error(`Failed to request tokens: ${errStr}`);
    }
  }

  async canRequestTokens(address: Address): Promise<boolean> {
    const nextRequestTime = await this.getNextRequestTime(address);
    const currentTime = Math.floor(Date.now() / 1000);
    return currentTime >= Number(nextRequestTime);
  }

  async getTokenAmount(): Promise<bigint> {
    this.log("Calling tokenAmount() function");
    return (await this.publicClient.readContract({
      address: this.faucetAddress,
      abi: faucetAbi,
      functionName: "tokenAmount",
    })) as bigint;
  }

  async getNextRequestTime(address: Address): Promise<bigint> {
    return (await this.publicClient.readContract({
      address: this.faucetAddress,
      abi: faucetAbi,
      functionName: "nextRequestTime",
      args: [address],
    })) as bigint;
  }
}

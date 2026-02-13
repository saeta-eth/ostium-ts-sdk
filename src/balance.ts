import type { PublicClient, Address } from "viem";
import { formatEther, formatUnits } from "viem";
import { usdcAbi } from "./abi/usdc.ts";

const REFRESH_BALANCE_SECONDS_INTERVAL = 60 * 5;

interface BalanceInfo {
  ether: string | null;
  usdc: string | null;
  lastRefresh: number | null;
}

export class Balance {
  private publicClient: PublicClient;
  private usdcAddress: Address;
  private verbose: boolean;
  private balances: Map<string, BalanceInfo> = new Map();

  constructor(
    publicClient: PublicClient,
    usdcAddress: Address,
    verbose: boolean = false
  ) {
    this.publicClient = publicClient;
    this.usdcAddress = usdcAddress;
    this.verbose = verbose;
  }

  private log(message: string): void {
    if (this.verbose) {
      console.log(message);
    }
  }

  async getBalance(
    address: Address,
    refresh: boolean = false
  ): Promise<[string, string]> {
    if (!this.balances.has(address)) {
      this.balances.set(address, {
        ether: null,
        usdc: null,
        lastRefresh: null,
      });
    }

    const balanceInfo = this.balances.get(address)!;
    const tooOld =
      balanceInfo.lastRefresh === null ||
      Date.now() / 1000 - balanceInfo.lastRefresh >
        REFRESH_BALANCE_SECONDS_INTERVAL;

    if (
      refresh ||
      tooOld ||
      balanceInfo.ether === null ||
      balanceInfo.usdc === null
    ) {
      await this.readBalances(address);
    }

    const info = this.balances.get(address)!;
    return [info.ether!, info.usdc!];
  }

  private async readBalances(address: Address): Promise<void> {
    const startTime = Date.now() / 1000;
    const [etherBal, usdcBal] = await Promise.all([
      this.getEtherBalance(address),
      this.getUsdcBalance(address),
    ]);
    this.balances.set(address, {
      ether: etherBal,
      usdc: usdcBal,
      lastRefresh: startTime,
    });
  }

  async getUsdcBalance(address: Address): Promise<string> {
    const balance = await this.publicClient.readContract({
      address: this.usdcAddress,
      abi: usdcAbi,
      functionName: "balanceOf",
      args: [address],
    });
    return formatUnits(balance as bigint, 6);
  }

  async getEtherBalance(address: Address): Promise<string> {
    const balance = await this.publicClient.getBalance({ address });
    return formatEther(balance);
  }
}

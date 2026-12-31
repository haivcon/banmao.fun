import { isAddress, zeroAddress } from "viem";

// X Layer mainnet (196). An explicitly empty override keeps local preview available.
const mainnet = "0xAEa8b0EdF382A21e2591f5F48F88933b095725b6";
const target = process.env.NEXT_PUBLIC_BANMAO_MULTISENDER?.trim() ?? mainnet;
export const multiSenderAddress = isAddress(target) && target !== zeroAddress ? target : undefined;

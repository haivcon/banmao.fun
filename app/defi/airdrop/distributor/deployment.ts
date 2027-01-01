import { isAddress, zeroAddress } from "viem";

// X Layer mainnet (196). An explicitly empty override keeps local preview available.
const mainnet = "0xCc583104860e41403572B54e3Ca6059E4EaeABCD";
const target = process.env.NEXT_PUBLIC_BANMAO_MULTISENDER?.trim() ?? mainnet;
export const multiSenderAddress = isAddress(target) && target !== zeroAddress ? target : undefined;

// Deployment on X Layer. Read mutable settings from the collection.
export const mainnet = {
  BanmaoBoxQuantum: "0x6D6d25c252B992502Cf325AB98103B22aE1e6666",
  QuantumRenderer: "0xb6de0ed3E747f0EA08C19b6013437eCbA8f60000",
  QuantumBackground: "0x52E1494F808A8Daa0D6A1a551f9C318F1E623B52",
  QuantumScene: "0xb522B64E30697Ea6B6BFa11a7F9207d6Adf04B52",
  QuantumVaultFactory: "0xEEAf58B615Daff34eE2dF834d13Ad1868E1963Ca",
  QuantumAssetVault: "0x9Ee68915F19d1d3E9A74eaEdE2B32766647eF5D3",
  QuantumGovernance: "0x27e3c8319e81a2D8968255a6E37EF033d07C922a",
} as const;
export const collections: Partial<Record<number, `0x${string}`>> = {196:mainnet.BanmaoBoxQuantum};
export const explorer = "https://web3.okx.com/vi/explorer/x-layer/evm/address/";

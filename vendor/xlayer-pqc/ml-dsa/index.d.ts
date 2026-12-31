// Type declarations for xlayer-pqc/ml-dsa (ML-DSA-65, FIPS 204).

export declare const SEED_LEN: 32;
export declare const PK_LEN: 1952;
export declare const SK_LEN: 4032;
export declare const SIG_LEN: 3309;
export declare const MIN_INPUT_LEN: 5261;
export declare const OUTPUT_LEN: 32;
export declare const ML_DSA_PRECOMPILE_ADDRESS_HEX: '0x786c617965720000000000000000000000000100';
export declare const BASE_GAS: 9000;
export declare const GAS_PER_WORD: 6;

export declare const ErrorCode: Readonly<{
  INVALID_LENGTH: 'INVALID_LENGTH';
  INPUT_TOO_SHORT: 'INPUT_TOO_SHORT';
  INVALID_TYPE: 'INVALID_TYPE';
  INVALID_HEX: 'INVALID_HEX';
  INCONSISTENT_SIGNING_KEY: 'INCONSISTENT_SIGNING_KEY';
  INVALID_OUTPUT: 'INVALID_OUTPUT';
}>;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export declare class MlDsaError extends Error {
  readonly name: 'MlDsaError';
  readonly code: ErrorCodeValue;
  /** `INVALID_LENGTH`: what was parsed, e.g. `"signature"`. */
  readonly what?: string;
  readonly expected?: number;
  readonly actual?: number;
  /** `INPUT_TOO_SHORT`: minimum input length. */
  readonly min?: number;
  constructor(
    code: ErrorCodeValue,
    message: string,
    details?: { what?: string; expected?: number; actual?: number; min?: number },
  );
}

export interface KeyPair {
  /** 4032-byte signing key. */
  secretKey: Uint8Array;
  /** 1952-byte public key. */
  publicKey: Uint8Array;
}

export declare function precompileAddress(): Uint8Array;
export declare function keygenFromSeed(seed: Uint8Array): KeyPair;
export declare function generate(): KeyPair;
export declare function getPublicKey(secretKey: Uint8Array): Uint8Array;
export declare function sign(secretKey: Uint8Array, msg: Uint8Array): Uint8Array;
export declare function signDeterministic(secretKey: Uint8Array, msg: Uint8Array): Uint8Array;
export declare function verify(publicKey: Uint8Array, msg: Uint8Array, sig: Uint8Array): boolean;
export declare function encodeVerifyInput(publicKey: Uint8Array, sig: Uint8Array, msg: Uint8Array): Uint8Array;
export declare function decodeVerifyInput(input: Uint8Array): {
  publicKey: Uint8Array;
  signature: Uint8Array;
  message: Uint8Array;
};
export declare function verifyInput(input: Uint8Array): boolean;
export declare function estimateGas(msgLen: number): number;
export declare function encodeOutput(valid: boolean): Uint8Array;
export declare function decodeOutput(output: Uint8Array | string): boolean;
export declare function ethCallRequest(input: Uint8Array): { to: string; data: string };
export declare function toHex(bytes: Uint8Array): string;
export declare function fromHex(hex: string, expectedLen?: number, what?: string): Uint8Array;

/**
 * ML-DSA-65 (FIPS 204) SDK for the XLayer ML-DSA verifier precompile.
 *
 * JavaScript port of the `xlayer-ml-dsa` Rust crate (`../../rust/ml-dsa`), built
 * on `@noble/post-quantum`. Keys, deterministic signatures and calldata are
 * byte-for-byte identical to the Rust SDK and its `libcrux-ml-dsa` backend
 * (the tests pin the Rust SDK's outputs and run the NIST ACVP and Wycheproof
 * vectors).
 *
 * - `keygenFromSeed` / `generate` create a keypair from the 32-byte FIPS 204
 *   seed ξ.
 * - `sign` produces a 3309-byte signature over a message of any length using
 *   pure FIPS 204 `ML-DSA.Sign` with an empty context string and the hedged
 *   variant (fresh randomness per signature); `signDeterministic` is the
 *   deterministic variant (`rnd = 0^32`).
 * - `verify` is pure FIPS 204 `ML-DSA.Verify` with an empty context string.
 * - `encodeVerifyInput` builds the precompile calldata `pk || sig || msg`,
 *   `estimateGas` returns its gas cost and `decodeOutput` reads the
 *   precompile's 32-byte result word.
 *
 * Every function validates its inputs and throws `MlDsaError` on malformed
 * input. A well-formed but invalid signature makes `verify` return `false`.
 *
 * @module xlayer-pqc/ml-dsa
 */

import { shake256 } from '@noble/hashes/sha3.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { randomBytes } from '@noble/post-quantum/utils.js';

/** Length of the FIPS 204 key generation seed ξ (`ML-DSA.KeyGen_internal`). */
export const SEED_LEN = 32;
/** Length of an ML-DSA-65 public key `rho || t1`. */
export const PK_LEN = 1952;
/** Length of an ML-DSA-65 signing key `rho || K || tr || s1 || s2 || t0`. */
export const SK_LEN = 4032;
/** Length of an ML-DSA-65 signature. */
export const SIG_LEN = 3309;
/** Length of the precompile input with an empty message, `pk || sig`. */
export const MIN_INPUT_LEN = PK_LEN + SIG_LEN;
/** Length of the precompile output word. */
export const OUTPUT_LEN = 32;

/** Address of the XLayer ML-DSA verifier precompile, as a `0x`-prefixed hex string. */
export const ML_DSA_PRECOMPILE_ADDRESS_HEX = '0x786c617965720000000000000000000000000100';
/** Base gas charged by the precompile for every call. Not final; may change on chain. */
export const BASE_GAS = 9000;
/** Gas charged per 32-byte word of the message (rounded up). Not final; may change on chain. */
export const GAS_PER_WORD = 6;

/** Length of the per-signature randomness `rnd`. */
const RND_LEN = 32;
/** Length of `rho`, the public matrix seed at the start of both keys. */
const RHO_LEN = 32;
/** Offset and length of `tr = SHAKE256(pk, 64)` inside the signing key. */
const TR_OFFSET = 64;
const TR_LEN = 64;

/** Error codes carried by `MlDsaError#code`. */
export const ErrorCode = Object.freeze({
  /** An input had the wrong number of bytes. */
  INVALID_LENGTH: 'INVALID_LENGTH',
  /** Precompile input shorter than `pk || sig` (the message may be empty). */
  INPUT_TOO_SHORT: 'INPUT_TOO_SHORT',
  /** An input had the wrong type (or a number was out of range). */
  INVALID_TYPE: 'INVALID_TYPE',
  /** A hex string contained non-hex characters or an odd number of digits. */
  INVALID_HEX: 'INVALID_HEX',
  /** A malformed signing key, or one whose `rho` / `tr` does not match its public key. */
  INCONSISTENT_SIGNING_KEY: 'INCONSISTENT_SIGNING_KEY',
  /** A precompile output word that is neither `0x..00` nor `0x..01`. */
  INVALID_OUTPUT: 'INVALID_OUTPUT',
});

/**
 * Errors thrown by this SDK. Mirrors the Rust crate's `Error` enum; the
 * variant is in `code`. `INVALID_LENGTH` errors also carry `what`, `expected`
 * and `actual`; `INPUT_TOO_SHORT` errors carry `min` and `actual`.
 */
export class MlDsaError extends Error {
  /**
   * @param {string} code one of `ErrorCode`
   * @param {string} message human readable description
   * @param {{ what?: string, expected?: number, actual?: number, min?: number }} [details]
   */
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'MlDsaError';
    this.code = code;
    if (details.what !== undefined) this.what = details.what;
    if (details.expected !== undefined) this.expected = details.expected;
    if (details.actual !== undefined) this.actual = details.actual;
    if (details.min !== undefined) this.min = details.min;
  }
}

/**
 * Pure (non-prehash) FIPS 204 with an empty context string, as the Rust SDK
 * and the precompile use. The precompile only supports the empty context, so
 * it is never exposed.
 */
const EMPTY_CONTEXT = new Uint8Array(0);

/** Address of the XLayer ML-DSA verifier precompile (20 bytes). Returns a fresh copy. */
export function precompileAddress() {
  return fromHex(ML_DSA_PRECOMPILE_ADDRESS_HEX, 20, 'precompile address');
}

/**
 * Derives a keypair from the 32-byte FIPS 204 seed ξ
 * (`ML-DSA.KeyGen_internal`). Deterministic: the same seed always yields the
 * same keypair. The seed is secret; keep it as protected as the signing key.
 * @param {Uint8Array} seed 32-byte seed
 * @returns {{ secretKey: Uint8Array, publicKey: Uint8Array }} 4032-byte signing
 *   key and 1952-byte public key
 * @throws {MlDsaError} `INVALID_TYPE` or `INVALID_LENGTH`
 */
export function keygenFromSeed(seed) {
  checkBytes(seed, SEED_LEN, 'seed');
  const { secretKey, publicKey } = ml_dsa65.keygen(seed);
  return { secretKey, publicKey };
}

/**
 * Generates a fresh keypair from a seed drawn from the platform CSPRNG
 * (`crypto.getRandomValues`).
 * @returns {{ secretKey: Uint8Array, publicKey: Uint8Array }}
 */
export function generate() {
  const seed = randomBytes(SEED_LEN);
  try {
    return keygenFromSeed(seed);
  } finally {
    seed.fill(0);
  }
}

/**
 * Returns the public key of a signing key. An ML-DSA signing key does not
 * contain its public key, so it is recomputed from `rho`, `s1` and `s2`, and
 * the key's `rho` and `tr = SHAKE256(pk, 64)` must match it (the Rust SDK's
 * `SigningKey::from_bytes` check).
 * @param {Uint8Array} secretKey 4032-byte signing key
 * @returns {Uint8Array} 1952-byte public key
 * @throws {MlDsaError} `INVALID_TYPE`, `INVALID_LENGTH` or `INCONSISTENT_SIGNING_KEY`
 */
export function getPublicKey(secretKey) {
  checkBytes(secretKey, SK_LEN, 'signing key');
  let publicKey;
  try {
    publicKey = ml_dsa65.getPublicKey(secretKey);
  } catch {
    // noble rejects keys whose s1 / s2 coefficients are out of range.
    throw inconsistentSigningKey('malformed signing key');
  }
  const tr = shake256(publicKey, { dkLen: TR_LEN });
  const ok =
    equalBytes(secretKey.subarray(0, RHO_LEN), publicKey.subarray(0, RHO_LEN)) &&
    equalBytes(secretKey.subarray(TR_OFFSET, TR_OFFSET + TR_LEN), tr);
  if (!ok) throw inconsistentSigningKey('invalid signing key: it does not match its public key');
  return publicKey;
}

/**
 * Signs a message of any length with pure FIPS 204 `ML-DSA.Sign`, an empty
 * context string and the hedged variant (`rnd` drawn from the platform
 * CSPRNG). Signatures differ between calls but all verify. Matches the Rust
 * SDK's `sign`.
 * The argument order follows the Rust SDK (`sign(sk, msg)`), not noble's
 * `sign(msg, sk)`.
 * @param {Uint8Array} secretKey 4032-byte signing key
 * @param {Uint8Array} msg message of any length (usually a 32-byte digest)
 * @returns {Uint8Array} 3309-byte signature
 * @throws {MlDsaError} `INVALID_TYPE`, `INVALID_LENGTH` or `INCONSISTENT_SIGNING_KEY`
 */
export function sign(secretKey, msg) {
  getPublicKey(secretKey);
  checkBytes(msg, undefined, 'message');
  const rnd = randomBytes(RND_LEN);
  try {
    return ml_dsa65.sign(msg, secretKey, { context: EMPTY_CONTEXT, extraEntropy: rnd });
  } finally {
    rnd.fill(0);
  }
}

/**
 * Signs a message of any length with pure FIPS 204 `ML-DSA.Sign`, an empty
 * context string and the deterministic variant (`rnd = 0^32`). The same key
 * and message always give the same signature, byte-for-byte identical to the
 * Rust SDK's `sign_deterministic`; prefer `sign` in production.
 * @param {Uint8Array} secretKey 4032-byte signing key
 * @param {Uint8Array} msg message of any length
 * @returns {Uint8Array} 3309-byte signature
 * @throws {MlDsaError} `INVALID_TYPE`, `INVALID_LENGTH` or `INCONSISTENT_SIGNING_KEY`
 */
export function signDeterministic(secretKey, msg) {
  getPublicKey(secretKey);
  checkBytes(msg, undefined, 'message');
  return ml_dsa65.sign(msg, secretKey, { context: EMPTY_CONTEXT, extraEntropy: false });
}

/**
 * Verifies a signature with pure FIPS 204 `ML-DSA.Verify` and an empty
 * context string, matching the XLayer precompile. Malformed signatures (bad
 * hint encoding, norm violations) return `false`.
 * @param {Uint8Array} publicKey 1952-byte public key
 * @param {Uint8Array} msg message of any length
 * @param {Uint8Array} sig 3309-byte signature
 * @returns {boolean} `true` if the signature is valid
 * @throws {MlDsaError} `INVALID_TYPE` or `INVALID_LENGTH` for malformed inputs
 */
export function verify(publicKey, msg, sig) {
  checkBytes(publicKey, PK_LEN, 'public key');
  checkBytes(msg, undefined, 'message');
  checkBytes(sig, SIG_LEN, 'signature');
  try {
    return ml_dsa65.verify(sig, msg, publicKey, { context: EMPTY_CONTEXT });
  } catch {
    return false;
  }
}

/**
 * Builds the precompile calldata `pk(1952) || sig(3309) || msg`
 * (`MIN_INPUT_LEN + msg.length` bytes). Note the field order differs from
 * the SLH-DSA precompile (`pk || msg || sig`).
 * @param {Uint8Array} publicKey 1952-byte public key
 * @param {Uint8Array} sig 3309-byte signature
 * @param {Uint8Array} msg message of any length
 * @returns {Uint8Array} calldata
 * @throws {MlDsaError} `INVALID_TYPE` or `INVALID_LENGTH`
 */
export function encodeVerifyInput(publicKey, sig, msg) {
  checkBytes(publicKey, PK_LEN, 'public key');
  checkBytes(sig, SIG_LEN, 'signature');
  checkBytes(msg, undefined, 'message');
  const input = new Uint8Array(MIN_INPUT_LEN + msg.length);
  input.set(publicKey, 0);
  input.set(sig, PK_LEN);
  input.set(msg, MIN_INPUT_LEN);
  return input;
}

/**
 * Splits precompile calldata back into its parts (copies, not views).
 * @param {Uint8Array} input calldata, at least `MIN_INPUT_LEN` bytes
 * @returns {{ publicKey: Uint8Array, signature: Uint8Array, message: Uint8Array }}
 * @throws {MlDsaError} `INVALID_TYPE` or `INPUT_TOO_SHORT`
 */
export function decodeVerifyInput(input) {
  checkInput(input);
  return {
    publicKey: input.slice(0, PK_LEN),
    signature: input.slice(PK_LEN, MIN_INPUT_LEN),
    message: input.slice(MIN_INPUT_LEN),
  };
}

/**
 * Verifies precompile calldata locally, mirroring the on-chain check.
 * @param {Uint8Array} input calldata
 * @returns {boolean}
 * @throws {MlDsaError} `INVALID_TYPE` or `INPUT_TOO_SHORT`
 */
export function verifyInput(input) {
  const { publicKey, signature, message } = decodeVerifyInput(input);
  return verify(publicKey, message, signature);
}

/**
 * Gas the precompile charges for a message of `msgLen` bytes:
 * `BASE_GAS + GAS_PER_WORD * ceil(msgLen / 32)`. A 32-byte digest costs 9006
 * and an empty message 9000. The schedule is not final; treat the result as
 * an estimate.
 * @param {number} msgLen non-negative safe integer
 * @returns {number}
 * @throws {MlDsaError} `INVALID_TYPE`
 */
export function estimateGas(msgLen) {
  if (!Number.isSafeInteger(msgLen) || msgLen < 0) {
    throw new MlDsaError(ErrorCode.INVALID_TYPE, 'msgLen must be a non-negative safe integer');
  }
  return BASE_GAS + GAS_PER_WORD * Math.ceil(msgLen / 32);
}

/**
 * Encodes a verification result as the precompile's 32-byte output word.
 * @param {boolean} valid
 * @returns {Uint8Array} 32-byte word, `0x..01` or `0x..00`
 */
export function encodeOutput(valid) {
  if (typeof valid !== 'boolean') {
    throw new MlDsaError(ErrorCode.INVALID_TYPE, 'valid must be a boolean');
  }
  const word = new Uint8Array(OUTPUT_LEN);
  word[OUTPUT_LEN - 1] = valid ? 1 : 0;
  return word;
}

/**
 * Decodes the precompile's 32-byte output word: `0x..01` is `true`, `0x..00`
 * is `false`. Accepts raw bytes or the hex `result` string of an `eth_call`.
 * @param {Uint8Array | string} output 32-byte word or its hex encoding
 * @returns {boolean}
 * @throws {MlDsaError} `INVALID_LENGTH` if not exactly 32 bytes (e.g. the
 *   empty `0x` result of a failed call), `INVALID_HEX`, `INVALID_TYPE`, or
 *   `INVALID_OUTPUT` for any other 32-byte value
 */
export function decodeOutput(output) {
  const word = typeof output === 'string' ? fromHex(output, undefined, 'precompile output') : output;
  checkBytes(word, OUTPUT_LEN, 'precompile output');
  for (let i = 0; i < OUTPUT_LEN - 1; i++) {
    if (word[i] !== 0) throw invalidOutput();
  }
  if (word[OUTPUT_LEN - 1] === 1) return true;
  if (word[OUTPUT_LEN - 1] === 0) return false;
  throw invalidOutput();
}

/**
 * Builds the `eth_call` transaction object for the precompile.
 * @param {Uint8Array} input calldata from `encodeVerifyInput`
 * @returns {{ to: string, data: string }}
 * @throws {MlDsaError} `INVALID_TYPE` or `INPUT_TOO_SHORT`
 */
export function ethCallRequest(input) {
  checkInput(input);
  return { to: ML_DSA_PRECOMPILE_ADDRESS_HEX, data: toHex(input) };
}

/**
 * Encodes bytes as `0x`-prefixed lowercase hex.
 * @param {Uint8Array} bytes
 * @returns {string}
 * @throws {MlDsaError} `INVALID_TYPE`
 */
export function toHex(bytes) {
  checkBytes(bytes, undefined, 'bytes');
  let out = '0x';
  for (const b of bytes) out += HEX_DIGITS[b];
  return out;
}

/**
 * Decodes hex (optionally `0x`/`0X`-prefixed) into bytes.
 * @param {string} hex
 * @param {number} [expectedLen] if set, the decoded length must match
 * @param {string} [what] name used in error messages
 * @returns {Uint8Array}
 * @throws {MlDsaError} `INVALID_TYPE`, `INVALID_HEX` or `INVALID_LENGTH`
 */
export function fromHex(hex, expectedLen, what = 'hex input') {
  if (typeof hex !== 'string') {
    throw new MlDsaError(ErrorCode.INVALID_TYPE, `${what} must be a hex string`);
  }
  const s = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex;
  if (s.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(s)) {
    throw new MlDsaError(ErrorCode.INVALID_HEX, 'invalid hex encoding');
  }
  if (expectedLen !== undefined && s.length / 2 !== expectedLen) {
    throw invalidLength(what, expectedLen, s.length / 2);
  }
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(s.slice(2 * i, 2 * i + 2), 16);
  }
  return out;
}

const HEX_DIGITS = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

function invalidLength(what, expected, actual) {
  return new MlDsaError(
    ErrorCode.INVALID_LENGTH,
    `invalid ${what} length: expected ${expected} bytes, got ${actual}`,
    { what, expected, actual },
  );
}

function invalidOutput() {
  return new MlDsaError(ErrorCode.INVALID_OUTPUT, 'invalid precompile output word');
}

function inconsistentSigningKey(message) {
  return new MlDsaError(ErrorCode.INCONSISTENT_SIGNING_KEY, message);
}

/**
 * @param {unknown} value
 * @param {number | undefined} len required length, or `undefined` for any
 * @param {string} what
 */
function checkBytes(value, len, what) {
  if (!(value instanceof Uint8Array)) {
    throw new MlDsaError(ErrorCode.INVALID_TYPE, `${what} must be a Uint8Array`);
  }
  if (len !== undefined && value.length !== len) {
    throw invalidLength(what, len, value.length);
  }
}

/** Precompile input: a `Uint8Array` of at least `MIN_INPUT_LEN` bytes. */
function checkInput(input) {
  checkBytes(input, undefined, 'precompile input');
  if (input.length < MIN_INPUT_LEN) {
    throw new MlDsaError(
      ErrorCode.INPUT_TOO_SHORT,
      `precompile input too short: expected at least ${MIN_INPUT_LEN} bytes, got ${input.length}`,
      { min: MIN_INPUT_LEN, actual: input.length },
    );
  }
}

/** Constant-time comparison of two equal-length byte arrays. */
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

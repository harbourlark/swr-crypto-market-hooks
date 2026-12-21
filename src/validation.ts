import type { CandleInterval } from '@siebly/hyperliquid-api';
import { ALL_EXCHANGES, VALID_CANDLE_INTERVALS, type ExchangeId } from './types.js';

const EXCHANGE_SET = new Set<string>(ALL_EXCHANGES);
const INTERVAL_SET = new Set<string>(VALID_CANDLE_INTERVALS);
const SYMBOL_PATTERN = /^[A-Z0-9]{1,15}$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export function normalizeBase(symbol: string): string {
  return symbol
    .trim()
    .toUpperCase()
    .replace(/[-/_]?(USDT|USDC|USD|PERP)$/, '');
}

export function isExchangeId(value: string): value is ExchangeId {
  return EXCHANGE_SET.has(value);
}

export function isCandleInterval(value: string): value is CandleInterval {
  return INTERVAL_SET.has(value);
}

export function isHyperliquidAddress(value: string): boolean {
  return ADDRESS_PATTERN.test(value.trim());
}

export function assertValidSymbol(rawSymbol: string): string {
  const base = normalizeBase(rawSymbol);
  if (!SYMBOL_PATTERN.test(base)) {
    throw new RangeError(`Invalid symbol "${rawSymbol}": expected 1-15 alphanumeric characters (e.g. BTC, ETH, SOL)`);
  }
  return base;
}

export function assertValidExchange(value: string): ExchangeId {
  if (!isExchangeId(value)) {
    throw new RangeError(`Unsupported exchange "${value}". Expected one of: ${ALL_EXCHANGES.join(', ')}`);
  }
  return value;
}

export function assertValidInterval(value: string): CandleInterval {
  if (!isCandleInterval(value)) {
    throw new RangeError(
      `Unsupported candle interval "${value}". Expected one of: ${VALID_CANDLE_INTERVALS.join(', ')}`,
    );
  }
  return value;
}

export function assertValidAddress(rawAddress: string): string {
  const trimmed = rawAddress.trim();
  if (!ADDRESS_PATTERN.test(trimmed)) {
    throw new RangeError(`Invalid Hyperliquid address "${rawAddress}": expected 0x followed by 40 hex characters`);
  }
  return trimmed;
}

export function clampPositiveInt(value: number, fallback: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(Math.trunc(value), max));
}

/** Deduplicates exchanges while preserving first-seen order and validating every entry. */
export function dedupeExchanges(exchanges: ReadonlyArray<ExchangeId>): ExchangeId[] {
  const seen = new Set<ExchangeId>();
  const result: ExchangeId[] = [];
  for (const raw of exchanges) {
    const exchange = assertValidExchange(raw);
    if (!seen.has(exchange)) {
      seen.add(exchange);
      result.push(exchange);
    }
  }
  return result;
}

/** Races a promise against an optional timeout, always clearing the timer when settled. */
export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number | undefined, label: string): Promise<T> {
  if (timeoutMs === undefined) {
    return promise;
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError(`Invalid timeoutMs "${timeoutMs}": expected a positive number of milliseconds`);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

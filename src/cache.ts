import type { CryptoSwrKey } from './keys.js';
import type { ExchangeId } from './types.js';
import { normalizeBase } from './validation.js';

export type HyperliquidKeyScope = 'perps' | 'candles' | 'account' | 'mids' | 'l2Book';

export interface OrderBookKeyFilter {
  readonly exchange?: ExchangeId;
  readonly symbol?: string;
}

/**
 * Runtime type guard for SWR keys created by `cryptoSwrKeys.*`.
 * Useful as a filter predicate in SWR's global `mutate(isCryptoSwrKey)`.
 */
export function isCryptoSwrKey(key: unknown): key is CryptoSwrKey {
  return Array.isArray(key) && key.length >= 2 && key[0] === 'crypto';
}

/**
 * Builds a predicate for SWR's global `mutate(matcher)` that targets cached
 * order book keys, optionally filtered by exchange and/or base symbol.
 */
export function matchOrderBookKeys(filter: OrderBookKeyFilter = {}): (key: unknown) => boolean {
  const normalizedSymbol = filter.symbol !== undefined ? normalizeBase(filter.symbol) : undefined;
  return (key: unknown): boolean => {
    if (!isCryptoSwrKey(key) || key[1] !== 'orderBook') return false;
    if (filter.exchange !== undefined && key[2] !== filter.exchange) return false;
    if (normalizedSymbol !== undefined && key[3] !== normalizedSymbol) return false;
    return true;
  };
}

/**
 * Builds a predicate for SWR's global `mutate(matcher)` that targets cached
 * cross-exchange spread keys, optionally narrowed to a single base symbol.
 */
export function matchSpreadKeys(symbol?: string): (key: unknown) => boolean {
  const normalizedSymbol = symbol !== undefined ? normalizeBase(symbol) : undefined;
  return (key: unknown): boolean => {
    if (!isCryptoSwrKey(key) || key[1] !== 'spread') return false;
    if (normalizedSymbol !== undefined && key[2] !== normalizedSymbol) return false;
    return true;
  };
}

/**
 * Builds a predicate for SWR's global `mutate(matcher)` that targets cached
 * Hyperliquid keys, optionally narrowed to one scope (perps, candles, account,
 * mids, or l2Book).
 */
export function matchHyperliquidKeys(scope?: HyperliquidKeyScope): (key: unknown) => boolean {
  return (key: unknown): boolean => {
    if (!isCryptoSwrKey(key) || key[1] !== 'hyperliquid') return false;
    if (scope !== undefined && key[2] !== scope) return false;
    return true;
  };
}

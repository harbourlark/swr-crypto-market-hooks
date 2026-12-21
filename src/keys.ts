import type { CandleInterval } from '@siebly/hyperliquid-api';
import { dedupeExchanges, normalizeBase } from './validation.js';
import { ALL_EXCHANGES, type ExchangeId } from './types.js';

const root = 'crypto' as const;

function sortedCoins(coins: ReadonlyArray<string>): string[] {
  return [...new Set(coins.map((c) => normalizeBase(c)).filter((c) => c.length > 0))].sort();
}

/**
 * Typed SWR tuple key factories. Every key starts with 'crypto', so SWR's
 * `mutate` with a filter can target groups of keys.
 */
export const cryptoSwrKeys = {
  all: [root] as const,
  exchangeCatalog: () => [root, 'exchanges'] as const,
  orderBooks: () => [root, 'orderBook'] as const,
  orderBook: (exchange: ExchangeId, symbol: string, depth = 10) =>
    [root, 'orderBook', exchange, normalizeBase(symbol), depth] as const,
  spread: (symbol: string, exchanges: ReadonlyArray<ExchangeId> = ALL_EXCHANGES) =>
    [root, 'spread', normalizeBase(symbol), [...dedupeExchanges(exchanges)].sort()] as const,
  hyperliquidPerps: (limit = 20) => [root, 'hyperliquid', 'perps', limit] as const,
  hyperliquidCandles: (coin: string, interval: CandleInterval = '1h', limit = 24) =>
    [root, 'hyperliquid', 'candles', normalizeBase(coin), interval, limit] as const,
  hyperliquidAccount: (address: string) =>
    [root, 'hyperliquid', 'account', address.trim().toLowerCase()] as const,
  hyperliquidMids: (coins: ReadonlyArray<string> = []) =>
    [root, 'hyperliquid', 'mids', sortedCoins(coins)] as const,
  hyperliquidL2Book: (coin: string, depth = 10) =>
    [root, 'hyperliquid', 'l2Book', normalizeBase(coin), depth] as const,
};

export type ExchangeCatalogKey = ReturnType<typeof cryptoSwrKeys.exchangeCatalog>;
export type OrderBookKey = ReturnType<typeof cryptoSwrKeys.orderBook>;
export type SpreadKey = ReturnType<typeof cryptoSwrKeys.spread>;
export type HyperliquidPerpsKey = ReturnType<typeof cryptoSwrKeys.hyperliquidPerps>;
export type HyperliquidCandlesKey = ReturnType<typeof cryptoSwrKeys.hyperliquidCandles>;
export type HyperliquidAccountKey = ReturnType<typeof cryptoSwrKeys.hyperliquidAccount>;
export type HyperliquidMidsKey = ReturnType<typeof cryptoSwrKeys.hyperliquidMids>;
export type HyperliquidL2BookKey = ReturnType<typeof cryptoSwrKeys.hyperliquidL2Book>;

export type CryptoSwrKey =
  | ExchangeCatalogKey
  | OrderBookKey
  | SpreadKey
  | HyperliquidPerpsKey
  | HyperliquidCandlesKey
  | HyperliquidAccountKey
  | HyperliquidMidsKey
  | HyperliquidL2BookKey;

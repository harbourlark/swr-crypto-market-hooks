import type { CandleInterval } from '@siebly/hyperliquid-api';
import { createElement, type ReactNode } from 'react';
import useSWR, { preload, SWRConfig, type SWRConfiguration, type SWRResponse } from 'swr';
import useSWRSubscription, { type SWRSubscriptionResponse } from 'swr/subscription';
import {
  fetchCrossExchangeSpreadByKey,
  fetchHyperliquidAccountByKey,
  fetchHyperliquidCandlesByKey,
  fetchHyperliquidPerpsByKey,
  fetchOrderBookByKey,
  getExchangeCatalog,
  isHyperliquidAddress,
} from './fetchers.js';
import { cryptoSwrKeys } from './keys.js';
import {
  subscribeHyperliquidL2Book,
  subscribeHyperliquidMids,
  type HyperliquidMidsSnapshot,
  type StreamOptions,
} from './streams.js';
import {
  ALL_EXCHANGES,
  type Candle,
  type CrossExchangeSpreadSnapshot,
  type ExchangeId,
  type ExchangeInfo,
  type HyperliquidAccount,
  type HyperliquidPerp,
  type NormalizedOrderBook,
} from './types.js';

/** Sensible defaults for polling market data: short dedupe window, retry a few times, refresh on reconnect. */
export const cryptoSwrDefaults: SWRConfiguration = {
  dedupingInterval: 2_000,
  errorRetryCount: 3,
  errorRetryInterval: 2_000,
  revalidateOnFocus: false,
  revalidateOnReconnect: true,
  keepPreviousData: true,
};

export interface CryptoSwrProviderProps {
  children?: ReactNode;
  /** Overrides merged on top of cryptoSwrDefaults. */
  value?: SWRConfiguration;
}

/** SWRConfig wrapper that applies market-data defaults to every hook below it. */
export function CryptoSwrProvider({ children, value }: CryptoSwrProviderProps) {
  return createElement(SWRConfig, { value: { ...cryptoSwrDefaults, ...value } }, children);
}

export function useExchangeCatalog(
  config?: SWRConfiguration<ReadonlyArray<ExchangeInfo>>,
): SWRResponse<ReadonlyArray<ExchangeInfo>, Error> {
  return useSWR(cryptoSwrKeys.exchangeCatalog(), getExchangeCatalog, config);
}

export function useOrderBook(
  exchange: ExchangeId,
  symbol: string,
  depth = 10,
  config?: SWRConfiguration<NormalizedOrderBook>,
): SWRResponse<NormalizedOrderBook, Error> {
  return useSWR(cryptoSwrKeys.orderBook(exchange, symbol, depth), fetchOrderBookByKey, {
    refreshInterval: 5_000,
    ...config,
  });
}

export function useCrossExchangeSpread(
  symbol: string,
  exchanges: ReadonlyArray<ExchangeId> = ALL_EXCHANGES,
  config?: SWRConfiguration<CrossExchangeSpreadSnapshot>,
): SWRResponse<CrossExchangeSpreadSnapshot, Error> {
  return useSWR(cryptoSwrKeys.spread(symbol, exchanges), fetchCrossExchangeSpreadByKey, {
    refreshInterval: 10_000,
    ...config,
  });
}

export function useHyperliquidPerps(
  limit = 20,
  config?: SWRConfiguration<HyperliquidPerp[]>,
): SWRResponse<HyperliquidPerp[], Error> {
  return useSWR(cryptoSwrKeys.hyperliquidPerps(limit), fetchHyperliquidPerpsByKey, {
    refreshInterval: 15_000,
    ...config,
  });
}

export function useHyperliquidCandles(
  coin: string,
  interval: CandleInterval = '1h',
  limit = 24,
  config?: SWRConfiguration<Candle[]>,
): SWRResponse<Candle[], Error> {
  return useSWR(cryptoSwrKeys.hyperliquidCandles(coin, interval, limit), fetchHyperliquidCandlesByKey, {
    refreshInterval: 30_000,
    ...config,
  });
}

/** Read-only clearinghouse lookup. Pass undefined, or an invalid address, to skip the request. */
export function useHyperliquidAccount(
  address: string | undefined,
  config?: SWRConfiguration<HyperliquidAccount>,
): SWRResponse<HyperliquidAccount, Error> {
  const key =
    address !== undefined && isHyperliquidAddress(address)
      ? cryptoSwrKeys.hyperliquidAccount(address)
      : null;
  return useSWR(key, fetchHyperliquidAccountByKey, { refreshInterval: 10_000, ...config });
}

const midsSubscription = subscribeHyperliquidMids();
const l2BookSubscription = subscribeHyperliquidL2Book();

/** Live Hyperliquid mid prices via allMids. The socket closes when the last subscriber unmounts. */
export function useHyperliquidMidsStream(
  coins: ReadonlyArray<string> = [],
  options?: StreamOptions,
): SWRSubscriptionResponse<HyperliquidMidsSnapshot, Error> {
  return useSWRSubscription(
    cryptoSwrKeys.hyperliquidMids(coins),
    options ? subscribeHyperliquidMids(options) : midsSubscription,
  );
}

/** Live Hyperliquid L2 order book via l2Book. The socket closes when the last subscriber unmounts. */
export function useHyperliquidL2BookStream(
  coin: string,
  depth = 10,
  options?: StreamOptions,
): SWRSubscriptionResponse<NormalizedOrderBook, Error> {
  return useSWRSubscription(
    cryptoSwrKeys.hyperliquidL2Book(coin, depth),
    options ? subscribeHyperliquidL2Book(options) : l2BookSubscription,
  );
}

/** Prefetches a venue order book into SWR's preload cache (e.g. on hover or route transition). */
export function preloadOrderBook(
  exchange: ExchangeId,
  symbol: string,
  depth = 10,
): Promise<NormalizedOrderBook> {
  return preload(cryptoSwrKeys.orderBook(exchange, symbol, depth), fetchOrderBookByKey);
}

/** Prefetches a cross-exchange spread snapshot into SWR's preload cache. */
export function preloadCrossExchangeSpread(
  symbol: string,
  exchanges: ReadonlyArray<ExchangeId> = ALL_EXCHANGES,
): Promise<CrossExchangeSpreadSnapshot> {
  return preload(cryptoSwrKeys.spread(symbol, exchanges), fetchCrossExchangeSpreadByKey);
}

/** Prefetches Hyperliquid perpetual markets into SWR's preload cache. */
export function preloadHyperliquidPerps(limit = 20): Promise<HyperliquidPerp[]> {
  return preload(cryptoSwrKeys.hyperliquidPerps(limit), fetchHyperliquidPerpsByKey);
}

/** Prefetches Hyperliquid OHLCV candles into SWR's preload cache. */
export function preloadHyperliquidCandles(
  coin: string,
  interval: CandleInterval = '1h',
  limit = 24,
): Promise<Candle[]> {
  return preload(cryptoSwrKeys.hyperliquidCandles(coin, interval, limit), fetchHyperliquidCandlesByKey);
}

/** Prefetches a Hyperliquid clearinghouse account if the address is valid; returns null otherwise. */
export function preloadHyperliquidAccount(
  address: string | undefined,
): Promise<HyperliquidAccount> | null {
  if (address === undefined || !isHyperliquidAddress(address)) return null;
  return preload(cryptoSwrKeys.hyperliquidAccount(address), fetchHyperliquidAccountByKey);
}

export { cryptoSwrKeys } from './keys.js';
export {
  isCryptoSwrKey,
  matchHyperliquidKeys,
  matchOrderBookKeys,
  matchSpreadKeys,
  type HyperliquidKeyScope,
  type OrderBookKeyFilter,
} from './cache.js';

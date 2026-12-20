import {
  EXCHANGE_INFOS,
  fetchCrossExchangeSpread,
  fetchHyperliquidAccount,
  fetchHyperliquidCandles,
  fetchHyperliquidPerps,
  fetchOrderBook,
} from './exchanges.js';
import type {
  ExchangeCatalogKey,
  HyperliquidAccountKey,
  HyperliquidCandlesKey,
  HyperliquidPerpsKey,
  OrderBookKey,
  SpreadKey,
} from './keys.js';
import type { ExchangeInfo } from './types.js';

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export function isHyperliquidAddress(value: string): boolean {
  return ADDRESS_PATTERN.test(value);
}

/** Static catalogue of the 10 supported exchanges and the Siebly SDK behind each one. */
export async function getExchangeCatalog(_key?: ExchangeCatalogKey): Promise<ReadonlyArray<ExchangeInfo>> {
  return EXCHANGE_INFOS;
}

export function fetchOrderBookByKey([, , exchange, symbol, depth]: OrderBookKey) {
  return fetchOrderBook(exchange, symbol, depth);
}

export function fetchCrossExchangeSpreadByKey([, , symbol, exchanges]: SpreadKey) {
  return fetchCrossExchangeSpread(symbol, exchanges);
}

export function fetchHyperliquidPerpsByKey([, , , limit]: HyperliquidPerpsKey) {
  return fetchHyperliquidPerps({ limit, sort: 'openInterest' });
}

export function fetchHyperliquidCandlesByKey([, , , coin, interval, limit]: HyperliquidCandlesKey) {
  return fetchHyperliquidCandles(coin, interval, limit);
}

export async function fetchHyperliquidAccountByKey([, , , address]: HyperliquidAccountKey) {
  if (!isHyperliquidAddress(address)) {
    throw new Error(`Invalid Hyperliquid address: ${address}`);
  }
  return fetchHyperliquidAccount(address);
}

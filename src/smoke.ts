import { unstable_serialize } from 'swr';
import type { SWRSubscriptionOptions } from 'swr/subscription';
import {
  cryptoSwrKeys,
  fetchCrossExchangeSpread,
  fetchCrossExchangeSpreadByKey,
  fetchHyperliquidAccountByKey,
  fetchHyperliquidCandlesByKey,
  fetchHyperliquidPerps,
  fetchHyperliquidPerpsByKey,
  fetchOrderBook,
  getExchangeCatalog,
  subscribeHyperliquidL2Book,
  subscribeHyperliquidMids,
  ALL_EXCHANGES,
  type HyperliquidMidsSnapshot,
  type NormalizedOrderBook,
} from './index.js';
import * as reactEntry from './react.js';

const HLP_VAULT = '0xdfc24b077bc1425ad1dea75bcb6f8158e10df303';
let failures = 0;

async function check(name: string, run: () => Promise<string>): Promise<void> {
  try {
    console.log(`PASS ${name}: ${await run()}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isCleanup(value: void | (() => void)): value is () => void {
  return typeof value === 'function';
}

/** Subscribes through an SWRSubscription adapter until `enough` data arrives or the timeout fires, then unsubscribes. */
function collect<T>(
  timeoutMs: number,
  start: (next: SWRSubscriptionOptions<T, Error>['next']) => void | (() => void),
  enough: (count: number) => boolean,
): Promise<{ updates: T[]; errors: Error[] }> {
  return new Promise((resolve, reject) => {
    const updates: T[] = [];
    const errors: Error[] = [];
    let cleanup: void | (() => void);
    const timer = setTimeout(() => {
      if (isCleanup(cleanup)) cleanup();
      reject(new Error(`timed out after ${timeoutMs} ms with ${updates.length} updates`));
    }, timeoutMs);
    cleanup = start((err, data) => {
      if (err) errors.push(err);
      if (data !== undefined && typeof data !== 'function') updates.push(data);
      if (enough(updates.length)) {
        clearTimeout(timer);
        if (isCleanup(cleanup)) cleanup();
        resolve({ updates, errors });
      }
    });
  });
}

await check('getExchangeCatalog', async () => {
  const list = await getExchangeCatalog(cryptoSwrKeys.exchangeCatalog());
  assert(list.length === 10, `expected 10 exchanges, got ${list.length}`);
  assert(ALL_EXCHANGES.length === 10, 'ALL_EXCHANGES is not 10');
  return `${list.length}/10 exchanges registered: ${list.map((e) => e.id).join(', ')}`;
});

await check('cross-exchange spread BTC (all 10 exchanges)', async () => {
  const snap = await fetchCrossExchangeSpreadByKey(cryptoSwrKeys.spread('BTC'));
  assert(snap.errors.length === 0, snap.errors.map((e) => `${e.exchange}: ${e.message}`).join('; '));
  assert(snap.tickers.length === 10, `expected 10 tickers, got ${snap.tickers.length}`);
  for (const t of snap.tickers) {
    assert(t.bestBid > 0 && t.bestAsk >= t.bestBid, `bad book on ${t.exchange}`);
  }
  const sorted = [...snap.tickers].sort((a, b) => a.midPrice - b.midPrice);
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  assert(low !== undefined && high !== undefined, 'no tickers');
  return `${snap.tickers.length}/10 exchanges ok, ${snap.errors.length} errors, low ${low.exchange} ${low.midPrice} -> high ${high.exchange} ${high.midPrice}, cross spread ${snap.crossExchangeSpreadBps} bps, best bid ${snap.bestBidExchange} ${snap.bestBidPrice}, best ask ${snap.bestAskExchange} ${snap.bestAskPrice}`;
});

await check('fetchOrderBook per exchange (ETH)', async () => {
  const lines: string[] = [];
  for (const exchange of ALL_EXCHANGES) {
    const book = await fetchOrderBook(exchange, 'ETH', 5);
    assert(book.bids[0] !== undefined && book.asks[0] !== undefined, `empty book on ${exchange}`);
    lines.push(`${exchange} ${book.bids[0].price}/${book.asks[0].price}`);
  }
  return `${lines.length}/10 books: ${lines.join(', ')}`;
});

await check('Hyperliquid perps funding APR and open interest', async () => {
  const perps = await fetchHyperliquidPerpsByKey(cryptoSwrKeys.hyperliquidPerps(10));
  const all = await fetchHyperliquidPerps();
  const picks = ['BTC', 'ETH', 'SOL', 'HYPE'].map((c) => all.find((p) => p.coin === c));
  assert(picks.every((p) => p !== undefined), 'BTC/ETH/SOL/HYPE missing');
  assert(perps.length === 10, `expected 10 perps, got ${perps.length}`);
  return `${all.length} perps listed; ` + picks.map((p) => (p ? `${p.coin} mark ${p.markPrice}, funding ${p.fundingAprPercent}% APR, OI $${p.openInterestUsd.toLocaleString('en-GB')}` : '')).join('; ');
});

await check('Hyperliquid hourly candles BTC', async () => {
  const candles = await fetchHyperliquidCandlesByKey(cryptoSwrKeys.hyperliquidCandles('BTC', '1h', 12));
  assert(candles.length === 12, `expected 12 candles, got ${candles.length}`);
  const last = candles[candles.length - 1];
  return `${candles.length} x 1h candles, last close ${last?.close}, last high ${last?.high}, low ${last?.low}`;
});

await check('Hyperliquid HLP vault account + invalid address guard', async () => {
  const account = await fetchHyperliquidAccountByKey(cryptoSwrKeys.hyperliquidAccount(HLP_VAULT));
  let rejected = false;
  try {
    await fetchHyperliquidAccountByKey(cryptoSwrKeys.hyperliquidAccount('0xnot-an-address'));
  } catch {
    rejected = true;
  }
  assert(rejected, 'invalid address was not rejected');
  return `HLP vault equity $${account.accountValue.toFixed(2)}, ${account.positions.length} positions, invalid address rejected`;
});

await check('SWR key factory serialization and fetcher invocation', async () => {
  const a = unstable_serialize(cryptoSwrKeys.spread('btc', ['okx', 'binance']));
  const b = unstable_serialize(cryptoSwrKeys.spread('BTC', ['binance', 'okx']));
  assert(a === b, `keys not stable: ${a} vs ${b}`);
  const m1 = unstable_serialize(cryptoSwrKeys.hyperliquidMids(['ETH', 'btc']));
  const m2 = unstable_serialize(cryptoSwrKeys.hyperliquidMids(['BTC', 'ETH', 'BTC']));
  assert(m1 === m2, 'mids keys not stable');
  const keys = [
    cryptoSwrKeys.exchangeCatalog(),
    cryptoSwrKeys.orderBook('kraken', 'BTC'),
    cryptoSwrKeys.hyperliquidPerps(),
    cryptoSwrKeys.hyperliquidCandles('SOL'),
    cryptoSwrKeys.hyperliquidAccount(HLP_VAULT),
    cryptoSwrKeys.hyperliquidL2Book('BTC', 10),
  ].map((k) => unstable_serialize(k));
  assert(new Set(keys).size === keys.length, 'duplicate serialized keys');
  const direct = await fetchCrossExchangeSpread('BTC', ['binance']);
  const viaKey = await fetchCrossExchangeSpreadByKey(cryptoSwrKeys.spread('BTC', ['binance']));
  assert(direct.tickers.length === 1 && viaKey.tickers.length === 1, 'key fetcher mismatch');
  return `spread key ${a}; mids key ${m1}; ${keys.length} distinct keys; key fetcher returned ${viaKey.tickers[0]?.exchange} mid ${viaKey.tickers[0]?.midPrice}`;
});

await check('subscribeHyperliquidMids (live allMids)', async () => {
  const key = cryptoSwrKeys.hyperliquidMids(['BTC', 'ETH', 'SOL', 'HYPE']);
  const subscribe = subscribeHyperliquidMids();
  const { updates, errors } = await collect<HyperliquidMidsSnapshot>(
    45_000,
    (next) => subscribe(key, { next }),
    (count) => count >= 2,
  );
  assert(errors.length === 0, errors.map((e) => e.message).join('; '));
  const last = updates[updates.length - 1];
  assert(last !== undefined, 'no mids');
  const coins = Object.keys(last.mids);
  assert(coins.every((c) => ['BTC', 'ETH', 'SOL', 'HYPE'].includes(c)), `unexpected coins ${coins.join(',')}`);
  return `${updates.length} ticks, ${coins.map((c) => `${c} ${last.mids[c]}`).join(', ')}, unsubscribed`;
});

await check('subscribeHyperliquidL2Book (live l2Book BTC)', async () => {
  const key = cryptoSwrKeys.hyperliquidL2Book('BTC', 10);
  const subscribe = subscribeHyperliquidL2Book();
  const { updates, errors } = await collect<NormalizedOrderBook>(
    25_000,
    (next) => subscribe(key, { next }),
    (count) => count >= 2,
  );
  assert(errors.length === 0, errors.map((e) => e.message).join('; '));
  const last = updates[updates.length - 1];
  assert(last !== undefined && last.bids[0] !== undefined && last.asks[0] !== undefined, 'empty book');
  assert(last.bids.length <= 10 && last.asks.length <= 10, 'depth not applied');
  return `${updates.length} snapshots, bid ${last.bids[0].price} / ask ${last.asks[0].price}, ${last.spreadBps} bps, ${last.bids.length} bid levels, unsubscribed`;
});

await check('react entry point exports', async () => {
  const expected = [
    'CryptoSwrProvider',
    'cryptoSwrDefaults',
    'useExchangeCatalog',
    'useOrderBook',
    'useCrossExchangeSpread',
    'useHyperliquidPerps',
    'useHyperliquidCandles',
    'useHyperliquidAccount',
    'useHyperliquidMidsStream',
    'useHyperliquidL2BookStream',
  ] as const;
  const missing = expected.filter((name) => typeof reactEntry[name] !== 'function' && typeof reactEntry[name] !== 'object');
  assert(missing.length === 0, `missing exports: ${missing.join(', ')}`);
  return `${expected.length}/${expected.length} exports present`;
});

console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;

import type { SWRSubscriptionOptions } from 'swr/subscription';
import {
  ALL_EXCHANGES,
  clearClientCache,
  cryptoSwrKeys,
  fetchCrossExchangeSpread,
  fetchCrossExchangeSpreadByKey,
  fetchHyperliquidAccountByKey,
  fetchHyperliquidCandlesByKey,
  fetchHyperliquidPerpsByKey,
  fetchOrderBook,
  fetchOrderBookByKey,
  getExchangeCatalog,
  publicClientCacheSize,
  subscribeHyperliquidL2Book,
  subscribeHyperliquidMids,
  type ExchangeId,
  type HyperliquidMidsSnapshot,
  type NormalizedOrderBook,
} from './index.js';
import * as reactEntry from './react.js';

const HLP_VAULT_ADDRESS = '0xdfc24b077bc1425ad1dea75bcb6f8158e10df303';

let failures = 0;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function check(name: string, fn: () => Promise<string> | string): Promise<void> {
  const started = performance.now();
  try {
    const detail = await fn();
    const ms = Math.round(performance.now() - started);
    console.log(`PASS  ${name} (${ms}ms) - ${detail}`);
  } catch (err) {
    failures += 1;
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`FAIL  ${name} - ${msg}`);
  }
}

async function expectReject(fn: () => Promise<unknown>, label: string): Promise<void> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof RangeError || err instanceof Error) return;
  }
  throw new Error(`Expected rejection for ${label}`);
}

function collect<T>(
  timeoutMs: number,
  start: (next: SWRSubscriptionOptions<T, Error>['next']) => void | (() => void),
  done: (count: number) => boolean,
): Promise<{ updates: T[]; errors: Error[] }> {
  return new Promise((resolve) => {
    const updates: T[] = [];
    const errors: Error[] = [];
    let finished = false;
    let cleanup: void | (() => void);

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (typeof cleanup === 'function') cleanup();
      resolve({ updates, errors });
    };

    const timer = setTimeout(finish, timeoutMs);

    const next: SWRSubscriptionOptions<T, Error>['next'] = (err, data) => {
      if (err) {
        errors.push(err);
        finish();
        return;
      }
      if (data !== undefined && typeof data !== 'function') {
        updates.push(data);
        if (done(updates.length)) {
          finish();
        }
      }
    };

    cleanup = start(next);
  });
}

await check('cold client cache starts at 0', () => {
  clearClientCache();
  const size = publicClientCacheSize();
  assert(size === 0, `expected 0 cached clients, got ${size}`);
  return '0 clients allocated before first fetch';
});

await check('getExchangeCatalog (10 active Siebly SDKs)', async () => {
  const catalog = await getExchangeCatalog(cryptoSwrKeys.exchangeCatalog());
  assert(catalog.length === 10, `expected 10 exchanges, got ${catalog.length}`);
  return catalog.map((e) => e.id).join(', ');
});

await check('cryptoSwrKeys.spread deduplicates and sorts exchanges', () => {
  const key = cryptoSwrKeys.spread('btc-usdt', ['okx', 'hyperliquid', 'okx', 'binance']);
  assert(key[2] === 'BTC', `expected BTC, got ${key[2]}`);
  assert(key[3].join(',') === 'binance,hyperliquid,okx', `unexpected exchanges ${key[3].join(',')}`);
  return `[${key[3].join(', ')}]`;
});

await check('fetchOrderBookByKey (Hyperliquid BTC)', async () => {
  const key = cryptoSwrKeys.orderBook('hyperliquid', 'BTC', 10);
  const book = await fetchOrderBookByKey(key);
  assert(book.bids.length > 0 && book.asks.length > 0, 'empty order book');
  assert(publicClientCacheSize() === 1, `expected 1 cached client, got ${publicClientCacheSize()}`);
  return `bid ${book.bids[0]!.price} / ask ${book.asks[0]!.price}, ${book.spreadBps} bps, cache=1`;
});

await check('fetchCrossExchangeSpreadByKey (10/10 live mainnet exchanges)', async () => {
  const key = cryptoSwrKeys.spread('BTC', ALL_EXCHANGES);
  const snap = await fetchCrossExchangeSpreadByKey(key);
  assert(snap.tickers.length === 10, `expected 10/10 venues, got ${snap.tickers.length} (errors: ${JSON.stringify(snap.errors)})`);
  assert(publicClientCacheSize() === 10, `expected 10 cached clients, got ${publicClientCacheSize()}`);
  return `${snap.tickers.length}/10 live, bestBid ${snap.bestBidExchange} ${snap.bestBidPrice}, bestAsk ${snap.bestAskExchange} ${snap.bestAskPrice}, crossSpread ${snap.crossExchangeSpreadBps} bps, cache=10`;
});

await check('fetchCrossExchangeSpread options (dedupe + timeoutMs + warm cache)', async () => {
  const snap = await fetchCrossExchangeSpread('ETH', {
    exchanges: ['hyperliquid', 'binance', 'hyperliquid'],
    timeoutMs: 10_000,
  });
  assert(snap.tickers.length === 2, `expected 2 deduplicated venues, got ${snap.tickers.length}`);
  assert(publicClientCacheSize() === 10, `cache should stay at 10, got ${publicClientCacheSize()}`);
  return `2/2 deduplicated venues (ETH), warm cache=10`;
});

await check('fetchHyperliquidPerpsByKey (top 10 by OI)', async () => {
  const perps = await fetchHyperliquidPerpsByKey(cryptoSwrKeys.hyperliquidPerps(10));
  assert(perps.length === 10, `expected 10 perps, got ${perps.length}`);
  const top = perps[0]!;
  return `top ${top.coin} mark ${top.markPrice}, OI $${top.openInterestUsd}, funding ${top.fundingAprPercent}% APR`;
});

await check('fetchHyperliquidCandlesByKey (BTC 1h x 12)', async () => {
  const candles = await fetchHyperliquidCandlesByKey(cryptoSwrKeys.hyperliquidCandles('BTC', '1h', 12));
  assert(candles.length === 12, `expected 12 candles, got ${candles.length}`);
  const latest = candles[candles.length - 1]!;
  return `12 candles, latest close ${latest.close}, vol ${latest.volume}`;
});

await check('fetchHyperliquidAccountByKey (HLP vault)', async () => {
  const account = await fetchHyperliquidAccountByKey(cryptoSwrKeys.hyperliquidAccount(HLP_VAULT_ADDRESS));
  assert(Number.isFinite(account.accountValue) && account.accountValue > 0, 'invalid account value');
  return `accountValue $${account.accountValue.toFixed(2)}, ${account.positions.length} positions`;
});

await check('input validation rejects invalid inputs', async () => {
  await expectReject(() => fetchOrderBook('not-an-exchange' as ExchangeId, 'BTC'), 'invalid exchange');
  await expectReject(() => fetchOrderBook('hyperliquid', '$$$'), 'invalid symbol');
  await expectReject(() => fetchHyperliquidCandlesByKey(['crypto', 'hyperliquid', 'candles', 'BTC', '99m' as never, 10]), 'invalid interval');
  await expectReject(() => fetchHyperliquidAccountByKey(cryptoSwrKeys.hyperliquidAccount('0x123')), 'invalid address');
  await expectReject(() => fetchCrossExchangeSpread('BTC', { timeoutMs: 0 }), 'invalid timeoutMs');
  return '5/5 invalid input guards rejected cleanly';
});

await check('subscribeHyperliquidMids (live allMids filtered)', async () => {
  const key = cryptoSwrKeys.hyperliquidMids(['BTC', 'ETH', 'SOL', 'HYPE']);
  const subscribe = subscribeHyperliquidMids();
  const { updates, errors } = await collect<HyperliquidMidsSnapshot>(
    25_000,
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

await check('react entry point exports', () => {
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

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_EXCHANGES,
  assertValidAddress,
  assertValidExchange,
  assertValidInterval,
  assertValidSymbol,
  clearClientCache,
  computeBookImbalance,
  cryptoSwrKeys,
  dedupeExchanges,
  getExchangeCatalog,
  getHyperliquidClient,
  getPublicClient,
  isCryptoSwrKey,
  matchHyperliquidKeys,
  matchOrderBookKeys,
  matchSpreadKeys,
  publicClientCacheSize,
  rankCrossExchangeVenues,
  summarizeCandles,
  summarizeHyperliquidFunding,
  type Candle,
  type CrossExchangeSpreadSnapshot,
  type HyperliquidPerp,
  type NormalizedOrderBook,
} from './index.js';
import { preloadHyperliquidAccount } from './react.js';

test('getExchangeCatalog returns all 10 active Siebly SDK exchanges', async () => {
  const catalog = await getExchangeCatalog();
  assert.equal(catalog.length, 10);
  assert.deepEqual(
    catalog.map((e) => e.id),
    [...ALL_EXCHANGES],
  );
  assert.ok(catalog.some((e) => e.sdk === '@siebly/hyperliquid-api'));
  assert.ok(catalog.some((e) => e.sdk === '@siebly/htx-api'));
  assert.ok(catalog.some((e) => e.sdk === '@siebly/kraken-api'));
  assert.ok(catalog.some((e) => e.sdk === 'bybit-api'));
});

test('cryptoSwrKeys normalizes symbols, deduplicates exchanges, and sorts deterministically', () => {
  assert.deepEqual(cryptoSwrKeys.orderBook('hyperliquid', 'btc-usdt', 20), [
    'crypto',
    'orderBook',
    'hyperliquid',
    'BTC',
    20,
  ]);
  assert.deepEqual(cryptoSwrKeys.spread('eth/usd', ['okx', 'hyperliquid', 'okx', 'binance']), [
    'crypto',
    'spread',
    'ETH',
    ['binance', 'hyperliquid', 'okx'],
  ]);
  assert.deepEqual(cryptoSwrKeys.hyperliquidMids(['sol', 'BTC', 'sol', '']), [
    'crypto',
    'hyperliquid',
    'mids',
    ['BTC', 'SOL'],
  ]);
  assert.deepEqual(
    cryptoSwrKeys.hyperliquidAccount('  0xABCDEF0123456789ABCDEF0123456789ABCDEF01  '),
    ['crypto', 'hyperliquid', 'account', '0xabcdef0123456789abcdef0123456789abcdef01'],
  );
});

test('validation helpers accept valid inputs and reject invalid ones', () => {
  assert.equal(assertValidSymbol('btc-perp'), 'BTC');
  assert.equal(assertValidExchange('hyperliquid'), 'hyperliquid');
  assert.equal(assertValidInterval('1h'), '1h');
  assert.equal(
    assertValidAddress('  0x000000000000000000000000000000000000dEaD  '),
    '0x000000000000000000000000000000000000dEaD',
  );
  assert.deepEqual(dedupeExchanges(['binance', 'binance', 'htx']), ['binance', 'htx']);

  assert.throws(() => assertValidSymbol('   '), /symbol/i);
  assert.throws(() => assertValidExchange('unknown'), /exchange/i);
  assert.throws(() => assertValidInterval('7m'), /interval/i);
  assert.throws(() => assertValidAddress('not-an-address'), /address/i);
  assert.equal(preloadHyperliquidAccount('invalid'), null);
  assert.equal(preloadHyperliquidAccount(undefined), null);
});

test('lazy public Siebly client cache reuses instances and clears cleanly', () => {
  clearClientCache();
  assert.equal(publicClientCacheSize(), 0);
  const hl1 = getHyperliquidClient();
  const hl2 = getPublicClient('hyperliquid');
  assert.strictEqual(hl1, hl2);
  assert.equal(publicClientCacheSize(), 1);
  const bin1 = getPublicClient('binance');
  const bin2 = getPublicClient('binance');
  assert.strictEqual(bin1, bin2);
  assert.equal(publicClientCacheSize(), 2);
  clearClientCache();
  assert.equal(publicClientCacheSize(), 0);
});

test('cache key matchers filter SWR keys accurately for global mutate()', () => {
  const obHlBtc = cryptoSwrKeys.orderBook('hyperliquid', 'BTC', 10);
  const obBinEth = cryptoSwrKeys.orderBook('binance', 'ETH', 5);
  const spreadBtc = cryptoSwrKeys.spread('BTC', ['hyperliquid', 'binance']);
  const spreadSol = cryptoSwrKeys.spread('SOL', ['hyperliquid']);
  const hlPerps = cryptoSwrKeys.hyperliquidPerps(20);
  const hlCandles = cryptoSwrKeys.hyperliquidCandles('BTC', '1h', 24);
  const unrelated = ['other', 'orderBook', 'hyperliquid', 'BTC'];

  assert.equal(isCryptoSwrKey(obHlBtc), true);
  assert.equal(isCryptoSwrKey(unrelated), false);
  assert.equal(isCryptoSwrKey('crypto'), false);

  assert.equal(matchOrderBookKeys()(obHlBtc), true);
  assert.equal(matchOrderBookKeys({ exchange: 'hyperliquid' })(obHlBtc), true);
  assert.equal(matchOrderBookKeys({ exchange: 'hyperliquid' })(obBinEth), false);
  assert.equal(matchOrderBookKeys({ symbol: 'btc-usdt' })(obHlBtc), true);
  assert.equal(matchOrderBookKeys({ symbol: 'ETH' })(obHlBtc), false);
  assert.equal(matchOrderBookKeys()(spreadBtc), false);

  assert.equal(matchSpreadKeys()(spreadBtc), true);
  assert.equal(matchSpreadKeys('btc')(spreadBtc), true);
  assert.equal(matchSpreadKeys('btc')(spreadSol), false);

  assert.equal(matchHyperliquidKeys()(hlPerps), true);
  assert.equal(matchHyperliquidKeys('perps')(hlPerps), true);
  assert.equal(matchHyperliquidKeys('candles')(hlPerps), false);
  assert.equal(matchHyperliquidKeys('candles')(hlCandles), true);
});

test('computeBookImbalance calculates USD depth, imbalance ratio, and bias', () => {
  const book: NormalizedOrderBook = {
    exchange: 'hyperliquid',
    market: 'BTC',
    symbol: 'BTC',
    bids: [
      { price: 100_000, size: 3 },
      { price: 99_990, size: 2 },
    ],
    asks: [
      { price: 100_010, size: 1 },
      { price: 100_020, size: 1 },
    ],
    spreadBps: 1,
    topBidDepthUsd: 499_980,
    topAskDepthUsd: 200_030,
    latencyMs: 12,
    timestampMs: 1_700_000_000_000,
  };

  const summary = computeBookImbalance(book, 2);
  assert.equal(summary.exchange, 'hyperliquid');
  assert.equal(summary.levelsUsed, 2);
  assert.equal(summary.bidDepthUsd, 499_980);
  assert.equal(summary.askDepthUsd, 200_030);
  assert.equal(summary.bias, 'bid');
  assert.ok(summary.imbalance > 0.4);
  assert.throws(() => computeBookImbalance(book, 0), RangeError);
});

test('rankCrossExchangeVenues sorts tightest spread and computes median mid price', () => {
  const snapshot: CrossExchangeSpreadSnapshot = {
    symbol: 'BTC',
    tickers: [
      {
        exchange: 'binance',
        market: 'BTCUSDT',
        symbol: 'BTC',
        bestBid: 100_000,
        bestAsk: 100_020,
        midPrice: 100_010,
        spreadBps: 2,
        latencyMs: 40,
      },
      {
        exchange: 'hyperliquid',
        market: 'BTC',
        symbol: 'BTC',
        bestBid: 100_005,
        bestAsk: 100_010,
        midPrice: 100_007.5,
        spreadBps: 0.5,
        latencyMs: 25,
      },
      {
        exchange: 'okx',
        market: 'BTC-USDT',
        symbol: 'BTC',
        bestBid: 99_995,
        bestAsk: 100_025,
        midPrice: 100_010,
        spreadBps: 3,
        latencyMs: 55,
      },
    ],
    errors: [{ exchange: 'htx', message: 'timeout' }],
    bestBidExchange: 'hyperliquid',
    bestBidPrice: 100_005,
    bestAskExchange: 'hyperliquid',
    bestAskPrice: 100_010,
    crossExchangeSpreadBps: 0.5,
    fetchedAt: '2026-12-21T20:00:00.000Z',
  };

  const ranked = rankCrossExchangeVenues(snapshot);
  assert.equal(ranked.venueCount, 3);
  assert.deepEqual(ranked.failedExchanges, ['htx']);
  assert.deepEqual(
    ranked.tightestSpread.map((t) => t.exchange),
    ['hyperliquid', 'binance', 'okx'],
  );
  assert.equal(ranked.bestBid?.exchange, 'hyperliquid');
  assert.equal(ranked.bestAsk?.exchange, 'hyperliquid');
  assert.equal(ranked.medianMidPrice, 100_010);
});

test('summarizeHyperliquidFunding extracts extremes and aggregates OI/volume', () => {
  const perps: HyperliquidPerp[] = [
    {
      coin: 'BTC',
      markPrice: 100_000,
      oraclePrice: 100_000,
      fundingRateHourly: 0.00002,
      fundingAprPercent: 17.52,
      openInterestUsd: 500_000_000,
      dayVolumeUsd: 2_000_000_000,
    },
    {
      coin: 'HYPE',
      markPrice: 25,
      oraclePrice: 25,
      fundingRateHourly: 0.00005,
      fundingAprPercent: 43.8,
      openInterestUsd: 150_000_000,
      dayVolumeUsd: 400_000_000,
    },
    {
      coin: 'SOL',
      markPrice: 200,
      oraclePrice: 200,
      fundingRateHourly: -0.00001,
      fundingAprPercent: -8.76,
      openInterestUsd: 200_000_000,
      dayVolumeUsd: 600_000_000,
    },
  ];

  const summary = summarizeHyperliquidFunding(perps, 2);
  assert.equal(summary.totalMarkets, 3);
  assert.equal(summary.totalOpenInterestUsd, 850_000_000);
  assert.equal(summary.totalDayVolumeUsd, 3_000_000_000);
  assert.equal(summary.highestPositiveFunding[0]?.coin, 'HYPE');
  assert.equal(summary.mostNegativeFunding[0]?.coin, 'SOL');
  assert.throws(() => summarizeHyperliquidFunding(perps, 0), RangeError);
});

test('summarizeCandles computes OHLC, percent change, VWAP, and handles empty input', () => {
  assert.equal(summarizeCandles([]), null);

  const candles: Candle[] = [
    { openTime: 1, closeTime: 2, open: 100, high: 110, low: 95, close: 105, volume: 10, trades: 20 },
    { openTime: 2, closeTime: 3, open: 105, high: 120, low: 100, close: 110, volume: 30, trades: 40 },
  ];
  const summary = summarizeCandles(candles);
  assert.ok(summary !== null);
  assert.equal(summary.count, 2);
  assert.equal(summary.open, 100);
  assert.equal(summary.high, 120);
  assert.equal(summary.low, 95);
  assert.equal(summary.close, 110);
  assert.equal(summary.changePercent, 10);
  assert.equal(summary.totalVolume, 40);
  assert.equal(summary.totalTrades, 60);
  assert.ok(summary.vwap > 105 && summary.vwap < 112);
});

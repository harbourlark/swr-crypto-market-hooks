# swr-crypto-market-hooks

[![npm](https://img.shields.io/npm/v/swr-crypto-market-hooks.svg)](https://www.npmjs.com/package/swr-crypto-market-hooks)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SWR](https://img.shields.io/badge/Vercel%20SWR-v2-000000?logo=vercel&logoColor=white)](https://swr.vercel.app/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

Typed [Vercel SWR v2](https://swr.vercel.app/) key factories, fetchers, React hooks, `preload` helpers, cache key matchers, market-data analytics, and live Hyperliquid `useSWRSubscription` WebSocket adapters for [Hyperliquid](https://docs.siebly.com/hyperliquid/) perpetuals and 10 crypto exchanges. Zero API keys required for public market data.

Built on the 10 active TypeScript exchange SDKs maintained by [Siebly](https://siebly.io) ([siebly.com](https://siebly.com) | [docs.siebly.com](https://docs.siebly.com/)), with lazy per-exchange REST client caching, strict input validation, exchange deduplication, and per-venue timeout isolation.

## Architecture

```
React UI / Server Fetcher
  |
  +--> cryptoSwrKeys.*                (typed SWR v2 tuple key factories)
  +--> matchOrderBookKeys / matchSpreadKeys / matchHyperliquidKeys (global mutate matchers)
  +--> preloadOrderBook / preloadCrossExchangeSpread / preloadHyperliquidPerps (SWR v2 preload)
  +--> useOrderBook / useCrossExchangeSpread / useHyperliquidPerps / ...
  +--> useHyperliquidMidsStream / useHyperliquidL2BookStream (swr/subscription)
  +--> swr-crypto-market-hooks/analytics (book imbalance, venue ranking, funding extremes, VWAP)
  |
  v
src/clients.ts (lazy per-exchange public Siebly REST client cache)
src/streams.ts (@siebly/hyperliquid-api WebsocketClient with auto-cleanup)
  |
  v
10 Active Siebly TypeScript SDKs (no hardcoded URLs, no raw fetch)
  Hyperliquid | Binance | Bybit | OKX | Bitget | KuCoin | Gate.io | Coinbase | Kraken | HTX
```

## Supported Exchanges and Siebly SDKs

Every exchange uses its official Siebly TypeScript SDK directly for transport, endpoint routing, and typed responses:

| Exchange | ID | Market Format | Siebly SDK (npm) | GitHub Repository |
| --- | --- | --- | --- | --- |
| Hyperliquid | `hyperliquid` | `BTC-PERP` | [`@siebly/hyperliquid-api`](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [`sieblyio/hyperliquid-api`](https://github.com/sieblyio/hyperliquid-api) |
| Binance | `binance` | `BTCUSDT` | [`binance`](https://www.npmjs.com/package/binance) | [`sieblyio/binance`](https://github.com/sieblyio/binance) |
| Bybit | `bybit` | `BTCUSDT` | [`bybit-api`](https://www.npmjs.com/package/bybit-api) | [`sieblyio/bybit-api`](https://github.com/sieblyio/bybit-api) |
| OKX | `okx` | `BTC-USDT` | [`okx-api`](https://www.npmjs.com/package/okx-api) | [`sieblyio/okx-api`](https://github.com/sieblyio/okx-api) |
| Bitget | `bitget` | `BTCUSDT` | [`bitget-api`](https://www.npmjs.com/package/bitget-api) | [`sieblyio/bitget-api`](https://github.com/sieblyio/bitget-api) |
| KuCoin | `kucoin` | `BTC-USDT` | [`kucoin-api`](https://www.npmjs.com/package/kucoin-api) | [`sieblyio/kucoin-api`](https://github.com/sieblyio/kucoin-api) |
| Gate.io | `gateio` | `BTC_USDT` | [`gateio-api`](https://www.npmjs.com/package/gateio-api) | [`sieblyio/gateio-api`](https://github.com/sieblyio/gateio-api) |
| Coinbase | `coinbase` | `BTC-USD` | [`coinbase-api`](https://www.npmjs.com/package/coinbase-api) | [`sieblyio/coinbase-api`](https://github.com/sieblyio/coinbase-api) |
| Kraken | `kraken` | `XBTUSD` | [`@siebly/kraken-api`](https://www.npmjs.com/package/@siebly/kraken-api) | [`sieblyio/kraken-api`](https://github.com/sieblyio/kraken-api) |
| HTX | `htx` | `btcusdt` | [`@siebly/htx-api`](https://www.npmjs.com/package/@siebly/htx-api) | [`sieblyio/htx-api`](https://github.com/sieblyio/htx-api) |

Full SDK guides and reference docs: [docs.siebly.com](https://docs.siebly.com/) and [docs.siebly.com/hyperliquid/](https://docs.siebly.com/hyperliquid/).

## Quick Start

```bash
npm install swr-crypto-market-hooks swr
```

Or run the repository locally:

```bash
git clone https://github.com/harbourlark/swr-crypto-market-hooks.git
cd swr-crypto-market-hooks
npm install
npm run typecheck
npm run build
npm test
npm run smoke
```

`npm test` runs the zero-network `node:test` unit suite. `npm run smoke` verifies all 10 exchanges against mainnet, confirms lazy client cache reuse, checks input validation, and opens and cleanly tears down live Hyperliquid `allMids` and `l2Book` WebSocket subscriptions.

## React Hooks, Preload, and Targeted Cache Revalidation (`swr-crypto-market-hooks/react`)

Wrap your tree with `CryptoSwrProvider` to apply sensible market-data SWR defaults (`dedupingInterval: 2000`, `keepPreviousData: true`, `revalidateOnFocus: false`, `revalidateOnReconnect: true`), then consume REST hooks, live Hyperliquid WebSocket hooks, `preload` helpers, and `mutate` key matchers:

```tsx
import { useSWRConfig } from 'swr';
import {
  CryptoSwrProvider,
  matchOrderBookKeys,
  preloadOrderBook,
  useCrossExchangeSpread,
  useHyperliquidL2BookStream,
  useHyperliquidMidsStream,
  useHyperliquidPerps,
} from 'swr-crypto-market-hooks/react';
import { computeBookImbalance, rankCrossExchangeVenues } from 'swr-crypto-market-hooks/analytics';

function MarketBoard() {
  const { mutate } = useSWRConfig();
  const { data: spread } = useCrossExchangeSpread('BTC');
  const { data: perps } = useHyperliquidPerps(10);
  const { data: mids } = useHyperliquidMidsStream(['BTC', 'ETH', 'SOL', 'HYPE']);
  const { data: liveBook } = useHyperliquidL2BookStream('BTC', 10);

  const ranked = spread ? rankCrossExchangeVenues(spread) : null;
  const imbalance = liveBook ? computeBookImbalance(liveBook, 5) : null;

  return (
    <section>
      <h2>BTC Cross-Exchange Spread ({spread?.tickers.length ?? 0}/10 venues)</h2>
      <p>
        Tightest venue: {ranked?.tightestSpread[0]?.exchange ?? '-'} | Median mid:{' '}
        {ranked?.medianMidPrice ?? '-'}
      </p>
      <p>Live Hyperliquid BTC mid: {mids?.mids.BTC ?? 'connecting...'}</p>
      <p>
        Live Hyperliquid L2 spread: {liveBook?.spreadBps ?? '-'} bps ({imbalance?.bias ?? '-'})
      </p>
      <p>Top Hyperliquid perp by OI: {perps?.[0]?.coin}</p>
      <button
        onMouseEnter={() => void preloadOrderBook('hyperliquid', 'ETH', 10)}
        onClick={() => void mutate(matchOrderBookKeys({ exchange: 'hyperliquid' }))}
      >
        Refresh Hyperliquid Books
      </button>
    </section>
  );
}

export function App() {
  return (
    <CryptoSwrProvider>
      <MarketBoard />
    </CryptoSwrProvider>
  );
}
```

## Pure Market-Data Analytics (`swr-crypto-market-hooks/analytics`)

Import analytics directly from `swr-crypto-market-hooks/analytics` (or from the root entry point) with zero React runtime dependency:

```ts
import { fetchCrossExchangeSpread, fetchHyperliquidPerps } from 'swr-crypto-market-hooks';
import {
  rankCrossExchangeVenues,
  summarizeHyperliquidFunding,
} from 'swr-crypto-market-hooks/analytics';

const [spread, perps] = await Promise.all([
  fetchCrossExchangeSpread('BTC', { timeoutMs: 8_000 }),
  fetchHyperliquidPerps({ limit: 50 }),
]);

const ranked = rankCrossExchangeVenues(spread);
const funding = summarizeHyperliquidFunding(perps, 5);

console.log({
  tightestVenue: ranked.tightestSpread[0]?.exchange,
  medianMidPrice: ranked.medianMidPrice,
  highestPositiveFunding: funding.highestPositiveFunding[0]?.coin,
  totalOpenInterestUsd: funding.totalOpenInterestUsd,
});
```

## API Surface

### Keys (`cryptoSwrKeys`) and Cache Matchers (`src/cache.ts`)
- `cryptoSwrKeys.exchangeCatalog()`
- `cryptoSwrKeys.orderBook(exchange, symbol, depth?)`
- `cryptoSwrKeys.spread(symbol, exchanges?)` (deduplicates and sorts exchange IDs for stable cache keys)
- `cryptoSwrKeys.hyperliquidPerps(limit?)`
- `cryptoSwrKeys.hyperliquidCandles(coin, interval?, limit?)`
- `cryptoSwrKeys.hyperliquidAccount(address)`
- `cryptoSwrKeys.hyperliquidMids(coins?)`
- `cryptoSwrKeys.hyperliquidL2Book(coin, depth?)`
- `isCryptoSwrKey(key)`, `matchOrderBookKeys(filter?)`, `matchSpreadKeys(symbol?)`, `matchHyperliquidKeys(scope?)`

### Fetchers and Utilities
- `fetchOrderBook(exchange, symbol, depth?)`
- `fetchCrossExchangeSpread(symbol, exchangesOrOptions?)` (accepts an `ExchangeId[]` or `{ exchanges?, timeoutMs? }`)
- `fetchHyperliquidPerps({ limit?, sort? }?)`
- `fetchHyperliquidCandles(coin, interval?, limit?)`
- `fetchHyperliquidAccount(address)`
- `getPublicClient(exchange)`, `getHyperliquidClient()`, `publicClientCacheSize()`, `clearClientCache()`
- `subscribeHyperliquidMids(options?)`, `subscribeHyperliquidL2Book(options?)`

### Analytics (`/analytics`)
- `computeBookImbalance(book, levels?)`
- `rankCrossExchangeVenues(snapshot)`
- `summarizeHyperliquidFunding(perps, topN?)`
- `summarizeCandles(candles)`

### React Hooks and Preload Helpers (`/react`)
- `CryptoSwrProvider`, `cryptoSwrDefaults`
- `useExchangeCatalog`, `useOrderBook`, `useCrossExchangeSpread`, `useHyperliquidPerps`, `useHyperliquidCandles`, `useHyperliquidAccount`
- `useHyperliquidMidsStream`, `useHyperliquidL2BookStream`
- `preloadOrderBook`, `preloadCrossExchangeSpread`, `preloadHyperliquidPerps`, `preloadHyperliquidCandles`, `preloadHyperliquidAccount`

## Security and API Key Hygiene

This package only calls read-only public market data endpoints and needs no API keys. If you extend it with authenticated Siebly SDK endpoints in a backend service:

- Apply strict IP whitelists on every exchange API key.
- Grant only the minimum permissions required for your workload (never enable withdrawal permissions on trading or data keys).
- On Hyperliquid, use a dedicated API wallet rather than your main wallet private key, and keep signing keys strictly server-side.

See [SECURITY.md](./SECURITY.md) for details.

## Related Starters

- [`harbourlark/tanstack-crypto-query`](https://github.com/harbourlark/tanstack-crypto-query) (TanStack Query v5 hooks and key factories for 10 exchanges)
- [`harbourlark/zustand-crypto-market-store`](https://github.com/harbourlark/zustand-crypto-market-store) (Zustand v5 store + live Hyperliquid WebSocket slice)
- [`harbourlark/recharts-crypto-live`](https://github.com/harbourlark/recharts-crypto-live) (React 19 + Recharts live Hyperliquid and 10-exchange dashboard)
- [`harbourlark/nextjs-crypto-dashboard`](https://github.com/harbourlark/nextjs-crypto-dashboard) (Next.js App Router dashboard across all 10 Siebly SDKs)
- [`harbourlark/hyperliquid-api-mcp`](https://github.com/harbourlark/hyperliquid-api-mcp) (Hyperliquid MCP server built on `@siebly/hyperliquid-api`)

## License

MIT

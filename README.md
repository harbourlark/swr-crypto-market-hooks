# swr-crypto-market-hooks

Typed [Vercel SWR](https://swr.vercel.app/) v2 toolkit for crypto market data in TypeScript: SWR tuple key factories, typed fetchers, React hooks, and `swr/subscription` adapters that stream live Hyperliquid WebSocket data straight into React state. It covers Hyperliquid perpetuals and 10 exchanges, and public data needs no API keys.

Built on the [Siebly](https://siebly.io) exchange SDKs. Docs: https://docs.siebly.com/ and https://docs.siebly.com/hyperliquid/ (more at [siebly.com](https://siebly.com)).

## Install

```bash
npm install swr-crypto-market-hooks swr react
```

`swr` is a peer dependency. `react` is only needed for the `/react` entry point. Node 20 or newer.

## Exchanges

| Venue | SDK |
| --- | --- |
| Hyperliquid | [@siebly/hyperliquid-api](https://github.com/sieblyio/hyperliquid-api) |
| Binance | [binance](https://github.com/sieblyio/binance) |
| Bybit | [bybit-api](https://github.com/sieblyio/bybit-api) |
| OKX | [okx-api](https://github.com/sieblyio/okx-api) |
| Bitget | [bitget-api](https://github.com/sieblyio/bitget-api) |
| KuCoin | [kucoin-api](https://github.com/sieblyio/kucoin-api) |
| Gate.io | [gateio-api](https://github.com/sieblyio/gateio-api) |
| Coinbase | [coinbase-api](https://github.com/sieblyio/coinbase-api) |
| Kraken | [@siebly/kraken-api](https://github.com/sieblyio/kraken-api) |
| HTX | [@siebly/htx-api](https://github.com/sieblyio/htx-api) |

Every exchange response is normalised into the same order book shape (`bids`, `asks`, `spreadBps`, top-of-book depth in USD), so you can compare venues without learning ten response formats. Pass a base asset such as `BTC`; each SDK call maps it to the venue's own market name (`BTCUSDT`, `BTC-USDT`, `BTC_USDT`, `XBTUSD`, `btcusdt`).

## Entry points

- `swr-crypto-market-hooks`: key factories, fetchers, and SWRSubscription adapters. No React needed, so it works in Node scripts, route handlers, and server components.
- `swr-crypto-market-hooks/react`: `CryptoSwrProvider`, `useSWR` hooks, and `useSWRSubscription` stream hooks.

## Keys and fetchers

```ts
import {
  cryptoSwrKeys,
  fetchCrossExchangeSpreadByKey,
  fetchHyperliquidPerpsByKey,
} from 'swr-crypto-market-hooks';

const spreadKey = cryptoSwrKeys.spread('BTC');
const spread = await fetchCrossExchangeSpreadByKey(spreadKey);
console.log(spread.bestBidExchange, spread.bestAskExchange, spread.crossExchangeSpreadBps);

const perps = await fetchHyperliquidPerpsByKey(cryptoSwrKeys.hyperliquidPerps(10));
```

Key factories normalise symbols and sort lists, so `spread('btc', ['okx', 'binance'])` and `spread('BTC', ['binance', 'okx'])` serialise to the same SWR key and share one cache entry.

| Key | Fetcher | Data |
| --- | --- | --- |
| `cryptoSwrKeys.exchangeCatalog()` | `getExchangeCatalog` | The 10 exchanges and their SDKs |
| `cryptoSwrKeys.orderBook(exchange, symbol, depth?)` | `fetchOrderBookByKey` | Normalised order book for one venue |
| `cryptoSwrKeys.spread(symbol, exchanges?)` | `fetchCrossExchangeSpreadByKey` | Top of book per venue, best bid and ask venue, cross-venue spread |
| `cryptoSwrKeys.hyperliquidPerps(limit?)` | `fetchHyperliquidPerpsByKey` | Hyperliquid perps with mark price, funding APR, and open interest |
| `cryptoSwrKeys.hyperliquidCandles(coin, interval?, limit?)` | `fetchHyperliquidCandlesByKey` | Hyperliquid candles |
| `cryptoSwrKeys.hyperliquidAccount(address)` | `fetchHyperliquidAccountByKey` | Read-only clearinghouse summary; rejects invalid addresses |
| `cryptoSwrKeys.hyperliquidMids(coins?)` | `subscribeHyperliquidMids()` | Live allMids stream |
| `cryptoSwrKeys.hyperliquidL2Book(coin, depth?)` | `subscribeHyperliquidL2Book()` | Live l2Book stream |

The positional fetchers `fetchOrderBook`, `fetchCrossExchangeSpread`, `fetchHyperliquidPerps`, `fetchHyperliquidCandles`, and `fetchHyperliquidAccount` are exported too, if you want to call them without a key.

## React hooks

```tsx
import {
  CryptoSwrProvider,
  useCrossExchangeSpread,
  useHyperliquidL2BookStream,
  useHyperliquidMidsStream,
} from 'swr-crypto-market-hooks/react';

function BtcPanel() {
  const spread = useCrossExchangeSpread('BTC');
  const mids = useHyperliquidMidsStream(['BTC', 'ETH']);
  const book = useHyperliquidL2BookStream('BTC', 10);

  if (!spread.data) return <p>Loading</p>;
  return (
    <p>
      Cross-venue spread {spread.data.crossExchangeSpreadBps} bps, HL mid {mids.data?.mids.BTC}, HL bid{' '}
      {book.data?.bids[0]?.price}
    </p>
  );
}

export default function App() {
  return (
    <CryptoSwrProvider>
      <BtcPanel />
    </CryptoSwrProvider>
  );
}
```

Hooks:

- `useExchangeCatalog()`
- `useOrderBook(exchange, symbol, depth?)`, refreshes every 5 s
- `useCrossExchangeSpread(symbol, exchanges?)`, refreshes every 10 s
- `useHyperliquidPerps(limit?)`, refreshes every 15 s
- `useHyperliquidCandles(coin, interval?, limit?)`, refreshes every 30 s
- `useHyperliquidAccount(address?)`, skips the request when the address is missing or invalid
- `useHyperliquidMidsStream(coins?)`
- `useHyperliquidL2BookStream(coin, depth?)`

Each hook accepts an optional SWR config as its last argument, so you can change `refreshInterval` or add `onError` per call. `CryptoSwrProvider` is an `SWRConfig` wrapper with market-data defaults: a 2 s dedupe window, three retries, no revalidation on window focus, and `keepPreviousData`.

## Live streams outside React

`subscribeHyperliquidMids()` and `subscribeHyperliquidL2Book()` return functions that match the `SWRSubscription` signature from `swr/subscription`. Call them yourself if you want the ticks in a script:

```ts
import { cryptoSwrKeys, subscribeHyperliquidMids } from 'swr-crypto-market-hooks';

const unsubscribe = subscribeHyperliquidMids()(cryptoSwrKeys.hyperliquidMids(['BTC']), {
  next: (err, data) => {
    if (err) console.error(err);
    else if (data && typeof data !== 'function') console.log(data.mids.BTC);
  },
});

setTimeout(() => {
  if (typeof unsubscribe === 'function') unsubscribe();
}, 30_000);
```

Both adapters open a WebSocket through `@siebly/hyperliquid-api` and close it, and remove its listeners, when unsubscribed. The React stream hooks do this automatically when the last component using a key unmounts. Hyperliquid pushes allMids roughly every 10 to 15 seconds, while l2Book updates arrive more often.

## API key security

Everything here uses public endpoints. If you extend it with private endpoints:

- Keep exchange API keys strictly server-side, behind an API route or BFF. Never ship them in a browser bundle; your React hooks should call your own backend.
- Enforce strict IP whitelists on every key.
- Grant only the minimum permissions needed (read-only where possible, never withdrawals unless essential).
- On Hyperliquid, use dedicated API/agent wallets rather than your main wallet key.

## Scripts

- `npm run typecheck`: strict TypeScript with `noUncheckedIndexedAccess`
- `npm run build`: compile to `dist/`
- `npm run smoke`: live mainnet checks with no API keys, covering all 10 exchanges, Hyperliquid perps, candles, account lookup, key serialisation, and both WebSocket subscriptions

## Licence

MIT

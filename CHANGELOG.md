# Changelog

## 0.2.0 (2026-12-21)

- Added pure market-data analytics module (`src/analytics.ts`, subpath export `swr-crypto-market-hooks/analytics`): `computeBookImbalance`, `rankCrossExchangeVenues`, `summarizeHyperliquidFunding`, and `summarizeCandles`.
- Added SWR v2 cache key matchers (`src/cache.ts`: `isCryptoSwrKey`, `matchOrderBookKeys`, `matchSpreadKeys`, `matchHyperliquidKeys`) for targeted global `mutate(matcher)` revalidation.
- Added typed SWR v2 `preload` helpers in `swr-crypto-market-hooks/react` (`preloadOrderBook`, `preloadCrossExchangeSpread`, `preloadHyperliquidPerps`, `preloadHyperliquidCandles`, `preloadHyperliquidAccount`).
- Added a zero-network `node:test` unit test suite (`npm test`), wired into `prepublishOnly` and GitHub Actions CI across Node 20 and 22 (excluded from published npm tarballs).

## 0.1.1 (2026-12-21)

- Added lazy per-exchange public Siebly SDK REST client cache (`src/clients.ts`: `getPublicClient`, `getHyperliquidClient`, `publicClientCacheSize`, `clearClientCache`) so repeated SWR revalidations reuse HTTP clients with zero cold-import allocations.
- Added strict input validation and exchange deduplication (`src/validation.ts`: `assertValidSymbol`, `assertValidExchange`, `assertValidInterval`, `assertValidAddress`, `dedupeExchanges`, `withTimeout`) across order book, spread, candle, and account fetchers and SWR spread keys.
- Added `CrossExchangeSpreadOptions` with optional per-venue `timeoutMs` isolation while preserving backwards compatibility with exchange array arguments.
- Updated `package.json` with `prepublishOnly`, clean `files` excluding `dist/smoke.*`, and broader SEO keywords.
- Expanded `README.md` with all 10 active Siebly SDKs, architecture overview, and API key security guidance; added `SECURITY.md`, `CONTRIBUTING.md`, and `CHANGELOG.md`.

## 0.1.0 (2026-12-20)

- Initial release: typed Vercel SWR v2 key factories, fetchers, React hooks, and live Hyperliquid `useSWRSubscription` WebSocket adapters across all 10 active Siebly SDKs.

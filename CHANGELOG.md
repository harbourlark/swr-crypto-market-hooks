# Changelog

## 0.1.1 (2026-12-21)

- Added lazy per-exchange public Siebly SDK REST client cache (`src/clients.ts`: `getPublicClient`, `getHyperliquidClient`, `publicClientCacheSize`, `clearClientCache`) so repeated SWR revalidations reuse HTTP clients with zero cold-import allocations.
- Added strict input validation and exchange deduplication (`src/validation.ts`: `assertValidSymbol`, `assertValidExchange`, `assertValidInterval`, `assertValidAddress`, `dedupeExchanges`, `withTimeout`) across order book, spread, candle, and account fetchers and SWR spread keys.
- Added `CrossExchangeSpreadOptions` with optional per-venue `timeoutMs` isolation while preserving backwards compatibility with exchange array arguments.
- Updated `package.json` with `prepublishOnly`, clean `files` excluding `dist/smoke.*`, and broader SEO keywords.
- Expanded `README.md` with all 10 active Siebly SDKs, architecture overview, and API key security guidance; added `SECURITY.md`, `CONTRIBUTING.md`, and `CHANGELOG.md`.

## 0.1.0 (2026-12-20)

- Initial release: typed Vercel SWR v2 key factories, fetchers, React hooks, and live Hyperliquid `useSWRSubscription` WebSocket adapters across all 10 active Siebly SDKs.

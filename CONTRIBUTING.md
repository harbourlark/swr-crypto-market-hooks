# Contributing

Contributions that keep this starter clean, typed, and aligned with Vercel SWR v2 and the 10 active Siebly SDKs are welcome.

## Guidelines

1. Keep transport and endpoint URLs inside the Siebly SDKs rather than adding hardcoded exchange URLs or raw `fetch` calls.
2. Reuse the exported TypeScript types from each Siebly SDK.
3. Run the verification checks before opening a pull request:

```bash
npm run typecheck
npm run build
npm run smoke
```

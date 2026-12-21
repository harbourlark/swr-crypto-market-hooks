# Security Policy

## Scope

`swr-crypto-market-hooks` only uses read-only public market data endpoints and public WebSocket feeds across the 10 supported crypto exchanges. No API keys, private keys, or wallet signatures are required or stored by this package.

## API Key and Wallet Guidance for Downstream Apps

If you extend this starter with authenticated endpoints or order execution using the underlying Siebly SDKs:

- Always configure strict IP whitelists on every exchange API key.
- Grant each API key only the minimum permissions required for your workload (never enable withdrawal permissions on trading or data keys).
- On Hyperliquid, use a dedicated API wallet (agent wallet) rather than your main wallet private key, and keep signing keys strictly on a backend service rather than in client-side React bundles.
- Never commit `.env` files, API secrets, or private keys to version control.

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories on `harbourlark/swr-crypto-market-hooks` rather than opening a public issue.

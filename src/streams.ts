import {
  WebsocketClient as HyperliquidWsClient,
  type DefaultLogger,
  type WebsocketMessageEvent,
} from '@siebly/hyperliquid-api';
import type { SWRSubscription, SWRSubscriptionOptions } from 'swr/subscription';
import { finalizeBook, normalizeBase } from './exchanges.js';
import type { HyperliquidL2BookKey, HyperliquidMidsKey } from './keys.js';
import type { BookLevel, NormalizedOrderBook } from './types.js';

export interface HyperliquidMidsSnapshot {
  readonly mids: Readonly<Record<string, number>>;
  readonly updatedAt: number;
}

export const quietLogger: DefaultLogger = {
  trace: () => {},
  info: () => {},
  error: () => {},
};

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

interface StreamSession {
  readonly ws: HyperliquidWsClient;
  readonly isClosed: () => boolean;
  /** Closes the socket and removes listeners. Safe to call more than once. */
  readonly close: () => void;
}

function openStream(logger: DefaultLogger | undefined, onError: (err: Error) => void): StreamSession {
  const ws = new HyperliquidWsClient({ connectionTimeout: 10_000 }, logger ?? quietLogger);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    ws.removeAllListeners();
    ws.closeAll();
  };
  ws.on('exception', (err: unknown) => {
    if (!closed) onError(toError(err));
  });
  return { ws, isClosed: () => closed, close };
}

export interface StreamOptions {
  logger?: DefaultLogger;
}

export type HyperliquidMidsSubscription = SWRSubscription<
  HyperliquidMidsKey,
  HyperliquidMidsSnapshot,
  Error
>;

export type HyperliquidL2BookSubscription = SWRSubscription<
  HyperliquidL2BookKey,
  NormalizedOrderBook,
  Error
>;

/**
 * SWRSubscription adapter for Hyperliquid allMids. The key's coin filter
 * (from cryptoSwrKeys.hyperliquidMids(coins)) limits which mids are kept.
 * Returns a cleanup function that closes the WebSocket.
 */
export function subscribeHyperliquidMids(
  options: StreamOptions = {},
): HyperliquidMidsSubscription {
  return ([, , , coins]: HyperliquidMidsKey, { next }: SWRSubscriptionOptions<HyperliquidMidsSnapshot, Error>) => {
    const wanted = new Set(coins);
    const session = openStream(options.logger, (err) => next(err));

    session.ws.on('message', (event: WebsocketMessageEvent) => {
      if (session.isClosed() || event.channel !== 'allMids') return;
      const mids: Record<string, number> = {};
      for (const [coin, raw] of Object.entries(event.data.mids)) {
        if (wanted.size > 0 && !wanted.has(coin)) continue;
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) mids[coin] = parsed;
      }
      if (Object.keys(mids).length === 0) return;
      next(null, { mids, updatedAt: Date.now() });
    });

    session.ws.subscribe({ type: 'allMids' }).catch((err: unknown) => {
      if (!session.isClosed()) next(toError(err));
    });

    return session.close;
  };
}

/**
 * SWRSubscription adapter for a Hyperliquid l2Book. The coin and depth come
 * from cryptoSwrKeys.hyperliquidL2Book(coin, depth). Returns a cleanup
 * function that closes the WebSocket.
 */
export function subscribeHyperliquidL2Book(
  options: StreamOptions = {},
): HyperliquidL2BookSubscription {
  return ([, , , coin, depth]: HyperliquidL2BookKey, { next }: SWRSubscriptionOptions<NormalizedOrderBook, Error>) => {
    const base = normalizeBase(coin);
    const session = openStream(options.logger, (err) => next(err));

    const toLevels = (rows: ReadonlyArray<{ px: string; sz: string }>): BookLevel[] =>
      rows
        .slice(0, depth)
        .map((l) => ({ price: Number(l.px), size: Number(l.sz) }))
        .filter((l) => Number.isFinite(l.price) && Number.isFinite(l.size));

    session.ws.on('message', (event: WebsocketMessageEvent) => {
      if (session.isClosed() || event.channel !== 'l2Book' || event.data.coin !== base) return;
      const started = performance.now();
      const [rawBids, rawAsks] = event.data.levels;
      next(null, finalizeBook('hyperliquid', base, base, toLevels(rawBids), toLevels(rawAsks), started));
    });

    session.ws.subscribe({ type: 'l2Book', coin: base }).catch((err: unknown) => {
      if (!session.isClosed()) next(toError(err));
    });

    return session.close;
  };
}

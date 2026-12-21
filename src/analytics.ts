import type {
  BookLevel,
  Candle,
  CrossExchangeSpreadSnapshot,
  ExchangeId,
  ExchangeTicker,
  HyperliquidPerp,
  NormalizedOrderBook,
} from './types.js';

export type OrderBookBias = 'bid' | 'ask' | 'balanced';

export interface BookImbalanceSummary {
  readonly exchange: ExchangeId;
  readonly symbol: string;
  readonly levelsUsed: number;
  readonly bidDepthUsd: number;
  readonly askDepthUsd: number;
  readonly totalDepthUsd: number;
  /** Normalized imbalance in [-1, 1]: positive indicates bid-heavy depth, negative ask-heavy. */
  readonly imbalance: number;
  readonly bias: OrderBookBias;
}

export interface VenueRankingSummary {
  readonly symbol: string;
  readonly venueCount: number;
  readonly failedExchanges: ReadonlyArray<ExchangeId>;
  readonly tightestSpread: ReadonlyArray<ExchangeTicker>;
  readonly bestBid: ExchangeTicker | null;
  readonly bestAsk: ExchangeTicker | null;
  readonly medianMidPrice: number | null;
}

export interface HyperliquidFundingSummary {
  readonly totalMarkets: number;
  readonly totalOpenInterestUsd: number;
  readonly totalDayVolumeUsd: number;
  readonly averageFundingAprPercent: number;
  readonly highestPositiveFunding: ReadonlyArray<HyperliquidPerp>;
  readonly mostNegativeFunding: ReadonlyArray<HyperliquidPerp>;
}

export interface CandleSummary {
  readonly count: number;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly changePercent: number;
  readonly vwap: number;
  readonly totalVolume: number;
  readonly totalTrades: number;
}

function round(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function sumDepthUsd(levels: ReadonlyArray<BookLevel>, count: number): number {
  let total = 0;
  const limit = Math.min(levels.length, count);
  for (let i = 0; i < limit; i++) {
    const level = levels[i];
    if (level) total += level.price * level.size;
  }
  return total;
}

/**
 * Computes top-of-book USD liquidity imbalance across the first `levels` rows
 * of bids and asks.
 */
export function computeBookImbalance(
  book: NormalizedOrderBook,
  levels = 5,
): BookImbalanceSummary {
  if (!Number.isInteger(levels) || levels < 1) {
    throw new RangeError(`levels must be a positive integer (received ${levels})`);
  }
  const bidDepthUsd = sumDepthUsd(book.bids, levels);
  const askDepthUsd = sumDepthUsd(book.asks, levels);
  const totalDepthUsd = bidDepthUsd + askDepthUsd;
  const imbalance = totalDepthUsd > 0 ? (bidDepthUsd - askDepthUsd) / totalDepthUsd : 0;
  const bias: OrderBookBias =
    imbalance > 0.05 ? 'bid' : imbalance < -0.05 ? 'ask' : 'balanced';

  return {
    exchange: book.exchange,
    symbol: book.symbol,
    levelsUsed: Math.min(levels, Math.max(book.bids.length, book.asks.length)),
    bidDepthUsd: round(bidDepthUsd, 2),
    askDepthUsd: round(askDepthUsd, 2),
    totalDepthUsd: round(totalDepthUsd, 2),
    imbalance: round(imbalance, 4),
    bias,
  };
}

/**
 * Ranks venues in a cross-exchange spread snapshot by tightest spread,
 * identifies best bid/ask venues, and computes the median mid price.
 */
export function rankCrossExchangeVenues(
  snapshot: CrossExchangeSpreadSnapshot,
): VenueRankingSummary {
  const tightestSpread = [...snapshot.tickers].sort((a, b) => a.spreadBps - b.spreadBps);

  let bestBid: ExchangeTicker | null = null;
  let bestAsk: ExchangeTicker | null = null;
  for (const ticker of snapshot.tickers) {
    if (!bestBid || ticker.bestBid > bestBid.bestBid) bestBid = ticker;
    if (!bestAsk || ticker.bestAsk < bestAsk.bestAsk) bestAsk = ticker;
  }

  let medianMidPrice: number | null = null;
  if (snapshot.tickers.length > 0) {
    const mids = snapshot.tickers.map((t) => t.midPrice).sort((a, b) => a - b);
    const midIndex = Math.floor(mids.length / 2);
    if (mids.length % 2 === 1) {
      medianMidPrice = mids[midIndex] ?? null;
    } else {
      const left = mids[midIndex - 1];
      const right = mids[midIndex];
      medianMidPrice = left !== undefined && right !== undefined ? round((left + right) / 2, 6) : null;
    }
  }

  return {
    symbol: snapshot.symbol,
    venueCount: snapshot.tickers.length,
    failedExchanges: snapshot.errors.map((e) => e.exchange),
    tightestSpread,
    bestBid,
    bestAsk,
    medianMidPrice,
  };
}

/**
 * Summarizes Hyperliquid perpetual funding extremes, aggregate open interest,
 * and 24-hour volume across a snapshot of markets.
 */
export function summarizeHyperliquidFunding(
  perps: ReadonlyArray<HyperliquidPerp>,
  topN = 5,
): HyperliquidFundingSummary {
  if (!Number.isInteger(topN) || topN < 1) {
    throw new RangeError(`topN must be a positive integer (received ${topN})`);
  }
  let totalOpenInterestUsd = 0;
  let totalDayVolumeUsd = 0;
  let totalFundingApr = 0;

  for (const perp of perps) {
    totalOpenInterestUsd += perp.openInterestUsd;
    totalDayVolumeUsd += perp.dayVolumeUsd;
    totalFundingApr += perp.fundingAprPercent;
  }

  const highestPositiveFunding = [...perps]
    .filter((p) => p.fundingRateHourly > 0)
    .sort((a, b) => b.fundingRateHourly - a.fundingRateHourly)
    .slice(0, topN);

  const mostNegativeFunding = [...perps]
    .filter((p) => p.fundingRateHourly < 0)
    .sort((a, b) => a.fundingRateHourly - b.fundingRateHourly)
    .slice(0, topN);

  return {
    totalMarkets: perps.length,
    totalOpenInterestUsd: round(totalOpenInterestUsd, 2),
    totalDayVolumeUsd: round(totalDayVolumeUsd, 2),
    averageFundingAprPercent: perps.length > 0 ? round(totalFundingApr / perps.length, 4) : 0,
    highestPositiveFunding,
    mostNegativeFunding,
  };
}

/**
 * Computes period OHLC, percent change, typical-price VWAP, and volume totals
 * for an ordered array of candles. Returns null when the array is empty.
 */
export function summarizeCandles(candles: ReadonlyArray<Candle>): CandleSummary | null {
  const first = candles[0];
  const last = candles[candles.length - 1];
  if (!first || !last) return null;

  let high = -Infinity;
  let low = Infinity;
  let totalVolume = 0;
  let totalTrades = 0;
  let weightedPriceVolume = 0;

  for (const c of candles) {
    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
    totalVolume += c.volume;
    totalTrades += c.trades;
    const typicalPrice = (c.high + c.low + c.close) / 3;
    weightedPriceVolume += typicalPrice * c.volume;
  }

  const changePercent = first.open !== 0 ? ((last.close - first.open) / first.open) * 100 : 0;
  const vwap = totalVolume > 0 ? weightedPriceVolume / totalVolume : last.close;

  return {
    count: candles.length,
    open: first.open,
    high,
    low,
    close: last.close,
    changePercent: round(changePercent, 4),
    vwap: round(vwap, 6),
    totalVolume: round(totalVolume, 6),
    totalTrades,
  };
}

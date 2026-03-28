import { emitStream } from "../events/eventBus.js";

const SYMBOLS = [
  { symbol: "AAPL", name: "Apple Inc.", base: 178, volatility: 0.0012 },
  { symbol: "MSFT", name: "Microsoft", base: 415, volatility: 0.001 },
  { symbol: "GOOGL", name: "Alphabet", base: 142, volatility: 0.0011 },
  { symbol: "AMZN", name: "Amazon", base: 185, volatility: 0.0013 },
  { symbol: "NVDA", name: "NVIDIA", base: 895, volatility: 0.0018 },
];

/** Wall-clock bucket size for OHLC bars (simulated session). */
const BUCKET_MS = 45_000;
/** Cap rolling OHLC history (~35h at 45s/bar) for longer-range chart aggregation. */
const MAX_CANDLES = 3000;

function gaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function createMarketSimulator(intervalMs = 1000) {
  const quotes = {};
  const candleHistory = {};
  const currentBucket = {};

  for (const s of SYMBOLS) {
    quotes[s.symbol] = {
      symbol: s.symbol,
      name: s.name,
      last: s.base,
      open: s.base,
      high: s.base,
      low: s.base,
      changePct: 0,
    };
    candleHistory[s.symbol] = [];
  }

  function pushCandle(symbol, bar) {
    const arr = candleHistory[symbol];
    arr.push(bar);
    while (arr.length > MAX_CANDLES) arr.shift();
  }

  function updateCandle(symbol, price, now) {
    const bucketStart = Math.floor(now / BUCKET_MS) * BUCKET_MS;
    let cur = currentBucket[symbol];
    if (!cur || cur.bucket !== bucketStart) {
      if (cur) {
        pushCandle(symbol, {
          time: Math.floor(cur.bucket / 1000),
          open: cur.open,
          high: cur.high,
          low: cur.low,
          close: cur.close,
        });
      }
      currentBucket[symbol] = {
        bucket: bucketStart,
        open: price,
        high: price,
        low: price,
        close: price,
      };
    } else {
      cur.high = Math.max(cur.high, price);
      cur.low = Math.min(cur.low, price);
      cur.close = price;
    }
  }

  function getCandles(symbol, limit = 120) {
    const hist = [...(candleHistory[symbol] || [])];
    const cur = currentBucket[symbol];
    if (cur) {
      hist.push({
        time: Math.floor(cur.bucket / 1000),
        open: cur.open,
        high: cur.high,
        low: cur.low,
        close: cur.close,
      });
    }
    const slice = hist.slice(-limit);
    return slice;
  }

  let timer = null;

  function tick() {
    const now = Date.now();
    for (const s of SYMBOLS) {
      const q = quotes[s.symbol];
      const shock = gaussian() * s.volatility;
      const next = Math.max(0.01, q.last * (1 + shock));
      q.high = Math.max(q.high, next);
      q.low = Math.min(q.low, next);
      q.changePct = ((next - q.open) / q.open) * 100;
      q.last = Math.round(next * 100) / 100;
      updateCandle(s.symbol, q.last, now);
    }
    emitStream("tick", { quotes: structuredClone(quotes) });
  }

  return {
    symbols: SYMBOLS.map((s) => s.symbol),
    getQuotes: () => structuredClone(quotes),
    getCandles,
    start() {
      if (timer) return;
      tick();
      timer = setInterval(tick, intervalMs);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

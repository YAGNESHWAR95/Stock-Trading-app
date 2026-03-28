import { Router } from "express";
import { bus } from "../events/eventBus.js";
import { mongoReady } from "../models/mongo.js";
import { verifyToken } from "../middleware/auth.js";

/** Simulator bucket size (must match marketSimulator BUCKET_MS / 1000). */
const CHART_BASE_INTERVAL_SEC = 45;

/**
 * Merge consecutive OHLC bars (same symbol stream) for week/month/year views.
 * @param {Array<{time:number,open:number,high:number,low:number,close:number}>} candles
 * @param {number} groupEvery
 */
function aggregateCandles(candles, groupEvery) {
  if (!candles?.length || groupEvery <= 1) return candles ? [...candles] : [];
  const out = [];
  for (let i = 0; i < candles.length; i += groupEvery) {
    const chunk = candles.slice(i, i + groupEvery);
    if (!chunk.length) continue;
    out.push({
      time: chunk[chunk.length - 1].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
    });
  }
  return out;
}

export function createApiRouter({ market, getTradingForUser }) {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "stock-simulator",
      mongo: mongoReady(),
    });
  });

  router.get("/market", (_req, res) => {
    res.json({ quotes: market.getQuotes(), symbols: market.symbols });
  });

  router.get("/chart/:symbol", (req, res) => {
    const sym = String(req.params.symbol || "").toUpperCase();
    if (!market.symbols.includes(sym)) {
      return res.status(404).json({ error: "Unknown symbol" });
    }
    const rangeRaw = String(req.query.range || "week").toLowerCase();
    const range = ["week", "month", "year"].includes(rangeRaw) ? rangeRaw : "week";
    const rawLimit = Math.min(3500, Math.max(50, Number(req.query.limit) || 3000));

    const raw = market.getCandles(sym, rawLimit);
    let groupEvery = 1;
    let maxBars = 520;
    if (range === "month") {
      groupEvery = 8;
      maxBars = 260;
    } else if (range === "year") {
      groupEvery = 48;
      maxBars = 140;
    }
    let candles = aggregateCandles(raw, groupEvery);
    candles = candles.slice(-maxBars);
    const intervalSec = CHART_BASE_INTERVAL_SEC * groupEvery;
    res.json({
      symbol: sym,
      candles,
      intervalSec,
      range,
      baseIntervalSec: CHART_BASE_INTERVAL_SEC,
    });
  });

  const protectedRouter = Router();
  protectedRouter.use(verifyToken);
  protectedRouter.use(async (req, res, next) => {
    try {
      req.trading = await getTradingForUser(req.userId);
      next();
    } catch (e) {
      next(e);
    }
  });

  protectedRouter.get("/portfolio", (req, res) => {
    res.json(req.trading.snapshot());
  });

  protectedRouter.get("/analytics", (req, res) => {
    res.json(req.trading.analytics());
  });

  protectedRouter.get("/transactions", async (req, res) => {
    const limit = Math.min(200, Number(req.query.limit) || 100);
    const items = await req.trading.getTransactions(limit);
    res.json({ items });
  });

  protectedRouter.get("/orderbook/:symbol", (req, res) => {
    const sym = String(req.params.symbol || "").toUpperCase();
    if (!market.symbols.includes(sym)) {
      return res.status(404).json({ error: "Unknown symbol" });
    }
    res.json({ symbol: sym, ...req.trading.getOrderBookDepth(sym, 12) });
  });

  protectedRouter.post("/orders", async (req, res) => {
    const result = await req.trading.placeOrder(req.body || {});
    if (!result.ok) {
      return res.status(400).json(result);
    }
    res.status(201).json(result);
  });

  protectedRouter.get("/stream", (req, res) => {
    const userId = req.userId;
    const trading = req.trading;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const send = (msg) => {
      res.write(`data: ${JSON.stringify(msg)}\n\n`);
    };

    send({
      type: "hello",
      payload: { quotes: market.getQuotes(), portfolio: trading.snapshot() },
    });

    const onStream = (msg) => {
      if (msg.streamUserId != null && msg.streamUserId !== userId) return;
      send({
        type: msg.type,
        payload: msg.payload,
        ts: msg.ts,
      });
    };

    bus.on("stream", onStream);

    const keepAlive = setInterval(() => {
      res.write(": ping\n\n");
    }, 25000);

    req.on("close", () => {
      clearInterval(keepAlive);
      bus.off("stream", onStream);
    });
  });

  router.use(protectedRouter);

  return router;
}

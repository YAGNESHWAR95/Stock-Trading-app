import { randomUUID } from "crypto";
import { emitStream } from "../events/eventBus.js";

const SLIPPAGE = 0.0008;

export async function createTradingService(market, orderBooks, store, userId) {
  const loaded = await store.loadPortfolioState();
  let cash = loaded.cash;
  let realizedPnl = loaded.realizedPnl;
  const positions = { ...loaded.positions };

  const restingRows = await store.listRestingOrders();
  for (const r of restingRows) {
    orderBooks.loadResting({
      id: r.orderId,
      symbol: r.symbol,
      side: r.side,
      price: r.price,
      remaining: r.remaining,
      createdAt: r.createdAt,
    });
  }

  async function persistPortfolio() {
    await store.savePortfolioState({ cash, realizedPnl, positions });
  }

  async function applyMakerUpdates(updates) {
    for (const u of updates) {
      await store.updateRestingRemaining(u.id, u.remaining);
    }
  }

  async function logEntry(entry) {
    const row = { id: randomUUID(), ts: Date.now(), ...entry };
    await store.insertTransaction(row);
    emitStream("transaction", row, userId);
    return row;
  }

  function getQuote(symbol) {
    const q = market.getQuotes()[symbol];
    return q ? q.last : null;
  }

  function positionFor(symbol) {
    if (!positions[symbol]) positions[symbol] = { qty: 0, avgCost: 0 };
    return positions[symbol];
  }

  function applyBuy(symbol, qty, price) {
    const cost = qty * price;
    if (cost > cash + 1e-6) return { ok: false, error: "Insufficient cash" };
    const pos = positionFor(symbol);
    const newQty = pos.qty + qty;
    pos.avgCost =
      newQty > 0 ? (pos.avgCost * pos.qty + price * qty) / newQty : 0;
    pos.qty = newQty;
    cash -= cost;
    return { ok: true };
  }

  function applySell(symbol, qty, price) {
    const pos = positionFor(symbol);
    if (qty > pos.qty + 1e-6) return { ok: false, error: "Insufficient shares" };
    const proceeds = qty * price;
    pos.qty -= qty;
    if (pos.qty <= 1e-9) {
      pos.qty = 0;
      pos.avgCost = 0;
    }
    cash += proceeds;
    return { ok: true };
  }

  function marketSweepPrice(side, symbol) {
    const last = getQuote(symbol);
    if (last == null) return null;
    const slip = side === "buy" ? 1 + SLIPPAGE : 1 - SLIPPAGE;
    return Math.round(last * slip * 100) / 100;
  }

  async function placeOrder(raw) {
    const symbol = raw.symbol;
    const side = raw.side;
    const type = raw.type;
    const qty = Number(raw.qty);
    if (!symbol || !["buy", "sell"].includes(side) || !["market", "limit"].includes(type)) {
      return { ok: false, error: "Invalid order" };
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: "Quantity must be positive" };
    }

    const orderId = randomUUID();
    let limitPrice = type === "limit" ? Number(raw.limitPrice) : null;
    if (type === "limit" && (!Number.isFinite(limitPrice) || limitPrice <= 0)) {
      return { ok: false, error: "Invalid limit price" };
    }

    if (type === "market") limitPrice = null;

    await logEntry({
      kind: "ORDER_SUBMIT",
      symbol,
      side,
      orderType: type,
      qty,
      limitPrice: type === "limit" ? limitPrice : null,
      orderId,
    });

    emitStream(
      "order",
      {
        orderId,
        symbol,
        side,
        type,
        qty,
        limitPrice: type === "limit" ? limitPrice : null,
      },
      userId
    );

    let remaining = qty;
    const fills = [];

    const { trades, remainderQty, makerUpdates } = orderBooks.match(symbol, {
      side,
      price: limitPrice,
      qty: remaining,
    });

    await applyMakerUpdates(makerUpdates);

    for (const t of trades) {
      const px = t.price;
      const q = t.qty;
      if (side === "sell") {
        const pos = positionFor(symbol);
        realizedPnl += (px - pos.avgCost) * q;
      }
      const res =
        side === "buy" ? applyBuy(symbol, q, px) : applySell(symbol, q, px);
      if (!res.ok) {
        await persistPortfolio();
        return { ok: false, error: res.error, partialFills: fills };
      }
      fills.push({ price: px, qty: q });
      await logEntry({
        kind: "FILL",
        symbol,
        side,
        qty: q,
        price: px,
        orderId,
        againstOrderId: t.makerOrderId,
      });
      emitStream(
        "trade",
        {
          symbol,
          side,
          qty: q,
          price: px,
          orderId,
          makerOrderId: t.makerOrderId,
        },
        userId
      );
    }

    remaining = remainderQty;

    if (remaining > 0 && type === "market") {
      const sweepPx = marketSweepPrice(side, symbol);
      if (sweepPx == null) {
        await persistPortfolio();
        return { ok: false, error: "No market price", partialFills: fills };
      }
      if (side === "sell") {
        const pos = positionFor(symbol);
        realizedPnl += (sweepPx - pos.avgCost) * remaining;
      }
      const res =
        side === "buy"
          ? applyBuy(symbol, remaining, sweepPx)
          : applySell(symbol, remaining, sweepPx);
      if (!res.ok) {
        await persistPortfolio();
        return { ok: false, error: res.error, partialFills: fills };
      }
      fills.push({ price: sweepPx, qty: remaining });
      await logEntry({
        kind: "FILL_MARKET",
        symbol,
        side,
        qty: remaining,
        price: sweepPx,
        orderId,
      });
      emitStream(
        "trade",
        {
          symbol,
          side,
          qty: remaining,
          price: sweepPx,
          orderId,
          makerOrderId: null,
        },
        userId
      );
      remaining = 0;
    }

    let resting = null;
    if (remaining > 0 && type === "limit") {
      if (side === "buy") {
        const estCost = remaining * limitPrice;
        if (estCost > cash + 1e-6) {
          await persistPortfolio();
          return { ok: false, error: "Insufficient cash for resting buy", partialFills: fills };
        }
      } else {
        const pos = positionFor(symbol);
        if (remaining > pos.qty + 1e-6) {
          await persistPortfolio();
          return { ok: false, error: "Insufficient shares for resting sell", partialFills: fills };
        }
      }
      resting = orderBooks.rest(symbol, side, limitPrice, remaining);
      await store.insertRestingOrder({
        orderId: resting.id,
        symbol,
        side,
        price: limitPrice,
        remaining,
        createdAt: resting.createdAt,
      });
      await logEntry({
        kind: "ORDER_RESTING",
        symbol,
        side,
        qty: remaining,
        price: limitPrice,
        orderId,
        restingOrderId: resting.id,
      });
      emitStream(
        "order_resting",
        {
          orderId: resting.id,
          symbol,
          side,
          price: limitPrice,
          qty: remaining,
        },
        userId
      );
    }

    await persistPortfolio();
    emitStream("portfolio", snapshot(), userId);

    return {
      ok: true,
      orderId,
      fills,
      resting: resting
        ? { id: resting.id, qty: remaining, price: limitPrice }
        : null,
    };
  }

  function snapshot() {
    const quotes = market.getQuotes();
    const holdings = Object.entries(positions)
      .filter(([, p]) => p.qty > 0)
      .map(([sym, p]) => {
        const last = quotes[sym]?.last ?? p.avgCost;
        const mkt = last * p.qty;
        const cost = p.avgCost * p.qty;
        return {
          symbol: sym,
          qty: p.qty,
          avgCost: Math.round(p.avgCost * 100) / 100,
          last,
          marketValue: Math.round(mkt * 100) / 100,
          unrealized: Math.round((mkt - cost) * 100) / 100,
        };
      });
    const equity =
      cash + holdings.reduce((s, h) => s + h.marketValue, 0);
    return {
      cash: Math.round(cash * 100) / 100,
      equity: Math.round(equity * 100) / 100,
      holdings,
    };
  }

  function analytics() {
    const snap = snapshot();
    const unrealized = snap.holdings.reduce((s, h) => s + h.unrealized, 0);
    const dayPnl = snap.holdings.reduce((s, h) => {
      const q = market.getQuotes()[h.symbol];
      if (!q) return s;
      const dayMove = (q.changePct / 100) * h.marketValue;
      return s + dayMove;
    }, 0);

    return {
      cash: snap.cash,
      equity: snap.equity,
      realizedPnl: Math.round(realizedPnl * 100) / 100,
      unrealizedPnl: Math.round(unrealized * 100) / 100,
      daySimulatedPnl: Math.round(dayPnl * 100) / 100,
      netPositionValue:
        Math.round(snap.holdings.reduce((s, h) => s + h.marketValue, 0) * 100) /
        100,
      openPositions: snap.holdings.length,
    };
  }

  async function getTransactions(limit) {
    return store.listTransactions(limit);
  }

  return {
    placeOrder,
    snapshot,
    analytics,
    getTransactions,
    getOrderBookDepth: (symbol, n) => orderBooks.depth(symbol, n),
  };
}

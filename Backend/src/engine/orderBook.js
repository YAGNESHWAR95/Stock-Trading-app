import { randomUUID } from "crypto";

/**
 * Price-time priority limit order book per symbol.
 * Resting orders: { id, side, price, remaining, createdAt }
 */
export function createOrderBooks() {
  const books = new Map();

  function ensure(symbol) {
    if (!books.has(symbol)) {
      books.set(symbol, { bids: [], asks: [] });
    }
    return books.get(symbol);
  }

  function sortBids(bids) {
    bids.sort((a, b) => b.price - a.price || a.createdAt - b.createdAt);
  }
  function sortAsks(asks) {
    asks.sort((a, b) => a.price - b.price || a.createdAt - b.createdAt);
  }

  function loadResting({ id, symbol, side, price, remaining, createdAt }) {
    const book = ensure(symbol);
    const order = {
      id,
      side,
      price,
      remaining,
      createdAt: createdAt ?? Date.now(),
    };
    if (side === "buy") {
      book.bids.push(order);
      sortBids(book.bids);
    } else {
      book.asks.push(order);
      sortAsks(book.asks);
    }
  }

  function match(symbol, incoming) {
    const book = ensure(symbol);
    const trades = [];
    const makerUpdates = new Map();
    let qty = incoming.qty;
    const isBuy = incoming.side === "buy";
    const limit = incoming.price;

    function recordMaker(best) {
      makerUpdates.set(best.id, best.remaining);
    }

    if (isBuy) {
      sortAsks(book.asks);
      while (qty > 0 && book.asks.length) {
        const best = book.asks[0];
        if (limit != null && best.price > limit) break;
        const take = Math.min(qty, best.remaining);
        trades.push({
          price: best.price,
          qty: take,
          makerOrderId: best.id,
          takerSide: "buy",
        });
        best.remaining -= take;
        qty -= take;
        recordMaker(best);
        if (best.remaining <= 0) {
          makerUpdates.set(best.id, 0);
          book.asks.shift();
        }
      }
    } else {
      sortBids(book.bids);
      while (qty > 0 && book.bids.length) {
        const best = book.bids[0];
        if (limit != null && best.price < limit) break;
        const take = Math.min(qty, best.remaining);
        trades.push({
          price: best.price,
          qty: take,
          makerOrderId: best.id,
          takerSide: "sell",
        });
        best.remaining -= take;
        qty -= take;
        recordMaker(best);
        if (best.remaining <= 0) {
          makerUpdates.set(best.id, 0);
          book.bids.shift();
        }
      }
    }
    return {
      trades,
      remainderQty: qty,
      makerUpdates: [...makerUpdates.entries()].map(([id, remaining]) => ({
        id,
        remaining,
      })),
    };
  }

  function rest(symbol, side, price, qty, existingId = null) {
    const book = ensure(symbol);
    const id = existingId || randomUUID();
    const order = {
      id,
      side,
      price,
      remaining: qty,
      createdAt: Date.now(),
    };
    if (side === "buy") {
      book.bids.push(order);
      sortBids(book.bids);
    } else {
      book.asks.push(order);
      sortAsks(book.asks);
    }
    return order;
  }

  function depth(symbol, levels = 8) {
    const book = ensure(symbol);
    sortBids(book.bids);
    sortAsks(book.asks);
    const bidAgg = aggregate(book.bids, levels, true);
    const askAgg = aggregate(book.asks, levels, false);
    return { bids: bidAgg, asks: askAgg };
  }

  function aggregate(orders, levels, isBid) {
    const map = new Map();
    for (const o of orders) {
      const p = o.price;
      map.set(p, (map.get(p) || 0) + o.remaining);
    }
    const arr = [...map.entries()].map(([price, qty]) => ({ price, qty }));
    arr.sort((a, b) => (isBid ? b.price - a.price : a.price - b.price));
    return arr.slice(0, levels);
  }

  return { ensure, match, rest, loadResting, depth, books: () => books };
}

import {
  PortfolioModel,
  RestingOrderModel,
  TransactionModel,
} from "../models/mongo.js";

const INITIAL_CASH = 100_000;

export function createMongoStore(userId) {
  if (!userId) throw new Error("mongoStore requires userId");

  async function getOrCreatePortfolio() {
    let doc = await PortfolioModel.findOne({ accountKey: userId }).lean();
    if (!doc) {
      doc = await PortfolioModel.create({
        accountKey: userId,
        cash: INITIAL_CASH,
        realizedPnl: 0,
        positions: [],
      });
      return doc.toObject();
    }
    return doc;
  }

  function positionsToMap(positions) {
    const m = {};
    for (const p of positions || []) {
      if (p.qty > 0) m[p.symbol] = { qty: p.qty, avgCost: p.avgCost };
    }
    return m;
  }

  async function loadPortfolioState() {
    const doc = await getOrCreatePortfolio();
    return {
      cash: doc.cash,
      realizedPnl: doc.realizedPnl ?? 0,
      positions: positionsToMap(doc.positions),
    };
  }

  async function savePortfolioState({ cash, realizedPnl, positions }) {
    const arr = Object.entries(positions)
      .filter(([, p]) => p.qty > 0)
      .map(([symbol, p]) => ({
        symbol,
        qty: p.qty,
        avgCost: p.avgCost,
      }));
    await PortfolioModel.findOneAndUpdate(
      { accountKey: userId },
      {
        $set: {
          accountKey: userId,
          cash,
          realizedPnl,
          positions: arr,
        },
      },
      { upsert: true, new: true }
    );
  }

  async function listRestingOrders() {
    return RestingOrderModel.find({ userId }).lean();
  }

  async function insertRestingOrder(doc) {
    await RestingOrderModel.create({ ...doc, userId });
  }

  async function updateRestingRemaining(orderId, remaining) {
    if (remaining <= 0) {
      await RestingOrderModel.deleteOne({ orderId, userId });
      return;
    }
    await RestingOrderModel.updateOne(
      { orderId, userId },
      { $set: { remaining } }
    );
  }

  async function insertTransaction(row) {
    const { id, ...rest } = row;
    await TransactionModel.create({
      userId,
      entryId: id,
      ...rest,
    });
  }

  async function listTransactions(limit) {
    const rows = await TransactionModel.find({ userId })
      .sort({ ts: -1 })
      .limit(limit)
      .lean();
    return rows.map((r) => ({
      id: r.entryId,
      ts: r.ts,
      kind: r.kind,
      symbol: r.symbol,
      side: r.side,
      orderType: r.orderType,
      qty: r.qty,
      price: r.price,
      limitPrice: r.limitPrice,
      orderId: r.orderId,
      restingOrderId: r.restingOrderId,
      againstOrderId: r.againstOrderId,
    }));
  }

  return {
    loadPortfolioState,
    savePortfolioState,
    listRestingOrders,
    insertRestingOrder,
    updateRestingRemaining,
    insertTransaction,
    listTransactions,
  };
}

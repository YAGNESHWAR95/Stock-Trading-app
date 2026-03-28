import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    /** Local password users only; omitted for Google-only accounts. */
    passwordHash: { type: String },
    /** Google subject (`sub`); sparse unique so legacy users have none. */
    googleId: { type: String, sparse: true, unique: true, trim: true },
    name: { type: String, trim: true, default: "" },
  },
  { timestamps: true, collection: "users" }
);

const portfolioSchema = new mongoose.Schema(
  {
    accountKey: { type: String, unique: true, required: true },
    cash: { type: Number, required: true },
    realizedPnl: { type: Number, default: 0 },
    positions: [
      {
        symbol: String,
        qty: Number,
        avgCost: Number,
      },
    ],
  },
  { timestamps: true }
);

const restingOrderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    orderId: { type: String, required: true, unique: true, index: true },
    symbol: { type: String, required: true, index: true },
    side: { type: String, enum: ["buy", "sell"], required: true },
    price: { type: Number, required: true },
    remaining: { type: Number, required: true },
    createdAt: { type: Number, required: true },
  },
  { collection: "resting_orders" }
);

const transactionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    entryId: { type: String, required: true, unique: true, index: true },
    ts: { type: Number, required: true, index: true },
    kind: { type: String, required: true },
    symbol: String,
    side: String,
    orderType: String,
    qty: Number,
    price: Number,
    limitPrice: Number,
    orderId: String,
    restingOrderId: String,
    againstOrderId: String,
  },
  { collection: "transactions" }
);

export const UserModel =
  mongoose.models.User || mongoose.model("User", userSchema);
export const PortfolioModel =
  mongoose.models.Portfolio || mongoose.model("Portfolio", portfolioSchema);
export const RestingOrderModel =
  mongoose.models.RestingOrder || mongoose.model("RestingOrder", restingOrderSchema);
export const TransactionModel =
  mongoose.models.Transaction || mongoose.model("Transaction", transactionSchema);

export async function connectMongo(uri) {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
}

export function mongoReady() {
  return mongoose.connection.readyState === 1;
}

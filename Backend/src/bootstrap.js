import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { PORT, MONGODB_URI } from "./config/env.js";
import { ALLOWED_ORIGINS } from "./config/origins.js";
import { connectMongo } from "./models/mongo.js";
import { createMongoStore } from "./db/mongoStore.js";
import { createMarketSimulator } from "./engine/marketSimulator.js";
import { createOrderBooks } from "./engine/orderBook.js";
import { createTradingService } from "./services/tradingService.js";
import { createApiRouter } from "./routes/apiRoutes.js";
import { createAuthRouter } from "./routes/authRoutes.js";

export async function bootstrap() {
  const app = express();
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || ALLOWED_ORIGINS.has(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json());

  await connectMongo(MONGODB_URI);

  const market = createMarketSimulator(1000);
  market.start();

  const tradingByUser = new Map();

  async function getTradingForUser(userId) {
    if (tradingByUser.has(userId)) {
      return tradingByUser.get(userId);
    }
    const orderBooks = createOrderBooks();
    const store = createMongoStore(userId);
    const trading = await createTradingService(
      market,
      orderBooks,
      store,
      userId
    );
    tradingByUser.set(userId, trading);
    return trading;
  }

  app.use("/api/auth", createAuthRouter());
  app.use("/api", createApiRouter({ market, getTradingForUser }));

  app.listen(PORT, () => {
    console.log(`Stock simulator API http://localhost:${PORT}`);
    console.log(`MongoDB: ${MONGODB_URI.replace(/\/\/.*@/, "//***@")}`);
  });
}

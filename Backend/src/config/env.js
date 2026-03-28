export const PORT = Number(process.env.PORT) || 4000;

export const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/stock-simulator";

export const JWT_SECRET =
  process.env.JWT_SECRET || "dev-change-me-in-production-use-long-random-string";

export const JWT_EXPIRES = process.env.JWT_EXPIRES || "7d";

/** Default SPA origin (fallback if OAuth start request has no ?redirect=). */
export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";

export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
export const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";

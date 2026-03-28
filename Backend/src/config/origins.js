import { FRONTEND_ORIGIN } from "./env.js";

/** Browser origins allowed for CORS and OAuth post-login redirect. */
const BASE_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:5175",
  "http://127.0.0.1:5175",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

export const ALLOWED_ORIGINS = new Set(BASE_ORIGINS);

const extra = process.env.CORS_ORIGINS?.split(",") ?? [];
for (const o of extra) {
  const t = o.trim();
  if (t) ALLOWED_ORIGINS.add(t);
}

if (FRONTEND_ORIGIN) {
  ALLOWED_ORIGINS.add(FRONTEND_ORIGIN.replace(/\/$/, ""));
}

export function isAllowedOrigin(origin) {
  return typeof origin === "string" && ALLOWED_ORIGINS.has(origin);
}

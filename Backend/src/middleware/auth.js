import jwt from "jsonwebtoken";
import { JWT_EXPIRES, JWT_SECRET } from "../config/env.js";
import { SESSION_COOKIE } from "./cookies.js";

function extractToken(req) {
  const fromCookie = req.cookies?.[SESSION_COOKIE];
  if (fromCookie) return fromCookie;
  const bearer = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : null;
  const q = req.query?.token;
  return bearer || (typeof q === "string" ? q : null);
}

/** Requires verified JWT (httpOnly cookie preferred). */
export function verifyToken(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.sub;
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name || "",
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

/** @deprecated use verifyToken */
export const requireAuth = verifyToken;

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name || "",
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

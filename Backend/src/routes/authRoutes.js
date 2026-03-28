import { Router } from "express";
import bcrypt from "bcrypt";
import { UserModel } from "../models/mongo.js";
import { signToken, verifyToken } from "../middleware/auth.js";
import { attachSessionCookie, clearSessionCookie } from "../middleware/cookies.js";
import { addGoogleOAuthRoutes } from "./googleOAuth.js";

const SALT_ROUNDS = 10;

export function createAuthRouter() {
  const router = Router();

  router.post("/register", async (req, res) => {
    try {
      const email = String(req.body?.email || "")
        .trim()
        .toLowerCase();
      const password = String(req.body?.password || "");
      const name = String(req.body?.name || "").trim();

      if (!email || !password) {
        return res.status(400).json({ error: "Email and password required" });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters" });
      }

      const exists = await UserModel.findOne({ email }).lean();
      if (exists) {
        return res.status(409).json({ error: "Email already registered" });
      }

      const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
      const user = await UserModel.create({ email, passwordHash, name });

      const token = signToken({
        id: user._id.toString(),
        email: user.email,
        name: user.name,
      });
      attachSessionCookie(res, token);

      res.status(201).json({
        user: { id: user._id.toString(), email: user.email, name: user.name },
      });
    } catch (err) {
      res.status(500).json({ error: err.message || "Registration failed" });
    }
  });

  router.post("/login", async (req, res) => {
    try {
      const email = String(req.body?.email || "")
        .trim()
        .toLowerCase();
      const password = String(req.body?.password || "");

      if (!email || !password) {
        return res.status(400).json({ error: "Email and password required" });
      }

      const user = await UserModel.findOne({ email });
      if (!user) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      if (!user.passwordHash) {
        return res.status(401).json({
          error: "This account uses Google. Sign in with Google.",
        });
      }

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const token = signToken({
        id: user._id.toString(),
        email: user.email,
        name: user.name,
      });
      attachSessionCookie(res, token);

      res.json({
        user: { id: user._id.toString(), email: user.email, name: user.name },
      });
    } catch (err) {
      res.status(500).json({ error: err.message || "Login failed" });
    }
  });

  router.post("/logout", (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get("/me", verifyToken, (req, res) => {
    res.json({ user: req.user });
  });

  addGoogleOAuthRoutes(router);

  return router;
}

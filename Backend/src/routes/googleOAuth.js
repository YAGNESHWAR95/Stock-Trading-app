import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { FRONTEND_ORIGIN, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from "../config/env.js";
import { isAllowedOrigin } from "../config/origins.js";
import { UserModel } from "../models/mongo.js";
import { signToken } from "../middleware/auth.js";
import {
  OAUTH_RETURN_COOKIE,
  OAUTH_STATE_COOKIE,
  attachSessionCookie,
  clearOAuthCookies,
  setOAuthCookies,
} from "../middleware/cookies.js";

/** Must match an Authorized redirect URI in Google Cloud (one entry per dev port / prod host). */
function googleCallbackUrl(origin) {
  const base = String(origin || "").replace(/\/$/, "");
  return `${base}/api/auth/google/callback`;
}

function getOAuth2Client(redirectUri) {
  return new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, redirectUri);
}

function firstQuery(val) {
  if (val == null) return "";
  if (Array.isArray(val)) return String(val[0] ?? "");
  return String(val);
}

/**
 * @param {import("express").Router} router
 */
export function addGoogleOAuthRoutes(router) {
  router.get("/google", (req, res) => {
    const redirect = typeof req.query.redirect === "string" ? req.query.redirect.trim() : "";
    const returnOrigin = isAllowedOrigin(redirect) ? redirect : FRONTEND_ORIGIN;
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      return res.redirect(302, `${returnOrigin}/login?oauth=unconfigured`);
    }
    const state = crypto.randomBytes(24).toString("base64url");
    setOAuthCookies(res, state, returnOrigin);
    const redirectUri = googleCallbackUrl(returnOrigin);
    const client = getOAuth2Client(redirectUri);
    const url = client.generateAuthUrl({
      access_type: "online",
      scope: ["openid", "email", "profile"],
      state,
      prompt: "select_account",
    });
    res.redirect(302, url);
  });

  router.get("/google/callback", async (req, res) => {
    let returnOrigin = req.cookies?.[OAUTH_RETURN_COOKIE] || FRONTEND_ORIGIN;
    returnOrigin = String(returnOrigin).replace(/\/$/, "");
    if (!isAllowedOrigin(returnOrigin)) {
      clearOAuthCookies(res);
      const safe = FRONTEND_ORIGIN.replace(/\/$/, "");
      return res.redirect(302, `${safe}/login?oauth=error`);
    }

    const failRedirect = `${returnOrigin}/login?oauth=error`;

    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      clearOAuthCookies(res);
      return res.redirect(302, failRedirect);
    }

    const oauthErr = firstQuery(req.query.error);
    const code = firstQuery(req.query.code);
    const state = firstQuery(req.query.state);
    const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];

    clearOAuthCookies(res);

    if (oauthErr || !code || !state || !expectedState || state !== expectedState) {
      return res.redirect(302, failRedirect);
    }

    try {
      const redirectUri = googleCallbackUrl(returnOrigin);
      const client = getOAuth2Client(redirectUri);
      const { tokens } = await client.getToken({ code, redirect_uri: redirectUri });
      client.setCredentials(tokens);

      let email = "";
      let sub = "";
      let name = "";

      if (tokens.id_token) {
        const ticket = await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        sub = payload?.sub || "";
        email = String(payload?.email || "").toLowerCase();
        name = String(payload?.name || "");
      }

      if (!sub || !email) {
        const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        if (!r.ok) throw new Error("userinfo_failed");
        const u = await r.json();
        sub = sub || u.sub;
        email = String(u.email || email || "").toLowerCase();
        name = name || String(u.name || "");
      }

      if (!sub || !email) {
        return res.redirect(302, failRedirect);
      }

      let user = await UserModel.findOne({ googleId: sub });
      if (!user) {
        const byEmail = await UserModel.findOne({ email });
        if (byEmail) {
          byEmail.googleId = sub;
          if (!byEmail.name && name) byEmail.name = name;
          await byEmail.save();
          user = byEmail;
        } else {
          user = await UserModel.create({
            email,
            googleId: sub,
            name: name || "",
          });
        }
      }

      const token = signToken({
        id: user._id.toString(),
        email: user.email,
        name: user.name || "",
      });
      attachSessionCookie(res, token);
      res.redirect(302, `${returnOrigin}/home`);
    } catch (e) {
      console.error("Google OAuth callback:", e?.message || e);
      res.redirect(302, failRedirect);
    }
  });
}

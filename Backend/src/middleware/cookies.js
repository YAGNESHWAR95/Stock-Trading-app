/** HttpOnly session cookie name (JWT value). */
export const SESSION_COOKIE = "st_session";

/** Short-lived CSRF + return URL for Google OAuth. */
export const OAUTH_STATE_COOKIE = "oauth_google_state";
export const OAUTH_RETURN_COOKIE = "oauth_google_return";

const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
const oauthStateMaxAgeMs = 10 * 60 * 1000;

export function attachSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: maxAgeMs,
    path: "/",
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
}

const oauthCookieOpts = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  maxAge: oauthStateMaxAgeMs,
};

export function setOAuthCookies(res, state, returnOrigin) {
  res.cookie(OAUTH_STATE_COOKIE, state, oauthCookieOpts);
  res.cookie(OAUTH_RETURN_COOKIE, returnOrigin, oauthCookieOpts);
}

export function clearOAuthCookies(res) {
  res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", httpOnly: true, sameSite: "lax" });
  res.clearCookie(OAUTH_RETURN_COOKIE, { path: "/", httpOnly: true, sameSite: "lax" });
}

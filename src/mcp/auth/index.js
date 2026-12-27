const {
  InvalidTokenError,
} = require("@modelcontextprotocol/sdk/server/auth/errors.js");
const {
  mcpAuthRouter,
  getOAuthProtectedResourceMetadataUrl,
} = require("@modelcontextprotocol/sdk/server/auth/router.js");
const { provider } = require("./oauthProvider");
const {
  completeAuthorization,
  abortAuthorization,
} = require("./slackAuthBridge");
const legacyTokenService = require("../../services/mcpTokenService");
const { appBaseUrl } = require("../../utils/slackIdentity");

function resourceMetadataUrl() {
  return getOAuthProtectedResourceMetadataUrl(new URL(`${appBaseUrl()}/mcp`));
}

// The OAuth 2.1 router (authorize/token/register/revoke + metadata).
function buildAuthRouter() {
  return mcpAuthRouter({
    provider,
    issuerUrl: new URL(appBaseUrl()),
    resourceServerUrl: new URL(`${appBaseUrl()}/mcp`),
    scopesSupported: ["mcp"],
    resourceName: "Daily Dose Standup",
  });
}

function bearer(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
}

function challenge(res) {
  res.set(
    "WWW-Authenticate",
    `Bearer resource_metadata="${resourceMetadataUrl()}"`
  );
  return res.status(401).json({ error: "Unauthorized" });
}

function serverError(res, err) {
  console.error("MCP token validation error:", err.message);
  return res.status(500).json({ error: "Internal server error" });
}

// Accept an OAuth access token OR a legacy ddm_ token; set req.mcpUser.
// Only a token that was looked up and rejected gets a 401. A failed lookup
// (database error) is a 500, so the client retries instead of treating a
// good token as invalid and starting a refresh or a new sign-in.
async function authenticateMcp(req, res, next) {
  const token = bearer(req);
  if (!token) return challenge(res);
  try {
    const info = await provider.verifyAccessToken(token);
    req.mcpUser = info.extra.user;
    return next();
  } catch (err) {
    if (!(err instanceof InvalidTokenError)) return serverError(res, err);
    // not an OAuth token: fall through to legacy
  }
  try {
    const user = await legacyTokenService.validateToken(token);
    if (user) {
      req.mcpUser = user;
      return next();
    }
  } catch (err) {
    return serverError(res, err);
  }
  return challenge(res);
}

// GET /mcp/oauth/cb — the AS's Slack callback (delegated login). The MCP
// client is waiting on its own redirect_uri, so every outcome that can be
// tied to an in-flight authorization goes back there; only an unknown state
// falls through to the token page.
async function handleSlackCallback(req, res) {
  const { code, state } = req.query;
  const tokenPage = (error) =>
    res.redirect(`${appBaseUrl()}/mcp-tokens?error=${error}`);
  if (!state) return tokenPage("invalid_state");
  try {
    if (!code) {
      // Slack sends ?error=access_denied with no code when the user cancels.
      const url = await abortAuthorization({
        slackState: state,
        error: "access_denied",
        description: "Slack sign-in was cancelled",
      });
      return url ? res.redirect(url) : tokenPage("invalid_state");
    }
    return res.redirect(
      await completeAuthorization({ slackState: state, slackCode: code })
    );
  } catch (err) {
    console.error("MCP OAuth Slack callback error:", err.message);
    const url = await abortAuthorization({
      slackState: state,
      error: "server_error",
      description: "Slack sign-in failed; please try again",
    }).catch(() => null);
    return url ? res.redirect(url) : tokenPage("oauth_failed");
  }
}

module.exports = {
  buildAuthRouter,
  authenticateMcp,
  handleSlackCallback,
  resourceMetadataUrl,
};

const crypto = require("crypto");
const prisma = require("../../config/prisma");

const ACCESS_PREFIX = "mcat_";
const REFRESH_PREFIX = "mcrt_";
const ACCESS_TTL_SECONDS = 3600;
const REFRESH_TTL_DAYS = 90;

function hashToken(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function randomToken(prefix) {
  return prefix + crypto.randomBytes(32).toString("hex");
}

function accessExpiry() {
  return new Date(Date.now() + ACCESS_TTL_SECONDS * 1000);
}
function refreshExpiry() {
  return new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
}

// The access token is derived from the refresh token and the expiry, not
// random, so a refresh can hand the current token out again without storing it.
function deriveAccessToken(rawRefresh, expiresAt) {
  return (
    ACCESS_PREFIX +
    crypto
      .createHmac("sha256", rawRefresh)
      .update(String(expiresAt.getTime()))
      .digest("hex")
  );
}

async function mintGrant({ userId, clientId, scope = null, resource = null }) {
  const refreshToken = randomToken(REFRESH_PREFIX);
  const expiresAt = accessExpiry();
  const accessToken = deriveAccessToken(refreshToken, expiresAt);
  await prisma.oauth_tokens.create({
    data: {
      client_id: clientId,
      user_id: userId,
      access_token_hash: hashToken(accessToken),
      refresh_token_hash: hashToken(refreshToken),
      scope,
      resource,
      access_token_expires_at: expiresAt,
      refresh_token_expires_at: refreshExpiry(),
    },
  });
  return { accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS };
}

async function verifyAccessToken(raw) {
  if (!raw || !raw.startsWith(ACCESS_PREFIX)) return null;
  const row = await prisma.oauth_tokens.findUnique({
    where: { access_token_hash: hashToken(raw) },
    include: { user: true },
  });
  if (!row || !row.user) return null;
  if (row.revoked_at) return null;
  if (row.access_token_expires_at <= new Date()) return null;
  await prisma.oauth_tokens.update({
    where: { id: row.id },
    data: { last_used_at: new Date() },
  });
  return { row, user: row.user };
}

// The refresh token is deliberately NOT rotated: it stays valid until it is
// revoked or idle for 90 days. Rotating it made one lost or duplicated refresh
// response fatal (the client was left holding a dead token and had to sign in
// again).
//
// A grant stores one access token, and sessions of the same client share the
// grant. So while the current access token has more than half its life left, a
// refresh returns that same token instead of replacing it: a second session
// (or a retry after a lost response) gets the token the first one already
// holds, and they stop invalidating each other.
async function refreshAccessToken(raw, clientId) {
  if (!raw || !raw.startsWith(REFRESH_PREFIX)) {
    throw new Error("invalid refresh token");
  }
  const row = await prisma.oauth_tokens.findUnique({
    where: { refresh_token_hash: hashToken(raw) },
  });
  if (!row || row.revoked_at) throw new Error("invalid refresh token");
  if (row.refresh_token_expires_at <= new Date()) {
    throw new Error("refresh token expired");
  }
  if (row.client_id !== clientId) throw new Error("client mismatch");

  const data = {
    refresh_token_expires_at: refreshExpiry(),
    last_used_at: new Date(),
  };
  let expiresAt = row.access_token_expires_at;
  let accessToken = deriveAccessToken(raw, expiresAt);
  const remainingMs = expiresAt.getTime() - Date.now();
  // The hash check covers grants whose access token predates derivation.
  const reuse =
    remainingMs > (ACCESS_TTL_SECONDS * 1000) / 2 &&
    hashToken(accessToken) === row.access_token_hash;
  if (!reuse) {
    expiresAt = accessExpiry();
    accessToken = deriveAccessToken(raw, expiresAt);
    data.access_token_hash = hashToken(accessToken);
    data.access_token_expires_at = expiresAt;
  }
  await prisma.oauth_tokens.update({ where: { id: row.id }, data });
  return {
    accessToken,
    refreshToken: raw,
    expiresIn: reuse ? Math.floor(remainingMs / 1000) : ACCESS_TTL_SECONDS,
    scope: row.scope,
    resource: row.resource,
  };
}

async function revokeRawToken(raw) {
  const h = hashToken(raw);
  return prisma.oauth_tokens.updateMany({
    where: {
      OR: [{ access_token_hash: h }, { refresh_token_hash: h }],
      revoked_at: null,
    },
    data: { revoked_at: new Date() },
  });
}

async function listConnections(userId) {
  const rows = await prisma.oauth_tokens.findMany({
    where: {
      user_id: userId,
      revoked_at: null,
      refresh_token_expires_at: { gt: new Date() },
    },
    orderBy: { last_used_at: "desc" },
    include: { client: { select: { client_name: true } } },
  });
  const byClient = new Map();
  for (const r of rows) {
    if (!byClient.has(r.client_id)) {
      byClient.set(r.client_id, {
        clientId: r.client_id,
        clientName: r.client?.client_name || null,
        lastUsedAt: r.last_used_at,
        createdAt: r.created_at,
      });
    }
  }
  return [...byClient.values()];
}

async function revokeConnection(userId, clientId) {
  return prisma.oauth_tokens.updateMany({
    where: { user_id: userId, client_id: clientId, revoked_at: null },
    data: { revoked_at: new Date() },
  });
}

module.exports = {
  hashToken,
  mintGrant,
  verifyAccessToken,
  refreshAccessToken,
  revokeRawToken,
  listConnections,
  revokeConnection,
  ACCESS_TTL_SECONDS,
};

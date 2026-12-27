const prisma = require("../config/prisma");
const logger = require("../utils/logger");
const { createChangelogBroadcastBlocks } = require("../utils/blockHelper");

const SLEEP_MS = 1200; // Slack ~1 req/sec/channel — stay under the limit.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getWebUrl() {
  return (process.env.APP_URL || "https://dd.jnahian.me").replace(/\/+$/, "");
}

/**
 * Read the latest user-facing changelog entry. Best-effort: returns null
 * (and logs) if the file is unreadable or has no entries.
 * @returns {object|null}
 */
function getLatestEntry() {
  try {
    const changelog = require("../../web/src/data/changelog.json");
    const versions = (changelog && changelog.versions) || [];
    const entry = versions.find((v) => v.isLatest) || versions[0] || null;
    if (!entry) {
      logger.warn("Changelog broadcast: no changelog entry found");
      return null;
    }
    return entry;
  } catch (err) {
    logger.warn(
      "Changelog broadcast: failed to read changelog.json:",
      err.message
    );
    return null;
  }
}

/** @returns {string|null} latest changelog version, or null */
function getLatestVersion() {
  const entry = getLatestEntry();
  return entry ? entry.version : null;
}

/**
 * DM the latest changelog entry to every user who hasn't been sent it, one at
 * a time. Mirrors the org-channel rules: a null marker (a user created since
 * the last release note) is seeded silently, and a user is marked once sent.
 * @param {object} client - Slack WebClient (app.client)
 * @param {object} entry - changelog.json version entry
 * @param {Array<object>} blocks
 * @param {boolean} dryRun
 */
async function dmUsers(client, entry, blocks, dryRun) {
  const latest = entry.version;
  const unseen = { deletedAt: null, lastReleaseNoteVersion: null };
  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      lastReleaseNoteVersion: { not: null },
      NOT: { lastReleaseNoteVersion: latest },
    },
    select: { id: true, slackUserId: true },
  });

  if (dryRun) {
    const seeds = await prisma.user.count({ where: unseen });
    logger.info(
      `Changelog broadcast [dry]: would DM v${latest} to ${users.length} user(s) and seed ${seeds} new user(s)`
    );
    return;
  }

  const seeded = await prisma.user.updateMany({
    where: unseen,
    data: { lastReleaseNoteVersion: latest },
  });
  if (seeded.count) {
    logger.info(
      `Changelog broadcast: seeded ${seeded.count} new user(s) to v${latest} (no DM)`
    );
  }

  let sent = 0;
  for (const user of users) {
    try {
      await client.chat.postMessage({
        channel: user.slackUserId,
        text: `What's new in Daily Dose v${latest}`,
        blocks,
      });
      sent++;
    } catch (err) {
      // Slack answered and refused (deactivated account, another workspace):
      // retrying every boot would not help, so mark the user below. Anything
      // else (network, timeout) leaves the marker so the next boot retries.
      const refused = err.data?.error;
      logger.warn(
        `Changelog broadcast: DM to ${user.slackUserId} failed:`,
        refused || err.message
      );
      if (!refused) {
        await sleep(SLEEP_MS);
        continue;
      }
    }
    try {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastReleaseNoteVersion: latest },
      });
    } catch (err) {
      logger.warn(
        `Changelog broadcast: failed to persist the marker for ${user.slackUserId}; may DM again next boot:`,
        err.message
      );
    }
    await sleep(SLEEP_MS);
  }
  if (users.length) {
    logger.info(
      `Changelog broadcast: DMed v${latest} to ${sent} of ${users.length} user(s)`
    );
  }
}

/**
 * Post the latest changelog entry to every active org's bot channel that
 * hasn't seen it, then DM it to every user who hasn't been sent it.
 * Null marker = seed silently (no post). Never throws.
 * @param {object} client - Slack WebClient (app.client)
 * @param {{mode?: 'live'|'dry'|'off'}} [opts]
 */
async function broadcastOnDeploy(client, opts = {}) {
  const mode = (
    opts.mode ||
    process.env.CHANGELOG_BROADCAST ||
    "live"
  ).toLowerCase();

  if (mode === "off") {
    logger.info("Changelog broadcast: disabled (CHANGELOG_BROADCAST=off)");
    return;
  }
  if (!client) return;

  const entry = getLatestEntry();
  if (!entry) return;
  const latest = entry.version;
  const dryRun = mode === "dry";

  const orgs = await prisma.organization.findMany({
    where: { isActive: true, botChannelId: { not: null } },
    select: {
      id: true,
      name: true,
      botChannelId: true,
      lastBroadcastVersion: true,
    },
  });

  const blocks = createChangelogBroadcastBlocks(
    entry,
    `${getWebUrl()}/changelog`
  );
  const fallbackText = `What's new in Daily Dose v${latest}`;

  for (const org of orgs) {
    if (org.lastBroadcastVersion === latest) continue;

    // Never-seen org: seed the marker silently, don't post.
    if (org.lastBroadcastVersion === null) {
      if (!dryRun) {
        await prisma.organization.update({
          where: { id: org.id },
          data: { lastBroadcastVersion: latest },
        });
      }
      logger.info(
        `Changelog broadcast: ${dryRun ? "would seed" : "seeded"} org "${org.name}" to v${latest} (no post)`
      );
      continue;
    }

    if (dryRun) {
      logger.info(
        `Changelog broadcast [dry]: would post v${latest} to ${org.botChannelId} (org "${org.name}")`
      );
      continue;
    }

    try {
      await client.chat.postMessage({
        channel: org.botChannelId,
        text: fallbackText,
        blocks,
      });
    } catch (err) {
      // Post failed: leave the marker untouched so this org retries next boot.
      logger.warn(
        `Changelog broadcast: failed for org "${org.name}" (${org.botChannelId}):`,
        err.data?.error || err.message
      );
      await sleep(SLEEP_MS);
      continue;
    }

    try {
      await prisma.organization.update({
        where: { id: org.id },
        data: { lastBroadcastVersion: latest },
      });
      logger.info(
        `Changelog broadcast: posted v${latest} to org "${org.name}"`
      );
    } catch (err) {
      // Post succeeded but the marker write failed; this org will re-post on
      // the next boot (intentional "never miss" over "never duplicate").
      logger.warn(
        `Changelog broadcast: posted v${latest} to org "${org.name}" but failed to persist marker; may re-post next boot:`,
        err.message
      );
    }
    await sleep(SLEEP_MS);
  }

  await dmUsers(client, entry, blocks, dryRun);
}

module.exports = { getLatestEntry, getLatestVersion, broadcastOnDeploy };

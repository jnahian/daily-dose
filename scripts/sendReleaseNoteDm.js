#!/usr/bin/env node

// One-off: DM a release note (an entry of web/src/data/changelog.json) to
// users from the bot. Nothing is recorded, so running it twice sends twice.
//
//   node scripts/sendReleaseNoteDm.js [active|mcp|all] [--version X.Y.Z] [--dry-run] [--yes]
//
// Without an audience it asks which one to use.

require("dotenv").config();
const readline = require("readline");
const { WebClient } = require("@slack/web-api");
const prisma = require("../src/config/prisma");
const { createChangelogBroadcastBlocks } = require("../src/utils/blockHelper");

const SLEEP_MS = 1200; // Slack ~1 req/sec: send one at a time.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const AUDIENCES = {
  active: "members of at least one active team",
  mcp: "users with a live MCP connection or personal token",
  all: "every user",
};

/**
 * Prisma `where` for the users in an audience. Deleted users are never included.
 * @param {"active"|"mcp"|"all"} audience
 * @param {Date} [now]
 */
function audienceWhere(audience, now = new Date()) {
  const where = { deletedAt: null };
  if (audience === "active") {
    where.teams = {
      some: {
        isActive: true,
        deletedAt: null,
        team: { isActive: true, deletedAt: null, status: "ACTIVE" },
      },
    };
  } else if (audience === "mcp") {
    where.OR = [
      {
        oauth_tokens: {
          some: { revoked_at: null, refresh_token_expires_at: { gt: now } },
        },
      },
      { mcp_tokens: { some: { revoked_at: null, expires_at: { gt: now } } } },
    ];
  } else if (audience !== "all") {
    throw new Error(
      `Unknown audience "${audience}". Use one of: ${Object.keys(AUDIENCES).join(", ")}`
    );
  }
  return where;
}

/** @param {string[]} argv - arguments after the script name */
function parseArgs(argv) {
  const opts = { audience: null, version: null, dryRun: false, yes: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--yes" || arg === "-y") opts.yes = true;
    else if (arg === "--version") opts.version = argv[++i] || null;
    else if (!arg.startsWith("-") && !opts.audience) opts.audience = arg;
    else throw new Error(`Unknown argument "${arg}"`);
  }
  return opts;
}

/**
 * The changelog.json entry to send: the given version, or the latest.
 * @param {Array<object>} versions
 * @param {string|null} version
 */
function pickEntry(versions, version) {
  const entry = version
    ? versions.find((v) => v.version === version.replace(/^v/, ""))
    : versions.find((v) => v.isLatest) || versions[0];
  if (!entry) {
    throw new Error(
      version
        ? `No changelog.json entry for version ${version}`
        : "changelog.json has no entries"
    );
  }
  return entry;
}

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    });
  });
}

async function chooseAudience() {
  const keys = Object.keys(AUDIENCES);
  console.log("Who should get the release note?");
  keys.forEach((key, i) =>
    console.log(`  ${i + 1}. ${key}: ${AUDIENCES[key]}`)
  );
  const answer = await ask(`Choose 1-${keys.length} or a name: `);
  return keys[Number(answer) - 1] || answer;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const audience = opts.audience || (await chooseAudience());
  const where = audienceWhere(audience);

  const changelog = require("../web/src/data/changelog.json");
  const entry = pickEntry(changelog.versions || [], opts.version);

  const users = await prisma.user.findMany({
    where,
    select: { slackUserId: true, name: true },
    orderBy: { name: "asc" },
  });

  // Same default as the on-deploy channel broadcast. Printed so a local
  // APP_URL (localhost, a tunnel) is noticed before anything is sent.
  const changelogUrl = `${(process.env.APP_URL || "https://dd.jnahian.me").replace(/\/+$/, "")}/changelog`;

  console.log(
    `\nRelease note v${entry.version} → ${users.length} user(s) (${audience}: ${AUDIENCES[audience]})`
  );
  console.log(`Changelog link in the message: ${changelogUrl}`);
  if (users.length) {
    // Keyed from 1 so the index column matches the progress counter.
    console.table(
      Object.fromEntries(
        users.map((user, i) => [
          i + 1,
          { "Slack ID": user.slackUserId, Name: user.name || "" },
        ])
      )
    );
  }
  if (opts.dryRun) {
    console.log("\nDry run: nothing sent.");
    return;
  }
  if (users.length === 0) return;

  if (!process.env.SLACK_BOT_TOKEN) {
    throw new Error("SLACK_BOT_TOKEN is required to send.");
  }
  if (!opts.yes) {
    const answer = await ask(`\nSend ${users.length} DM(s) now? (yes/no): `);
    if (answer !== "yes" && answer !== "y") {
      console.log("Cancelled: nothing sent.");
      return;
    }
  }

  const client = new WebClient(process.env.SLACK_BOT_TOKEN);
  const blocks = createChangelogBroadcastBlocks(entry, changelogUrl);
  const text = `What's new in Daily Dose v${entry.version}`;

  let sent = 0;
  const failed = [];
  const width = String(users.length).length;
  console.log("");
  for (const [i, user] of users.entries()) {
    const label = `[${String(i + 1).padStart(width)}/${users.length}] ${user.slackUserId}  ${user.name || ""}`;
    try {
      await client.chat.postMessage({
        channel: user.slackUserId,
        text,
        blocks,
      });
      sent++;
      console.log(`${label}  sent`);
    } catch (err) {
      const reason = err.data?.error || err.message;
      failed.push(`${user.slackUserId} (${reason})`);
      console.log(`${label}  FAILED: ${reason}`);
    }
    if (i < users.length - 1) await sleep(SLEEP_MS);
  }

  console.log(`\nSent ${sent} of ${users.length}.`);
  if (failed.length) {
    console.log(`Failed ${failed.length}:\n  ${failed.join("\n  ")}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { audienceWhere, parseArgs, pickEntry };

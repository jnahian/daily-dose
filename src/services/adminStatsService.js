// Numbers behind the admin dashboard (GET /api/admin/stats and the calendar in
// GET /api/admin/stats/charts).
//
// One definition is used throughout: a member is EXPECTED on calendar day D for
// a team when the team is not deleted, has status ACTIVE and isActive; the
// TeamMember row is active; the user has no leave covering D; and D is a
// working day for the user (their workDays, or the org default) that is not an
// org holiday. This mirrors standupService.getActiveMembers, the bot's own rule
// for who gets a reminder.
//
// "Today" is per team, in the team's own timezone, as a YYYY-MM-DD calendar
// day. Roster history is not tracked, so past days are measured against the
// CURRENT roster: a day before someone joined reads low.
const prisma = require("../config/prisma");
const teamService = require("./teamService");
const {
  isWorkingDayPure,
  getOrgDefaultWorkDays,
  toIsoDate,
} = require("../utils/dateHelper");
const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc");
const timezone = require("dayjs/plugin/timezone");

dayjs.extend(utc);
dayjs.extend(timezone);

const DAY = "YYYY-MM-DD";
const ZOHO_SYNC_TYPES = ["HOLIDAY", "LEAVE"];

// @db.Date columns hold a calendar day at UTC midnight.
const dbDate = (day) => dayjs.utc(day).toDate();
// isWorkingDayPure reads the weekday in server-local time and the holiday in
// UTC; noon UTC keeps both on the same calendar day (same trick as
// teamService.getMembersWithStatusByTeam).
const noonUtc = (day) => dayjs.utc(`${day}T12:00:00`).toDate();
const addDays = (day, n) => dayjs.utc(day).add(n, "day").format(DAY);
const displayName = (user) => user.name || user.username || user.slackUserId;
const percent = (part, whole) =>
  whole > 0 ? Math.round((100 * part) / whole) : null;
const responseKey = (teamId, userId, day) => `${teamId}|${userId}|${day}`;

function todayByTeam(teams) {
  const now = dayjs();
  return new Map(teams.map((t) => [t.id, now.tz(t.timezone).format(DAY)]));
}

/**
 * Active members of the given teams plus the leaves and org holidays that
 * overlap [startDay, endDay]. Three queries, whatever the range or team count.
 */
async function loadRoster(organization, teamIds, startDay, endDay) {
  const orgDefaultWorkDays = getOrgDefaultWorkDays(organization.settings);
  const rows = await prisma.teamMember.findMany({
    where: { teamId: { in: teamIds }, isActive: true, deletedAt: null },
    select: {
      teamId: true,
      userId: true,
      user: { select: { workDays: true } },
    },
  });
  const members = rows.map((m) => ({
    teamId: m.teamId,
    userId: m.userId,
    workDays: m.user.workDays?.length ? m.user.workDays : orgDefaultWorkDays,
  }));

  const [leaves, holidayRows] = await Promise.all([
    prisma.leave.findMany({
      where: {
        userId: { in: [...new Set(members.map((m) => m.userId))] },
        deletedAt: null,
        startDate: { lte: dbDate(endDay) },
        endDate: { gte: dbDate(startDay) },
      },
      select: { userId: true, startDate: true, endDate: true },
    }),
    prisma.holiday.findMany({
      where: {
        organization_id: organization.id,
        deletedAt: null,
        date: { gte: dbDate(startDay), lte: dbDate(endDay) },
      },
      select: { date: true, name: true },
    }),
  ]);

  const leavesByUser = new Map();
  for (const l of leaves) {
    if (!leavesByUser.has(l.userId)) leavesByUser.set(l.userId, []);
    leavesByUser
      .get(l.userId)
      .push({ start: toIsoDate(l.startDate), end: toIsoDate(l.endDate) });
  }
  // day -> holiday name. A Map has the .has() isWorkingDayPure needs.
  const holidays = new Map(holidayRows.map((h) => [toIsoDate(h.date), h.name]));

  return { members, leavesByUser, holidays };
}

function isWorkDay(roster, member, day) {
  return isWorkingDayPure({
    date: noonUtc(day),
    workDays: member.workDays,
    holidayDateSet: roster.holidays,
  });
}

function isExpected(roster, member, day) {
  const onLeave = (roster.leavesByUser.get(member.userId) || []).some(
    (l) => l.start <= day && day <= l.end
  );
  return !onLeave && isWorkDay(roster, member, day);
}

/**
 * Roster and responses for the 14 calendar days ending on each team's today.
 * `teams` must already be the ones that count (not deleted, ACTIVE, isActive).
 */
async function loadTrendWindow(organization, teams) {
  const today = todayByTeam(teams);
  const teamIds = teams.map((t) => t.id);
  if (teamIds.length === 0) {
    return {
      today,
      roster: { members: [], leavesByUser: new Map(), holidays: new Map() },
      responses: new Map(),
    };
  }
  const days = [...today.values()].sort();
  const startDay = addDays(days[0], -13);
  const endDay = days[days.length - 1];

  const [roster, rows] = await Promise.all([
    loadRoster(organization, teamIds, startDay, endDay),
    prisma.standupResponse.findMany({
      where: {
        teamId: { in: teamIds },
        deletedAt: null,
        standupDate: { gte: dbDate(startDay), lte: dbDate(endDay) },
      },
      select: { teamId: true, userId: true, standupDate: true, isLate: true },
    }),
  ]);
  // responseKey -> isLate
  const responses = new Map(
    rows.map((r) => [
      responseKey(r.teamId, r.userId, toIsoDate(r.standupDate)),
      r.isLate,
    ])
  );
  return { today, roster, responses };
}

// % of expected submissions received between `fromOffset` and `toOffset` days
// before each team's today (inclusive). null when nobody was expected.
function completion({ today, roster, responses }, fromOffset, toOffset) {
  let expected = 0;
  let submitted = 0;
  for (const m of roster.members) {
    for (let offset = fromOffset; offset <= toOffset; offset++) {
      const day = addDays(today.get(m.teamId), -offset);
      if (!isExpected(roster, m, day)) continue;
      expected++;
      if (responses.has(responseKey(m.teamId, m.userId, day))) submitted++;
    }
  }
  return percent(submitted, expected);
}

// Latest run per sync type that failed or synced nothing. Only the fact of a
// failure is reported: `run.error` is a raw thrown message and never leaves the
// server (see serializeSyncRun in routes/admin.js, which is passed in because
// it lives with the Zoho routes).
async function zohoAttention(orgId, serializeSyncRun) {
  const credential = await prisma.zohoCredential.findUnique({
    where: { organizationId: orgId },
    select: { id: true },
  });
  if (!credential) return [];

  const runs = await Promise.all(
    ZOHO_SYNC_TYPES.map((syncType) =>
      prisma.zohoSyncRun.findFirst({
        where: { organizationId: orgId, syncType },
        orderBy: { startedAt: "desc" },
      })
    )
  );

  const items = [];
  ZOHO_SYNC_TYPES.forEach((syncType, i) => {
    const run = serializeSyncRun(runs[i]);
    if (run?.failed) {
      items.push({
        type: "zoho_sync",
        syncType,
        status: "FAILED",
        message: `The last ${syncType.toLowerCase()} sync failed.`,
      });
    } else if (run?.warning) {
      items.push({
        type: "zoho_sync",
        syncType,
        status: "WARNING",
        message: run.warning,
      });
    }
  });
  return items;
}

/**
 * Org dashboard: counts, today's submissions per team, what needs attention,
 * the 7 day trend and recent blockers.
 */
async function getOrgStats(orgId, serializeSyncRun) {
  const [org, teams, teamCount, memberCount, pendingTeamCount] =
    await Promise.all([
      prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, settings: true },
      }),
      prisma.team.findMany({
        where: { organizationId: orgId, deletedAt: null, status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          timezone: true,
          standupTime: true,
          postingTime: true,
          isActive: true,
        },
      }),
      prisma.team.count({ where: { organizationId: orgId, deletedAt: null } }),
      prisma.organizationMember.count({
        where: { organizationId: orgId, isActive: true },
      }),
      prisma.team.count({
        where: { organizationId: orgId, status: "PENDING", deletedAt: null },
      }),
    ]);
  // A super admin can ask for an org id that no longer exists: zeros, not a 500.
  const organization = org || { id: orgId, settings: null };

  const now = dayjs();
  const today = todayByTeam(teams);
  const teamIds = teams.map((t) => t.id);
  const todays = [...today.values()].sort();

  const [statusByTeam, trendWindow, posts, blockerRows, zohoItems] =
    await Promise.all([
      teamService.getMembersWithStatusByTeam(teams, organization),
      loadTrendWindow(
        organization,
        teams.filter((t) => t.isActive)
      ),
      teamIds.length === 0
        ? []
        : prisma.standupPost.findMany({
            where: {
              teamId: { in: teamIds },
              deletedAt: null,
              standupDate: {
                gte: dbDate(todays[0]),
                lte: dbDate(todays[todays.length - 1]),
              },
            },
            select: { teamId: true, standupDate: true },
          }),
      prisma.standupResponse.findMany({
        where: {
          hasBlockers: true,
          deletedAt: null,
          team: { organizationId: orgId, deletedAt: null },
          standupDate: { gte: dbDate(addDays(dayjs.utc().format(DAY), -6)) },
        },
        orderBy: [{ standupDate: "desc" }, { submittedAt: "desc" }],
        take: 20,
        select: {
          id: true,
          teamId: true,
          standupDate: true,
          blockers: true,
          isLate: true,
          team: { select: { name: true } },
          user: { select: { name: true, username: true, slackUserId: true } },
        },
      }),
      zohoAttention(orgId, serializeSyncRun),
    ]);

  const posted = new Set(
    posts.map((p) => `${p.teamId}|${toIsoDate(p.standupDate)}`)
  );
  const onLeaveUsers = new Set();
  const notSubmittedItems = [];
  const noMemberItems = [];
  const timeOrderItems = [];

  const teamsToday = teams.map((t) => {
    const date = today.get(t.id);
    // teamActive is false for soft-deleted memberships too: every soft delete
    // in this codebase clears isActive along with setting deletedAt.
    const members = (statusByTeam.get(t.id) || []).filter((m) => m.teamActive);
    const counted = t.isActive ? members : [];
    const onLeave = counted.filter((m) => m.onLeave);
    const expected = counted.filter((m) => !m.onLeave && m.workingToday);
    const isLateOf = (m) =>
      trendWindow.responses.get(responseKey(t.id, m.user.id, date));
    const submitted = expected.filter((m) => isLateOf(m) !== undefined);
    const notSubmitted = expected
      .filter((m) => isLateOf(m) === undefined)
      .map((m) => ({ userId: m.user.id, name: displayName(m.user) }));
    // A team with nobody on it is "not working" for a different reason, and
    // team_no_members already says so.
    const workingDay =
      members.length === 0 || members.some((m) => m.workingToday);

    for (const m of onLeave) onLeaveUsers.add(m.user.id);

    if (t.isActive) {
      const localTime = now.tz(t.timezone).format("HH:mm");
      if (workingDay && notSubmitted.length > 0 && localTime >= t.standupTime) {
        notSubmittedItems.push({
          type: "not_submitted",
          teamId: t.id,
          teamName: t.name,
          date,
          count: notSubmitted.length,
          names: notSubmitted.map((m) => m.name),
        });
      }
      if (members.length === 0) {
        noMemberItems.push({
          type: "team_no_members",
          teamId: t.id,
          teamName: t.name,
        });
      }
      if (t.standupTime >= t.postingTime) {
        timeOrderItems.push({
          type: "team_time_order",
          teamId: t.id,
          teamName: t.name,
          standupTime: t.standupTime,
          postingTime: t.postingTime,
        });
      }
    }

    return {
      teamId: t.id,
      teamName: t.name,
      timezone: t.timezone,
      date,
      standupTime: t.standupTime,
      postingTime: t.postingTime,
      isActive: t.isActive,
      workingDay,
      expected: expected.length,
      submitted: submitted.length,
      late: submitted.filter((m) => isLateOf(m)).length,
      onLeave: onLeave.length,
      notSubmitted,
      posted: posted.has(`${t.id}|${date}`),
    };
  });

  const sum = (field) => teamsToday.reduce((n, t) => n + t[field], 0);
  const todayTotals = {
    submitted: sum("submitted"),
    expected: sum("expected"),
    late: sum("late"),
    onLeave: onLeaveUsers.size,
  };

  return {
    teamCount,
    memberCount,
    pendingTeamCount,
    todayCompletionRate:
      percent(todayTotals.submitted, todayTotals.expected) ?? 0,
    today: todayTotals,
    trend: {
      completion7d: completion(trendWindow, 0, 6),
      completionPrev7d: completion(trendWindow, 7, 13),
    },
    teamsToday,
    attention: [
      ...(pendingTeamCount > 0
        ? [{ type: "pending_approvals", count: pendingTeamCount }]
        : []),
      ...notSubmittedItems,
      ...zohoItems,
      ...noMemberItems,
      ...timeOrderItems,
    ],
    blockers: blockerRows.map((r) => ({
      id: r.id,
      teamId: r.teamId,
      teamName: r.team.name,
      member: displayName(r.user),
      date: toIsoDate(r.standupDate),
      text: r.blockers,
      isLate: r.isLate,
    })),
    generatedAt: now.toISOString(),
  };
}

/**
 * Cross-org dashboard (super admin). The per-org trend runs one org at a time:
 * a handful of queries each, never all orgs at once against the pool.
 */
async function getGlobalStats() {
  const [
    orgs,
    teamCount,
    userCount,
    todayStandups,
    teamCounts,
    memberCounts,
    countedTeams,
    lastActivity,
  ] = await Promise.all([
    prisma.organization.findMany({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, settings: true },
    }),
    prisma.team.count({ where: { deletedAt: null } }),
    prisma.user.count(),
    // standupDate is a calendar day at UTC midnight, so "today" here is the
    // current UTC calendar day, whatever timezone the server runs in.
    prisma.standupResponse.count({
      where: { standupDate: dbDate(dayjs.utc().format(DAY)), deletedAt: null },
    }),
    prisma.team.groupBy({
      by: ["organizationId"],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.organizationMember.groupBy({
      by: ["organizationId"],
      where: { isActive: true },
      _count: { _all: true },
    }),
    prisma.team.findMany({
      where: { deletedAt: null, status: "ACTIVE", isActive: true },
      select: { id: true, organizationId: true, timezone: true },
    }),
    prisma.$queryRaw`
      SELECT t.organization_id AS "organizationId",
             MAX(r.submitted_at) AS "lastActivityAt"
      FROM standup_responses r
      JOIN teams t ON t.id = r.team_id
      WHERE r.deleted_at IS NULL
      GROUP BY 1
    `,
  ]);

  const countByOrg = (rows) =>
    new Map(rows.map((r) => [r.organizationId, r._count._all]));
  const teamCountByOrg = countByOrg(teamCounts);
  const memberCountByOrg = countByOrg(memberCounts);
  const lastActivityByOrg = new Map(
    lastActivity.map((r) => [r.organizationId, r.lastActivityAt])
  );

  const orgRows = [];
  for (const org of orgs) {
    const trendWindow = await loadTrendWindow(
      org,
      countedTeams.filter((t) => t.organizationId === org.id)
    );
    const last = lastActivityByOrg.get(org.id);
    orgRows.push({
      id: org.id,
      name: org.name,
      teamCount: teamCountByOrg.get(org.id) ?? 0,
      memberCount: memberCountByOrg.get(org.id) ?? 0,
      completion7d: completion(trendWindow, 0, 6),
      lastActivityAt: last ? dayjs(last).toISOString() : null,
    });
  }

  return {
    orgCount: orgs.length,
    teamCount,
    userCount,
    todayStandups,
    orgs: orgRows,
    generatedAt: dayjs().toISOString(),
  };
}

/**
 * One entry per UTC calendar day of the chart window (ending today), with how
 * many submissions were expected that day across the org's active teams.
 */
async function getCalendar(orgId, windowDays) {
  const endDay = dayjs.utc().format(DAY);
  const startDay = addDays(endDay, -(windowDays - 1));

  const [org, teams] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, settings: true },
    }),
    prisma.team.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        status: "ACTIVE",
        isActive: true,
      },
      select: { id: true },
    }),
  ]);
  const roster = await loadRoster(
    org || { id: orgId, settings: null },
    teams.map((t) => t.id),
    startDay,
    endDay
  );

  const calendar = [];
  for (let i = 0; i < windowDays; i++) {
    const day = addDays(startDay, i);
    const expected = roster.members.filter((m) =>
      isExpected(roster, m, day)
    ).length;
    calendar.push({
      day,
      expected,
      // isWorkDay is already false on a holiday.
      working:
        expected > 0 || roster.members.some((m) => isWorkDay(roster, m, day)),
      holiday: roster.holidays.get(day) ?? null,
    });
  }
  return calendar;
}

module.exports = { getOrgStats, getGlobalStats, getCalendar };

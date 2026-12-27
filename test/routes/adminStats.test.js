// Drives GET /api/admin/stats through the real router, the real
// adminStatsService and the real teamService, with Prisma mocked. Same harness
// as test/routes/adminStatsCharts.test.js.

jest.mock("@slack/web-api", () => ({
  WebClient: jest.fn().mockImplementation(() => ({
    conversations: { list: jest.fn() },
    oauth: { v2: { access: jest.fn() } },
    users: { identity: jest.fn() },
  })),
}));

jest.mock("../../src/config/prisma", () => ({
  sessions: { findUnique: jest.fn() },
  super_admins: { findUnique: jest.fn() },
  organization: { findUnique: jest.fn(), findMany: jest.fn() },
  organizationMember: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
  },
  team: { findMany: jest.fn(), count: jest.fn(), groupBy: jest.fn() },
  teamMember: { findMany: jest.fn() },
  user: { count: jest.fn() },
  leave: { findMany: jest.fn() },
  holiday: { findMany: jest.fn() },
  standupResponse: { findMany: jest.fn(), count: jest.fn() },
  standupPost: { findMany: jest.fn() },
  zohoCredential: { findUnique: jest.fn() },
  zohoSyncRun: { findFirst: jest.fn() },
  $queryRaw: jest.fn(),
}));

const prisma = require("../../src/config/prisma");
const { router } = require("../../src/routes/admin");
const adminStatsService = require("../../src/services/adminStatsService");

beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());
afterEach(() => jest.useRealTimers());

const ORG_ID = "org-1";

function callRoute(url) {
  return new Promise((resolve, reject) => {
    const req = {
      method: "GET",
      url,
      query: Object.fromEntries(
        new URLSearchParams(url.split("?")[1] || "").entries()
      ),
      cookies: { admin_session: "tok" },
      headers: {},
    };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode, body: payload });
      },
    };
    router.handle(req, res, (err) =>
      err ? reject(err) : resolve({ status: 404, body: null })
    );
  });
}

const day = (iso) => new Date(`${iso}T00:00:00.000Z`);

// Wednesday 2026-07-29, 05:00 UTC:
//   Alpha (Asia/Dhaka, UTC+6)            11:00 on Wed 2026-07-29
//   Beta  (America/Los_Angeles, UTC-7)   22:00 on Tue 2026-07-28, an org holiday
const NOW = new Date("2026-07-29T05:00:00.000Z");

const TEAMS = [
  {
    id: "t-alpha",
    name: "Alpha",
    timezone: "Asia/Dhaka",
    standupTime: "10:00",
    postingTime: "11:30",
    isActive: true,
  },
  {
    id: "t-beta",
    name: "Beta",
    timezone: "America/Los_Angeles",
    standupTime: "09:00",
    postingTime: "10:00",
    isActive: true,
  },
  // No members, and it posts before it asks.
  {
    id: "t-delta",
    name: "Delta",
    timezone: "UTC",
    standupTime: "12:00",
    postingTime: "11:00",
    isActive: true,
  },
  // Disabled: listed, but nobody is expected.
  {
    id: "t-gamma",
    name: "Gamma",
    timezone: "UTC",
    standupTime: "09:00",
    postingTime: "10:00",
    isActive: false,
  },
];

const user = (id, name, extra = {}) => ({
  id,
  slackUserId: `S-${id}`,
  name,
  username: null,
  workDays: null,
  ...extra,
});
const USERS = {
  u1: user("u1", "Alice"),
  u2: user("u2", "Bob"),
  u3: user("u3", "Cara"), // on leave 28 to 30 July
  u4: user("u4", "Dan", { workDays: [1, 2] }), // Monday and Tuesday only
  u5: user("u5", null, { username: "eve" }),
  u6: user("u6", "Gone"), // inactive membership
  u7: user("u7", "Finn"),
};
const member = (teamId, userId, isActive = true) => ({
  teamId,
  userId,
  isActive,
  role: "MEMBER",
  receiveNotifications: true,
  user: USERS[userId],
});
const MEMBERS = [
  member("t-alpha", "u1"),
  member("t-alpha", "u2"),
  member("t-alpha", "u3"),
  member("t-alpha", "u4"),
  member("t-alpha", "u5"),
  member("t-alpha", "u6", false),
  member("t-beta", "u1"),
  member("t-beta", "u7"),
  member("t-gamma", "u2"),
];

const response = (teamId, userId, iso, isLate = false) => ({
  teamId,
  userId,
  standupDate: day(iso),
  isLate,
});
const RESPONSES = [
  response("t-alpha", "u1", "2026-07-29"),
  response("t-alpha", "u2", "2026-07-29", true),
  response("t-alpha", "u4", "2026-07-29"), // Dan is not expected on a Wednesday
  response("t-alpha", "u1", "2026-07-27"),
  response("t-beta", "u7", "2026-07-27"),
  response("t-beta", "u7", "2026-07-28"), // on the holiday: not expected
  response("t-alpha", "u1", "2026-07-20"),
  response("t-alpha", "u1", "2026-07-21"),
];

const BLOCKERS = [
  {
    id: "r2",
    teamId: "t-alpha",
    standupDate: day("2026-07-29"),
    blockers: "Waiting on API keys",
    isLate: true,
    team: { name: "Alpha" },
    user: { name: null, username: "eve", slackUserId: "S-u5" },
  },
  {
    id: "r1",
    teamId: "t-beta",
    standupDate: day("2026-07-27"),
    blockers: "CI is red",
    isLate: false,
    team: { name: "Beta" },
    user: { name: "Finn", username: "finn", slackUserId: "S-u7" },
  },
];

const RAW_ERROR = "PrismaClientKnownRequestError: db.internal:5432 refused";

function asOrgAdmin() {
  prisma.super_admins.findUnique.mockResolvedValue(null);
  prisma.organizationMember.findFirst.mockResolvedValue({
    id: "m1",
    role: "ADMIN",
  });
}

function asSuperAdmin() {
  prisma.super_admins.findUnique.mockResolvedValue({ revoked_at: null });
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers().setSystemTime(NOW);

  prisma.sessions.findUnique.mockResolvedValue({
    users: { id: "admin", slackUserId: "UADMIN" },
    expires_at: new Date(NOW.getTime() + 86_400_000),
  });
  asOrgAdmin();

  prisma.organization.findUnique.mockResolvedValue({
    id: ORG_ID,
    settings: { defaultWorkDays: [1, 2, 3, 4, 5] },
  });
  prisma.team.findMany.mockResolvedValue(TEAMS);
  // teamCount (every non-deleted team), then pendingTeamCount.
  prisma.team.count.mockImplementation(({ where }) =>
    Promise.resolve(where.status === "PENDING" ? 2 : 6)
  );
  prisma.organizationMember.count.mockResolvedValue(7);
  prisma.organizationMember.findMany.mockResolvedValue([]);
  // teamService asks for every membership, the stats roster for active ones.
  prisma.teamMember.findMany.mockImplementation(({ where }) =>
    Promise.resolve(
      MEMBERS.filter(
        (m) =>
          where.teamId.in.includes(m.teamId) &&
          (where.isActive === undefined || m.isActive === where.isActive)
      )
    )
  );
  prisma.leave.findMany.mockResolvedValue([
    {
      userId: "u3",
      startDate: day("2026-07-28"),
      endDate: day("2026-07-30"),
    },
  ]);
  prisma.holiday.findMany.mockResolvedValue([
    { date: day("2026-07-28"), name: "Founders Day" },
  ]);
  prisma.standupResponse.findMany.mockImplementation(({ where }) =>
    Promise.resolve(where.hasBlockers ? BLOCKERS : RESPONSES)
  );
  prisma.standupPost.findMany.mockResolvedValue([
    { teamId: "t-beta", standupDate: day("2026-07-28") },
    { teamId: "t-alpha", standupDate: day("2026-07-28") }, // yesterday's post
  ]);
  prisma.zohoCredential.findUnique.mockResolvedValue({ id: "zc1" });
  prisma.zohoSyncRun.findFirst.mockImplementation(({ where }) =>
    Promise.resolve(
      where.syncType === "HOLIDAY"
        ? { status: "FAILED", recordsSynced: 0, error: RAW_ERROR }
        : {
            status: "SUCCESS",
            recordsSynced: 0,
            skippedUnmapped: 3,
            skippedInvalid: 0,
          }
    )
  );
});

describe("GET /stats?orgId= (org dashboard)", () => {
  it("returns the full contract shape", async () => {
    const { status, body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(
      [
        "attention",
        "blockers",
        "generatedAt",
        "memberCount",
        "pendingTeamCount",
        "teamCount",
        "teamsToday",
        "today",
        "todayCompletionRate",
        "trend",
      ].sort()
    );
    expect(body).toMatchObject({
      teamCount: 6,
      memberCount: 7,
      pendingTeamCount: 2,
      generatedAt: NOW.toISOString(),
    });
    expect(Object.keys(body.teamsToday[0]).sort()).toEqual(
      [
        "date",
        "expected",
        "isActive",
        "late",
        "notSubmitted",
        "onLeave",
        "posted",
        "postingTime",
        "standupTime",
        "submitted",
        "teamId",
        "teamName",
        "timezone",
        "workingDay",
      ].sort()
    );
  });

  it("counts expected, submitted, late and on leave for each team's own today", async () => {
    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);
    const [alpha, beta, delta, gamma] = body.teamsToday;

    // Alice and Bob submitted (Bob late), Eve has not. Cara is on leave, Dan
    // does not work Wednesdays (his response does not count), u6 is inactive.
    expect(alpha).toEqual({
      teamId: "t-alpha",
      teamName: "Alpha",
      timezone: "Asia/Dhaka",
      date: "2026-07-29",
      standupTime: "10:00",
      postingTime: "11:30",
      isActive: true,
      workingDay: true,
      expected: 3,
      submitted: 2,
      late: 1,
      onLeave: 1,
      notSubmitted: [{ userId: "u5", name: "eve" }],
      posted: false,
    });

    // Still Tuesday in Los Angeles, and Tuesday is the org holiday: nobody is
    // expected even though Finn submitted.
    expect(beta).toMatchObject({
      date: "2026-07-28",
      workingDay: false,
      expected: 0,
      submitted: 0,
      late: 0,
      notSubmitted: [],
      posted: true,
    });

    expect(delta).toMatchObject({ expected: 0, workingDay: true });
    expect(gamma).toMatchObject({
      isActive: false,
      expected: 0,
      submitted: 0,
      notSubmitted: [],
    });
  });

  it("totals today across teams and derives the completion rate from them", async () => {
    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(body.today).toEqual({
      submitted: 2,
      expected: 3,
      late: 1,
      onLeave: 1,
    });
    expect(body.todayCompletionRate).toBe(67);
  });

  it("returns 0, not null, as today's rate when nobody is expected", async () => {
    prisma.team.findMany.mockResolvedValue([]);

    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(body.todayCompletionRate).toBe(0);
    expect(body.teamsToday).toEqual([]);
    expect(body.trend).toEqual({ completion7d: null, completionPrev7d: null });
  });

  // Last 7 days, per team, ending on that team's today:
  //   Alpha 23 to 29 July: working days 23, 24, 27, 29 (28 is the holiday).
  //     Alice 4 + Bob 4 + Eve 4 + Cara 3 (leave from the 28th) + Dan 1 (Mon) = 16
  //   Beta 22 to 28 July: working days 22, 23, 24, 27. Alice 4 + Finn 4 = 8
  //   Received from expected members: Alpha 27th and 29th (x2), Beta 27th = 4
  // Previous 7 days: Alpha 16 to 22 July (5 working days): 4 x 5 + Dan 2 = 22,
  //   Beta 15 to 21 July (5 working days): 10. Received: Alice on the 20th, 21st.
  it("computes the 7 day trend against leave, work days and holidays", async () => {
    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(body.trend).toEqual({
      completion7d: Math.round((100 * 4) / 24),
      completionPrev7d: Math.round((100 * 2) / 32),
    });
  });

  it("lists attention items in contract order, only the true ones", async () => {
    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(body.attention).toEqual([
      { type: "pending_approvals", count: 2 },
      {
        type: "not_submitted",
        teamId: "t-alpha",
        teamName: "Alpha",
        date: "2026-07-29",
        count: 1,
        names: ["eve"],
      },
      {
        type: "zoho_sync",
        syncType: "HOLIDAY",
        status: "FAILED",
        message: "The last holiday sync failed.",
      },
      {
        type: "zoho_sync",
        syncType: "LEAVE",
        status: "WARNING",
        message: expect.stringContaining("unmapped employee"),
      },
      { type: "team_no_members", teamId: "t-delta", teamName: "Delta" },
      {
        type: "team_time_order",
        teamId: "t-delta",
        teamName: "Delta",
        standupTime: "12:00",
        postingTime: "11:00",
      },
    ]);
  });

  it("holds back not_submitted until the team's standup time has passed", async () => {
    // 03:59 UTC is 09:59 in Dhaka, one minute before Alpha's 10:00 standup.
    jest.setSystemTime(new Date("2026-07-29T03:59:00.000Z"));
    const before = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(before.body.attention.map((a) => a.type)).not.toContain(
      "not_submitted"
    );
    // The team row still reports who is outstanding.
    expect(before.body.teamsToday[0].notSubmitted).toHaveLength(1);

    jest.setSystemTime(new Date("2026-07-29T04:00:00.000Z"));
    const at = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(at.body.attention.map((a) => a.type)).toContain("not_submitted");
  });

  it("never sends the raw Zoho run error", async () => {
    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(JSON.stringify(body)).not.toContain("PrismaClient");
    expect(JSON.stringify(body)).not.toContain("db.internal");
  });

  it("omits zoho_sync when the org has no Zoho credential", async () => {
    prisma.zohoCredential.findUnique.mockResolvedValue(null);

    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(body.attention.map((a) => a.type)).not.toContain("zoho_sync");
    expect(prisma.zohoSyncRun.findFirst).not.toHaveBeenCalled();
  });

  it("returns recent blockers, capped at 20 and scoped to live teams", async () => {
    const { body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(body.blockers).toEqual([
      {
        id: "r2",
        teamId: "t-alpha",
        teamName: "Alpha",
        member: "eve",
        date: "2026-07-29",
        text: "Waiting on API keys",
        isLate: true,
      },
      {
        id: "r1",
        teamId: "t-beta",
        teamName: "Beta",
        member: "Finn",
        date: "2026-07-27",
        text: "CI is red",
        isLate: false,
      },
    ]);
    const query = prisma.standupResponse.findMany.mock.calls
      .map(([args]) => args)
      .find((args) => args.where.hasBlockers);
    expect(query.take).toBe(20);
    expect(query.where).toMatchObject({
      deletedAt: null,
      team: { organizationId: ORG_ID, deletedAt: null },
      standupDate: { gte: day("2026-07-23") },
    });
  });

  it("returns 403 for an org the caller does not administer", async () => {
    prisma.organizationMember.findFirst.mockResolvedValue(null);

    const { status } = await callRoute("/stats?orgId=other-org");

    expect(status).toBe(403);
    expect(prisma.team.findMany).not.toHaveBeenCalled();
  });

  it("returns 400 to a non super admin without an orgId", async () => {
    const { status, body } = await callRoute("/stats");

    expect(status).toBe(400);
    expect(body).toEqual({ error: "orgId is required" });
    expect(prisma.organization.findMany).not.toHaveBeenCalled();
  });

  it("lets a super admin read any org", async () => {
    asSuperAdmin();
    prisma.organizationMember.findFirst.mockResolvedValue(null);

    const { status, body } = await callRoute(`/stats?orgId=${ORG_ID}`);

    expect(status).toBe(200);
    expect(body.teamsToday).toHaveLength(4);
  });
});

describe("GET /stats (super admin, no orgId)", () => {
  beforeEach(() => {
    asSuperAdmin();
    prisma.organization.findMany.mockResolvedValue([
      {
        id: ORG_ID,
        name: "Acme",
        settings: { defaultWorkDays: [1, 2, 3, 4, 5] },
      },
      { id: "org-2", name: "Empty Co", settings: {} },
    ]);
    prisma.team.count.mockResolvedValue(6);
    prisma.user.count.mockResolvedValue(40);
    prisma.standupResponse.count.mockResolvedValue(9);
    prisma.team.groupBy.mockResolvedValue([
      { organizationId: ORG_ID, _count: { _all: 6 } },
    ]);
    prisma.organizationMember.groupBy.mockResolvedValue([
      { organizationId: ORG_ID, _count: { _all: 7 } },
    ]);
    prisma.team.findMany.mockResolvedValue(
      TEAMS.filter((t) => t.isActive).map((t) => ({
        id: t.id,
        organizationId: ORG_ID,
        timezone: t.timezone,
      }))
    );
    prisma.$queryRaw.mockResolvedValue([
      {
        organizationId: ORG_ID,
        lastActivityAt: new Date("2026-07-29T04:10:00.000Z"),
      },
    ]);
  });

  it("keeps the global counts and adds one row per org", async () => {
    const { status, body } = await callRoute("/stats");

    expect(status).toBe(200);
    expect(body).toEqual({
      orgCount: 2,
      teamCount: 6,
      userCount: 40,
      todayStandups: 9,
      orgs: [
        {
          id: ORG_ID,
          name: "Acme",
          teamCount: 6,
          memberCount: 7,
          completion7d: Math.round((100 * 4) / 24),
          lastActivityAt: "2026-07-29T04:10:00.000Z",
        },
        {
          id: "org-2",
          name: "Empty Co",
          teamCount: 0,
          memberCount: 0,
          completion7d: null,
          lastActivityAt: null,
        },
      ],
      generatedAt: NOW.toISOString(),
    });
  });

  // standupDate is a calendar day at UTC midnight. At 20:00 UTC a server in
  // Dhaka is already on the 30th locally; the count must still ask for the 29th.
  it("counts today's standups by the UTC calendar day", async () => {
    jest.setSystemTime(new Date("2026-07-29T20:00:00.000Z"));

    await callRoute("/stats");

    expect(prisma.standupResponse.count).toHaveBeenCalledWith({
      where: { standupDate: day("2026-07-29"), deletedAt: null },
    });
  });
});

describe("adminStatsService.getCalendar", () => {
  beforeEach(() => {
    prisma.team.findMany.mockResolvedValue([{ id: "t-alpha" }]);
    prisma.teamMember.findMany.mockResolvedValue([
      member("t-alpha", "u1"),
      member("t-alpha", "u4"),
    ]);
    prisma.leave.findMany.mockResolvedValue([
      {
        userId: "u1",
        startDate: day("2026-07-24"),
        endDate: day("2026-07-24"),
      },
    ]);
  });

  it("returns one entry per day, with expected, working and holiday", async () => {
    const calendar = await adminStatsService.getCalendar(ORG_ID, 7);

    expect(calendar).toEqual([
      // Thursday: Alice only (Dan works Monday and Tuesday).
      { day: "2026-07-23", expected: 1, working: true, holiday: null },
      // Friday: Alice is on leave, but it is still a work day.
      { day: "2026-07-24", expected: 0, working: true, holiday: null },
      { day: "2026-07-25", expected: 0, working: false, holiday: null },
      { day: "2026-07-26", expected: 0, working: false, holiday: null },
      { day: "2026-07-27", expected: 2, working: true, holiday: null },
      {
        day: "2026-07-28",
        expected: 0,
        working: false,
        holiday: "Founders Day",
      },
      { day: "2026-07-29", expected: 1, working: true, holiday: null },
    ]);
  });

  it("only counts active members of live, active teams, and ignores soft-deleted leave and holidays", async () => {
    await adminStatsService.getCalendar(ORG_ID, 7);

    expect(prisma.team.findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG_ID,
      deletedAt: null,
      status: "ACTIVE",
      isActive: true,
    });
    expect(prisma.teamMember.findMany.mock.calls[0][0].where).toEqual({
      teamId: { in: ["t-alpha"] },
      isActive: true,
      deletedAt: null,
    });
    expect(prisma.leave.findMany.mock.calls[0][0].where).toMatchObject({
      deletedAt: null,
      startDate: { lte: day("2026-07-29") },
      endDate: { gte: day("2026-07-23") },
    });
    expect(prisma.holiday.findMany.mock.calls[0][0].where).toEqual({
      organization_id: ORG_ID,
      deletedAt: null,
      date: { gte: day("2026-07-23"), lte: day("2026-07-29") },
    });
  });
});

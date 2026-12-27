// The self-service /my/* routes and the member standup history, driven through
// the real router (same harness as test/routes/adminStatsCharts.test.js).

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
  organizationMember: { findFirst: jest.fn(), findUnique: jest.fn() },
  teamMember: { findMany: jest.fn() },
  leave: { findMany: jest.fn() },
  standupResponse: { findMany: jest.fn() },
}));

const prisma = require("../../src/config/prisma");
const { router } = require("../../src/routes/admin");

beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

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

const response = {
  id: "r-1",
  team: { id: "team-1", name: "Platform" },
  standupDate: new Date("2026-12-24T00:00:00.000Z"),
  yesterdayTasks: "Shipped",
  todayTasks: "Review",
  blockers: null,
  hasBlockers: false,
  isLate: true,
  submittedAt: new Date("2026-12-24T05:00:00.000Z"),
};

beforeEach(() => {
  jest.clearAllMocks();
  // A signed-in plain member: no super-admin row, no OWNER/ADMIN membership.
  prisma.sessions.findUnique.mockResolvedValue({
    users: { id: "user-1", slackUserId: "U1" },
    expires_at: new Date(Date.now() + 60_000),
  });
  prisma.super_admins.findUnique.mockResolvedValue(null);
  prisma.organizationMember.findFirst.mockResolvedValue(null);
  prisma.standupResponse.findMany.mockResolvedValue([response]);
});

describe("GET /my/standups", () => {
  it("returns the caller's own responses without any admin role", async () => {
    const { status, body } = await callRoute("/my/standups");

    expect(status).toBe(200);
    expect(body).toEqual([
      {
        id: "r-1",
        teamId: "team-1",
        teamName: "Platform",
        standupDate: response.standupDate,
        yesterdayTasks: "Shipped",
        todayTasks: "Review",
        blockers: null,
        hasBlockers: false,
        isLate: true,
        submittedAt: response.submittedAt,
      },
    ]);
    const { where } = prisma.standupResponse.findMany.mock.calls[0][0];
    expect(where.userId).toBe("user-1");
    expect(where.deletedAt).toBeNull();
    // No endDate: open-ended, so today's standup is never cut off by UTC.
    expect(where.standupDate.lte).toBeUndefined();
  });

  it("applies startDate and endDate as UTC calendar days", async () => {
    await callRoute("/my/standups?startDate=2026-12-01&endDate=2026-12-15");

    const { where } = prisma.standupResponse.findMany.mock.calls[0][0];
    expect(where.standupDate).toEqual({
      gte: new Date("2026-12-01T00:00:00.000Z"),
      lte: new Date("2026-12-15T00:00:00.000Z"),
    });
  });
});

describe("GET /my/teams and /my/leaves", () => {
  it("scope both to the caller", async () => {
    prisma.teamMember.findMany.mockResolvedValue([]);
    prisma.leave.findMany.mockResolvedValue([]);

    expect((await callRoute("/my/teams")).status).toBe(200);
    expect((await callRoute("/my/leaves")).status).toBe(200);
    expect(prisma.teamMember.findMany.mock.calls[0][0].where.userId).toBe(
      "user-1"
    );
    expect(prisma.leave.findMany.mock.calls[0][0].where.userId).toBe("user-1");
  });
});

describe("GET /members/:id/standups", () => {
  beforeEach(() => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: "om-2",
      userId: "user-2",
      organizationId: "org-1",
    });
  });

  it("returns 403 to a plain member", async () => {
    const { status } = await callRoute("/members/om-2/standups");

    expect(status).toBe(403);
    expect(prisma.standupResponse.findMany).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown member", async () => {
    prisma.organizationMember.findUnique.mockResolvedValue(null);

    expect((await callRoute("/members/nope/standups")).status).toBe(404);
  });

  it("gives an org admin that member's responses within the org only", async () => {
    prisma.organizationMember.findFirst.mockResolvedValue({ role: "ADMIN" });

    const { status, body } = await callRoute("/members/om-2/standups");

    expect(status).toBe(200);
    expect(body).toHaveLength(1);
    const { where } = prisma.standupResponse.findMany.mock.calls[0][0];
    expect(where.userId).toBe("user-2");
    expect(where.team).toEqual({ organizationId: "org-1" });
  });

  it("lets a super admin through", async () => {
    prisma.super_admins.findUnique.mockResolvedValue({ revoked_at: null });

    expect((await callRoute("/members/om-2/standups")).status).toBe(200);
  });
});

jest.mock("../../src/config/prisma", () => ({}));

const {
  audienceWhere,
  parseArgs,
  pickEntry,
} = require("../../scripts/sendReleaseNoteDm");

describe("audienceWhere", () => {
  const now = new Date("2026-12-27T00:00:00Z");

  it("all: every user that is not deleted", () => {
    expect(audienceWhere("all", now)).toEqual({ deletedAt: null });
  });

  it("active: an active membership of an active, approved team", () => {
    expect(audienceWhere("active", now)).toEqual({
      deletedAt: null,
      teams: {
        some: {
          isActive: true,
          deletedAt: null,
          team: { isActive: true, deletedAt: null, status: "ACTIVE" },
        },
      },
    });
  });

  it("mcp: a live OAuth grant or a live personal token", () => {
    expect(audienceWhere("mcp", now)).toEqual({
      deletedAt: null,
      OR: [
        {
          oauth_tokens: {
            some: { revoked_at: null, refresh_token_expires_at: { gt: now } },
          },
        },
        { mcp_tokens: { some: { revoked_at: null, expires_at: { gt: now } } } },
      ],
    });
  });

  it("rejects an unknown audience", () => {
    expect(() => audienceWhere("everyone")).toThrow(/active, mcp, all/);
  });
});

describe("parseArgs", () => {
  it("reads the audience and flags in any order", () => {
    expect(
      parseArgs(["--dry-run", "mcp", "--version", "1.18.5", "-y"])
    ).toEqual({ audience: "mcp", version: "1.18.5", dryRun: true, yes: true });
  });

  it("leaves the audience empty so the script can ask", () => {
    expect(parseArgs([]).audience).toBeNull();
  });

  it("rejects an unknown flag or a second audience", () => {
    expect(() => parseArgs(["--force"])).toThrow(/--force/);
    expect(() => parseArgs(["mcp", "all"])).toThrow(/all/);
  });
});

describe("pickEntry", () => {
  const versions = [
    { version: "1.18.5", isLatest: true },
    { version: "1.18.4", isLatest: false },
  ];

  it("defaults to the latest entry", () => {
    expect(pickEntry(versions, null).version).toBe("1.18.5");
  });

  it("finds a named version, with or without the v prefix", () => {
    expect(pickEntry(versions, "v1.18.4").version).toBe("1.18.4");
  });

  it("fails for a version with no user-facing entry", () => {
    expect(() => pickEntry(versions, "1.18.6")).toThrow(/1\.18\.6/);
  });
});

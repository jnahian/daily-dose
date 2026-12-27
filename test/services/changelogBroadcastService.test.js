// Mutable mock for the changelog JSON the service reads.
const mockChangelog = { versions: [] };
jest.mock("../../web/src/data/changelog.json", () => mockChangelog);

jest.mock("../../src/config/prisma", () => ({
  organization: { findMany: jest.fn(), update: jest.fn() },
  user: {
    findMany: jest.fn(),
    count: jest.fn(),
    updateMany: jest.fn(),
    update: jest.fn(),
  },
}));
jest.mock("../../src/utils/logger", () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const prisma = require("../../src/config/prisma");
const service = require("../../src/services/changelogBroadcastService");

function makeClient() {
  return { chat: { postMessage: jest.fn().mockResolvedValue({ ok: true }) } };
}

beforeEach(() => {
  jest.clearAllMocks();
  // No users by default, so the org-channel cases stay about org channels.
  prisma.user.findMany.mockResolvedValue([]);
  prisma.user.count.mockResolvedValue(0);
  prisma.user.updateMany.mockResolvedValue({ count: 0 });
  prisma.user.update.mockResolvedValue({});
  // Make the 1.2s inter-post sleep instant.
  jest.spyOn(global, "setTimeout").mockImplementation((fn) => {
    fn();
    return 0;
  });
  mockChangelog.versions = [
    {
      version: "1.16.0",
      date: "2026-06-22",
      isLatest: true,
      changes: [{ type: "added", title: "T", items: ["i"] }],
    },
    { version: "1.15.0", date: "2026-06-17", isLatest: false, changes: [] },
  ];
});

afterEach(() => jest.restoreAllMocks());

describe("getLatestEntry / getLatestVersion", () => {
  it("returns the isLatest entry and its version", () => {
    expect(service.getLatestEntry().version).toBe("1.16.0");
    expect(service.getLatestVersion()).toBe("1.16.0");
  });
});

describe("broadcastOnDeploy", () => {
  it("seeds a null-marker org silently (no post, marker set)", async () => {
    const client = makeClient();
    prisma.organization.findMany.mockResolvedValue([
      {
        id: "o1",
        name: "Org1",
        botChannelId: "C1",
        lastBroadcastVersion: null,
      },
    ]);
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(client.chat.postMessage).not.toHaveBeenCalled();
    expect(prisma.organization.update).toHaveBeenCalledWith({
      where: { id: "o1" },
      data: { lastBroadcastVersion: "1.16.0" },
    });
  });

  it("posts to an org on an older version, then updates its marker", async () => {
    const client = makeClient();
    prisma.organization.findMany.mockResolvedValue([
      {
        id: "o2",
        name: "Org2",
        botChannelId: "C2",
        lastBroadcastVersion: "1.15.0",
      },
    ]);
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(client.chat.postMessage).toHaveBeenCalledTimes(1);
    expect(client.chat.postMessage.mock.calls[0][0]).toMatchObject({
      channel: "C2",
      text: "What's new in Daily Dose v1.16.0",
      blocks: expect.any(Array),
    });
    expect(prisma.organization.update).toHaveBeenCalledWith({
      where: { id: "o2" },
      data: { lastBroadcastVersion: "1.16.0" },
    });
  });

  it("skips an org already on the latest version", async () => {
    const client = makeClient();
    prisma.organization.findMany.mockResolvedValue([
      {
        id: "o3",
        name: "Org3",
        botChannelId: "C3",
        lastBroadcastVersion: "1.16.0",
      },
    ]);
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(client.chat.postMessage).not.toHaveBeenCalled();
    expect(prisma.organization.update).not.toHaveBeenCalled();
  });

  it("does NOT update the marker when posting fails (retry next boot)", async () => {
    const client = makeClient();
    client.chat.postMessage.mockRejectedValue({
      data: { error: "channel_not_found" },
    });
    prisma.organization.findMany.mockResolvedValue([
      {
        id: "o4",
        name: "Org4",
        botChannelId: "C4",
        lastBroadcastVersion: "1.15.0",
      },
    ]);
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(prisma.organization.update).not.toHaveBeenCalled();
  });

  it("does not throw when the post succeeds but the marker write fails", async () => {
    const client = makeClient();
    prisma.organization.findMany.mockResolvedValue([
      {
        id: "o7",
        name: "Org7",
        botChannelId: "C7",
        lastBroadcastVersion: "1.15.0",
      },
    ]);
    prisma.organization.update.mockRejectedValue(new Error("db blip"));
    await expect(
      service.broadcastOnDeploy(client, { mode: "live" })
    ).resolves.toBeUndefined();
    expect(client.chat.postMessage).toHaveBeenCalledTimes(1);
    expect(prisma.organization.update).toHaveBeenCalledTimes(1);
  });

  it("mode=dry posts nothing and updates nothing", async () => {
    const client = makeClient();
    prisma.organization.findMany.mockResolvedValue([
      {
        id: "o5",
        name: "Org5",
        botChannelId: "C5",
        lastBroadcastVersion: "1.15.0",
      },
      {
        id: "o6",
        name: "Org6",
        botChannelId: "C6",
        lastBroadcastVersion: null,
      },
    ]);
    await service.broadcastOnDeploy(client, { mode: "dry" });
    expect(client.chat.postMessage).not.toHaveBeenCalled();
    expect(prisma.organization.update).not.toHaveBeenCalled();
  });

  it("mode=off is a no-op (never queries orgs)", async () => {
    const client = makeClient();
    await service.broadcastOnDeploy(client, { mode: "off" });
    expect(prisma.organization.findMany).not.toHaveBeenCalled();
  });

  it("no-ops when there is no changelog entry", async () => {
    const client = makeClient();
    mockChangelog.versions = [];
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(prisma.organization.findMany).not.toHaveBeenCalled();
  });
});

describe("broadcastOnDeploy: user DMs", () => {
  beforeEach(() => prisma.organization.findMany.mockResolvedValue([]));

  it("DMs users on an older version, then marks each one", async () => {
    const client = makeClient();
    prisma.user.findMany.mockResolvedValue([
      { id: "u1", slackUserId: "U1" },
      { id: "u2", slackUserId: "U2" },
    ]);
    await service.broadcastOnDeploy(client, { mode: "live" });

    expect(prisma.user.findMany.mock.calls[0][0].where).toEqual({
      deletedAt: null,
      lastReleaseNoteVersion: { not: null },
      NOT: { lastReleaseNoteVersion: "1.16.0" },
    });
    const posts = client.chat.postMessage.mock.calls.map((c) => c[0]);
    expect(posts.map((p) => p.channel)).toEqual(["U1", "U2"]);
    expect(posts[0].blocks.length).toBeGreaterThan(0);
    expect(prisma.user.update).toHaveBeenCalledTimes(2);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { lastReleaseNoteVersion: "1.16.0" },
    });
  });

  it("seeds never-seen users silently (marker set, no DM)", async () => {
    const client = makeClient();
    prisma.user.updateMany.mockResolvedValue({ count: 3 });
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { deletedAt: null, lastReleaseNoteVersion: null },
      data: { lastReleaseNoteVersion: "1.16.0" },
    });
    expect(client.chat.postMessage).not.toHaveBeenCalled();
  });

  it("marks a user Slack refuses, so the DM is not retried every boot", async () => {
    const client = makeClient();
    client.chat.postMessage.mockRejectedValue({
      data: { error: "account_inactive" },
    });
    prisma.user.findMany.mockResolvedValue([{ id: "u1", slackUserId: "U1" }]);
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
  });

  it("leaves the marker on a transport error and carries on with the next user", async () => {
    const client = makeClient();
    client.chat.postMessage
      .mockRejectedValueOnce(new Error("ETIMEDOUT"))
      .mockResolvedValueOnce({ ok: true });
    prisma.user.findMany.mockResolvedValue([
      { id: "u1", slackUserId: "U1" },
      { id: "u2", slackUserId: "U2" },
    ]);
    await service.broadcastOnDeploy(client, { mode: "live" });
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.user.update.mock.calls[0][0].where).toEqual({ id: "u2" });
  });

  it("mode=dry DMs nothing and writes nothing", async () => {
    const client = makeClient();
    prisma.user.findMany.mockResolvedValue([{ id: "u1", slackUserId: "U1" }]);
    await service.broadcastOnDeploy(client, { mode: "dry" });
    expect(client.chat.postMessage).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("mode=off never queries users", async () => {
    await service.broadcastOnDeploy(makeClient(), { mode: "off" });
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});

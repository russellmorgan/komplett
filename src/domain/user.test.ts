import { describe, expect, it } from "vitest";
import { accountabilityIds, inboxList, initialUser } from "./user";

describe("initialUser", () => {
  it("fills defaults: 25/5, sound on, no partner, no accountability task", () => {
    expect(initialUser({ displayName: "Russell", email: "r@example.com" })).toEqual({
      displayName: "Russell",
      email: "r@example.com",
      photoURL: null,
      partnerId: null,
      accountabilityTaskIds: [],
      settings: { focusMinutes: 25, breakMinutes: 5, soundEnabled: true },
    });
  });

  it("falls back to the email's local part when there is no display name", () => {
    expect(initialUser({ displayName: null, email: "r@example.com" }).displayName).toBe("r");
  });
});

describe("accountabilityIds", () => {
  const user = initialUser({ displayName: "R", email: "r@example.com" });
  it("carries over the single task picked before the list existed", () => {
    const old = { ...user, accountabilityTaskIds: undefined, accountabilityTaskId: "t1" };
    expect(accountabilityIds(old)).toEqual(["t1"]);
  });
  it("ignores the legacy pick once there is a list", () => {
    expect(accountabilityIds({ ...user, accountabilityTaskId: "t1" })).toEqual([]);
  });
});

describe("inboxList", () => {
  it("is an undeletable, top-level list owned by the user", () => {
    expect(inboxList("uid-1")).toEqual({
      ownerId: "uid-1",
      folderId: null,
      name: "Inbox",
      color: "slate",
      sortOrder: 0,
      isInbox: true,
    });
  });
});

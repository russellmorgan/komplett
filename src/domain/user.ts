import type { ListColor } from "./lists";

// Pure shapes for the documents created on first sign-in. No React, no Firebase.

export type ChimeId = "bell" | "woodblock" | "glass" | "pulse" | "soft" | "lawOrder";

export type StartView = "timer" | "tasks" | "lists";

export type NewTaskPosition = "start" | "end";

export type Settings = {
  focusMinutes: number;
  breakMinutes: number;
  soundEnabled: boolean;
  chime?: ChimeId; // absent on users created before chimes existed; means "bell"
  startView?: StartView; // absent means "tasks"
  newTaskPosition?: NewTaskPosition; // where a new task lands in a list; absent means "end"
};

export type User = {
  displayName: string;
  email: string;
  photoURL: string | null;
  partnerId: string | null;
  accountabilityTaskIds?: string[]; // tasks shared with the partner
  accountabilityTaskId?: string | null; // legacy single pick, read until the list is written
  settings: Settings;
  breakoutBest?: number; // break-time game high score; absent until the first game ends
};

export type List = {
  ownerId: string;
  folderId: string | null;
  name: string;
  description?: string; // absent on lists made before descriptions existed
  color: ListColor; // palette token name, or custom #rrggbb
  sortOrder: number;
  isInbox: boolean;
};

export function initialUser(profile: {
  displayName: string | null;
  email: string;
  photoURL?: string | null;
}): User {
  return {
    displayName: profile.displayName || profile.email.split("@")[0] || profile.email,
    email: profile.email,
    photoURL: profile.photoURL ?? null,
    partnerId: null,
    accountabilityTaskIds: [],
    settings: { focusMinutes: 25, breakMinutes: 5, soundEnabled: true },
  };
}

export function accountabilityIds(user: User | undefined): string[] {
  if (user?.accountabilityTaskIds) return user.accountabilityTaskIds;
  return user?.accountabilityTaskId ? [user.accountabilityTaskId] : [];
}

export function inboxListId(uid: string) {
  return `${uid}-inbox`;
}

export function inboxList(ownerId: string): List {
  return { ownerId, folderId: null, name: "Inbox", color: "slate", sortOrder: 0, isInbox: true };
}

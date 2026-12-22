// A shared task is a projection of an accountability task that the partner reads. Pure.

import { type Task, timesLeft } from "./tasks";

// The picker set. firestore.rules doesn't check it per reaction (see sharedTasks.onlyReactions).
export const REACTION_EMOJI = ["👏", "🔥", "🎉", "💪", "❤️", "🙌", "⭐", "🚀"] as const;

export type Reaction = { emoji: string; byUserId: string; at: number };

export type SharedTask = {
  taskId: string;
  title: string;
  dueDate: string | null;
  completedAt: number | null;
  timesLeft?: number; // checks still needed; absent on old docs, means 1
  reactions: Reaction[];
  addedAt: number; // keeps the list in the order tasks were shared
  updatedAt: number;
};

// Reactions belong to one completion: they survive edits to the same completed task and are
// cleared when the same task is completed again.
export function projectSharedTask(task: Task, prev: SharedTask | null, now: number): SharedTask {
  return {
    taskId: task.id,
    title: task.title,
    dueDate: task.dueDate,
    completedAt: task.completedAt,
    timesLeft: timesLeft(task),
    reactions:
      prev?.taskId === task.id && prev.completedAt === task.completedAt ? prev.reactions : [],
    addedAt: prev?.addedAt ?? now,
    updatedAt: now,
  };
}

// Whether the stored doc needs rewriting; updatedAt is bookkeeping, not content.
export function sharedTaskChanged(stored: SharedTask | null, next: SharedTask): boolean {
  if (!stored) return true;
  return (
    stored.taskId !== next.taskId ||
    stored.title !== next.title ||
    stored.dueDate !== next.dueDate ||
    stored.completedAt !== next.completedAt ||
    stored.timesLeft !== next.timesLeft
  );
}

// A user may leave any number of reactions; each is identified by who left it and when.
export function addReaction(
  reactions: Reaction[],
  byUserId: string,
  emoji: string,
  at: number,
): Reaction[] {
  return [...reactions, { emoji, byUserId, at }];
}

export function removeReaction(reactions: Reaction[], byUserId: string, at: number): Reaction[] {
  return reactions.filter((r) => !(r.byUserId === byUserId && r.at === at));
}

import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import {
  addReaction,
  projectSharedTask,
  removeReaction,
  type SharedTask,
  sharedTaskChanged,
} from "../domain/shared";
import type { Task } from "../domain/tasks";
import { accountabilityIds, type User } from "../domain/user";
import { db } from "./firebase";
import { notify } from "./timer";
import { useUserDoc } from "./user";

const sharedDoc = (uid: string, taskId: string) => doc(db, "sharedTasks", uid, "tasks", taskId);

// Live view of one user's shared tasks, oldest first. undefined while loading, empty when there
// are none (or the rules refuse: a partner who hasn't picked you back reads as empty).
export function useSharedTasks(uid: string | null): SharedTask[] | undefined {
  const [shared, setShared] = useState<SharedTask[] | undefined>(undefined);
  useEffect(() => {
    if (!uid) return setShared([]);
    setShared(undefined);
    // Picking a partner applies locally before the server has it, so the first read of their
    // shared tasks can be denied by the partnerId rule; retry once the write has landed.
    let stop = () => {};
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const subscribe = () => {
      stop = onSnapshot(
        collection(db, "sharedTasks", uid, "tasks"),
        (snap) =>
          setShared(
            snap.docs.map((d) => d.data() as SharedTask).sort((a, b) => a.addedAt - b.addedAt),
          ),
        () => {
          setShared([]);
          if (attempts++ < 3) retry = setTimeout(subscribe, 1500);
        },
      );
    };
    subscribe();
    return () => {
      stop();
      clearTimeout(retry);
    };
  }, [uid]);
  return shared;
}

// Keeps sharedTasks/{uid}/tasks matching the accountability tasks. Runs app-wide so every edit,
// completion and repeat advance is reflected; compares against the live docs so it converges
// without looping. A deleted task leaves its last projection in place until unshared.
export function useSharedTaskSync(uid: string, user: User | undefined, tasks: Task[]) {
  const stored = useSharedTasks(uid);
  useEffect(() => {
    if (stored === undefined) return;
    for (const id of accountabilityIds(user)) {
      const task = tasks.find((t) => t.id === id);
      if (!task) continue;
      const prev = stored.find((s) => s.taskId === id) ?? null;
      const next = projectSharedTask(task, prev, Date.now());
      if (sharedTaskChanged(prev, next)) setDoc(sharedDoc(uid, id), next);
    }
  }, [uid, user, tasks, stored]);
}

// The user doc is written before the shared docs are deleted, so the sync can't recreate them.
function setAccountabilityIds(uid: string, ids: string[], drop: string[]) {
  updateDoc(doc(db, "users", uid), {
    accountabilityTaskIds: ids,
    accountabilityTaskId: null,
  }).catch(console.error);
  for (const id of drop) deleteDoc(sharedDoc(uid, id)).catch(console.error);
}

// Adds a task to the accountability list. Already-finished ones make way for it.
export function shareTask(
  uid: string,
  user: User | undefined,
  shared: SharedTask[],
  taskId: string,
) {
  const done = shared.filter((s) => s.completedAt !== null && s.taskId !== taskId);
  const drop = done.map((s) => s.taskId);
  const kept = accountabilityIds(user).filter((id) => id !== taskId && !drop.includes(id));
  setAccountabilityIds(uid, [...kept, taskId], drop);
}

export function unshareTask(uid: string, user: User | undefined, taskId: string) {
  setAccountabilityIds(
    uid,
    accountabilityIds(user).filter((id) => id !== taskId),
    [taskId],
  );
}

// Notifies (and chimes) when your partner completes a shared task. Only completions from the
// last minute count, so opening the app on an already-done task stays quiet.
// ponytail: reloading within that minute alerts again; persist the last alert if that annoys.
export function usePartnerDoneAlert(uid: string) {
  const { me, partner, shared: theirs } = usePartnerShared(uid);
  const alerted = useRef(new Set<string>());
  useEffect(() => {
    for (const { taskId, title, completedAt } of theirs ?? []) {
      const key = `${taskId}:${completedAt}`;
      if (completedAt === null || alerted.current.has(key) || Date.now() - completedAt > 60_000)
        continue;
      alerted.current.add(key);
      notify(`${partner?.displayName ?? "Your partner"} completed “${title}”`, me?.settings);
    }
  }, [partner, theirs, me]);
}

// Reactions on a partner's completed shared task. A user can leave any number and take back any
// of their own.
export function addSharedReaction(
  ownerUid: string,
  shared: SharedTask,
  byUserId: string,
  emoji: string,
) {
  return updateDoc(sharedDoc(ownerUid, shared.taskId), {
    reactions: addReaction(shared.reactions, byUserId, emoji, Date.now()),
  });
}

export function removeSharedReaction(
  ownerUid: string,
  shared: SharedTask,
  byUserId: string,
  at: number,
) {
  return updateDoc(sharedDoc(ownerUid, shared.taskId), {
    reactions: removeReaction(shared.reactions, byUserId, at),
  });
}

// Your partner and their shared tasks, once they've picked you back.
export function usePartnerShared(uid: string) {
  const me = useUserDoc(uid);
  const partnerId = me?.partnerId ?? null;
  const partner = useUserDoc(partnerId);
  const shared = useSharedTasks(partner?.partnerId === uid ? partnerId : null);
  return { me, partnerId, partner, shared };
}

// Everyone who has signed in, for picking a partner.
export type Person = Pick<User, "displayName" | "email" | "photoURL"> & { uid: string };
export function useAllUsers(): Person[] {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(
    () =>
      onSnapshot(
        collection(db, "users"),
        (snap) =>
          setPeople(
            snap.docs.map((d) => {
              const u = d.data() as User;
              // photoURL is missing on docs created before it was stored
              return {
                uid: d.id,
                displayName: u.displayName,
                email: u.email,
                photoURL: u.photoURL ?? null,
              };
            }),
          ),
        console.error,
      ),
    [],
  );
  return people;
}

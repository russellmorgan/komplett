import { Avatar } from "../Avatar";
import type { AuthUser } from "../data/auth";
import { requestNotificationPermission } from "../data/reminders";
import {
  addSharedReaction,
  removeSharedReaction,
  unshareTask,
  useAllUsers,
  useSharedTasks,
} from "../data/shared";
import { setPartner, useUserDoc } from "../data/user";
import type { SharedTask } from "../domain/shared";
import { Icon } from "../icons";
import { ReactionPicker, Reactions } from "../ReactionPicker";

export function Partner({ user }: { user: AuthUser }) {
  const me = useUserDoc(user.uid);
  const people = useAllUsers().filter((p) => p.uid !== user.uid);
  const partnerId = me?.partnerId ?? null;
  const partner = useUserDoc(partnerId);
  const mutual = partner?.partnerId === user.uid;
  const mine = useSharedTasks(user.uid);
  const theirs = useSharedTasks(mutual ? partnerId : null);

  const choices = [
    { uid: "", displayName: "No partner", email: "Work solo for now", photoURL: null },
    ...people,
  ];
  return (
    <div className="stack">
      <h1>Partner</h1>
      <div className="card-grid">
        <section className="card">
          <h2>Your partner</h2>
          <div className="rows">
            {choices.map((p) => {
              const on = (partnerId ?? "") === p.uid;
              return (
                <button
                  key={p.uid}
                  type="button"
                  aria-pressed={on}
                  className="person"
                  onClick={() => {
                    if (p.uid) requestNotificationPermission(); // for the "partner is done" alert
                    setPartner(user.uid, p.uid || null);
                  }}
                >
                  <Avatar person={p} />
                  <span className="row-title">
                    <strong>{p.displayName}</strong>
                    <span className="muted">{p.email}</span>
                  </span>
                  <span className="radio" />
                </button>
              );
            })}
          </div>
          {people.length === 0 && <p className="muted">Nobody else has signed in yet.</p>}
        </section>
        <div className="stack">
          <SharedCard
            heading="Your shared tasks"
            shared={mine}
            empty="Pick a task and choose “Add to accountability list” in its details."
            onUnshare={(taskId) => unshareTask(user.uid, me, taskId)}
          />
          {partnerId === null ? (
            <section className="card">
              <p className="muted">No partner set — choose someone to see their tasks.</p>
            </section>
          ) : partner === undefined ? null : !mutual ? (
            <section className="card">
              <p className="muted">
                {partner.displayName} hasn’t picked you back yet, so their tasks aren’t visible.
              </p>
            </section>
          ) : (
            <SharedCard
              heading={`${partner.displayName}’s shared tasks`}
              shared={theirs}
              empty="They haven’t shared any tasks yet."
              onReact={(shared, emoji) =>
                addSharedReaction(partnerId, shared, user.uid, emoji).catch(console.error)
              }
              onRemove={(shared, at) =>
                removeSharedReaction(partnerId, shared, user.uid, at).catch(console.error)
              }
              myUid={user.uid}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function SharedCard({
  heading,
  shared,
  empty,
  onReact,
  onRemove,
  onUnshare,
  myUid,
}: {
  heading: string;
  shared: SharedTask[] | undefined;
  empty: string;
  onReact?: (shared: SharedTask, emoji: string) => void;
  onRemove?: (shared: SharedTask, at: number) => void;
  onUnshare?: (taskId: string) => void;
  myUid?: string;
}) {
  return (
    <section className="card shared-card">
      <span className="muted">{heading}</span>
      {shared?.length === 0 && <p className="muted">{empty}</p>}
      {shared?.map((task) => (
        <div className="shared-item" key={task.taskId}>
          <span className={task.completedAt !== null ? "shared-title struck" : "shared-title"}>
            {task.title}
          </span>
          <span className={task.completedAt !== null ? "shared-status done" : "shared-status"}>
            {task.completedAt !== null ? (
              <>
                <Icon name="check" size={12} /> Done
              </>
            ) : (task.timesLeft ?? 1) > 1 ? (
              `${task.timesLeft} to go${task.dueDate ? ` · due ${task.dueDate}` : ""}`
            ) : task.dueDate ? (
              `Due ${task.dueDate}`
            ) : (
              "In progress"
            )}
          </span>
          <Reactions
            reactions={task.reactions}
            myUid={myUid}
            onRemove={onRemove && ((at) => onRemove(task, at))}
          />
          {onReact && task.completedAt !== null && (
            <ReactionPicker onReact={(emoji) => onReact(task, emoji)} />
          )}
          {onUnshare && (
            <button type="button" className="link" onClick={() => onUnshare(task.taskId)}>
              Stop sharing
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

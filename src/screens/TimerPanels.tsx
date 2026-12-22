import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { Link } from "react-router";
import { Avatar } from "../Avatar";
import type { AuthUser } from "../data/auth";
import { playDone } from "../data/chime";
import { useSessions } from "../data/sessions";
import { addSharedReaction, removeSharedReaction, useSharedTasks } from "../data/shared";
import { addTask, updateTask, useTasks } from "../data/tasks";
import { useTimerContext } from "../data/timer";
import type { Panel } from "../data/timerView";
import { useUserDoc } from "../data/user";
import { completePatch } from "../domain/repeat";
import type { SharedTask } from "../domain/shared";
import { firstSortOrder, movedSortOrder, type Task, timesLeft, upNext } from "../domain/tasks";
import { inboxListId } from "../domain/user";
import { fadeOut } from "../fade";
import { Icon } from "../icons";
import { ReactionPicker, Reactions } from "../ReactionPicker";
import { Grip, useReorder } from "../reorder";

const hm = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`;
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const startOfDay = () => new Date().setHours(0, 0, 0, 0);

type PanelProps = {
  user: AuthUser;
  reorder: ReturnType<typeof useReorder>;
  index: number;
  onHide: () => void;
};

// Card chrome shared by the panels: heading, drag grip, hide button.
function PanelCard({
  title,
  label,
  reorder,
  index,
  onHide,
  children,
}: Omit<PanelProps, "user"> & { title: ReactNode; label: string; children: ReactNode }) {
  return (
    <section className="card panel" {...reorder.row(index)}>
      <div className="panel-head">
        {title}
        <span className="panel-tools">
          <button {...reorder.handle(index, label)}>
            <Grip />
          </button>
          <button
            type="button"
            className="ghost icon"
            aria-label={`Hide ${label}`}
            title="Hide"
            onClick={(e) => fadeOut(e.currentTarget.closest(".panel"), onHide)}
          >
            <Icon name="close" size={14} />
          </button>
        </span>
      </div>
      {children}
    </section>
  );
}

export function TimerPanel({ id, ...props }: PanelProps & { id: Panel }) {
  if (id === "upnext") return <UpNext {...props} />;
  if (id === "today") return <Today {...props} />;
  return <PartnerPanel {...props} />;
}

function UpNext({ user, ...card }: PanelProps) {
  const me = useUserDoc(user.uid);
  const all = useTasks(user.uid);
  const sessions = useSessions(user.uid);
  const today = new Date().toLocaleDateString("en-CA");
  const open = upNext(all, sessions, today, inboxListId(user.uid));
  const { state, pending, startFocus } = useTimerContext();
  const busy = state.phase !== "idle" || pending !== null;
  const [draft, setDraft] = useState("");
  const [last, setLast] = useState<Task | null>(null);
  // The Undo toast goes away on its own after 5 seconds (a newer completion restarts the clock).
  useEffect(() => {
    if (!last) return;
    const t = setTimeout(() => setLast(null), 5000);
    return () => clearTimeout(t);
  }, [last]);
  // The first 6 rows, plus any important or due-today task beyond them: those always show.
  const shown = open.filter((t, i) => i < 6 || t.important || t.dueDate === today);
  // Important tasks are pinned to the top by rule, so only the rest can be dragged, among themselves.
  const pinned = shown.filter((t) => t.important).length;
  const rowReorder = useReorder(shown.length, (from, to) => {
    const sortOrder = movedSortOrder(shown.slice(pinned), from - pinned, Math.max(to - pinned, 0));
    const task = shown[from];
    if (from >= pinned && sortOrder !== null && task) updateTask(task.id, { sortOrder });
  });

  function add(e: FormEvent) {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    // Sorts above everything shown (important tasks stay pinned over it by rule).
    addTask({
      ownerId: user.uid,
      listId: inboxListId(user.uid),
      title,
      sortOrder: firstSortOrder(open),
    });
    setDraft("");
  }

  return (
    <PanelCard
      {...card}
      label="Up next"
      title={
        <>
          <h2>Up next</h2>
          <Link to="/" className="muted underline">
            {all.filter((t) => t.completedAt === null).length} open
          </Link>
        </>
      }
    >
      <form onSubmit={add} className="add-bar inset">
        <input
          placeholder="Add a task"
          aria-label="Add a task to Inbox"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="ink icon" aria-label="Add">
          <Icon name="plus" size={12} />
        </button>
      </form>
      <ul className="rows">
        {shown.map((task, i) => {
          const now = state.task?.id === task.id && state.phase !== "idle";
          return (
            <li key={task.id} className="task-row" {...rowReorder.row(i)}>
              <button {...rowReorder.handle(i, task.title)}>
                <Grip />
              </button>
              <input
                type="checkbox"
                className="check"
                checked={false}
                onChange={() => {
                  updateTask(task.id, completePatch(task, Date.now()));
                  playDone(me?.settings.soundEnabled);
                  if (!task.repeat && timesLeft(task) === 1) setLast(task);
                }}
                aria-label={`Complete ${task.title}`}
              />
              <span className="row-title">
                <span className={now ? "strong" : undefined}>{task.title}</span>
                {timesLeft(task) > 1 && <span className="muted">{timesLeft(task)} left</span>}
              </span>
              <button
                type="button"
                className={now ? "play now" : "play"}
                aria-label={`Focus on ${task.title}`}
                disabled={busy}
                title={busy ? "Finish the current pomodoro and its note first" : undefined}
                onClick={() => startFocus({ id: task.id, title: task.title })}
              >
                <Icon name="play" size={10} />
              </button>
            </li>
          );
        })}
        {open.length === 0 && <li className="empty">Nothing due or in Inbox.</li>}
      </ul>
      {last && (
        <div className="toast">
          <span>Completed “{last.title}”</span>
          <button
            type="button"
            className="primary"
            onClick={() => {
              updateTask(last.id, {
                completedAt: null,
                ...(last.times ? { timesDone: last.timesDone ?? 0 } : {}),
              });
              setLast(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </PanelCard>
  );
}

function Today({ user, ...card }: PanelProps) {
  const since = startOfDay();
  const sessions = useSessions(user.uid)
    .filter((s) => s.startedAt >= since)
    .sort((a, b) => b.startedAt - a.startedAt);
  const done = useTasks(user.uid).filter((t) => (t.completedAt ?? 0) >= since).length;
  const minutes = sessions.reduce((sum, s) => sum + s.focusMinutes, 0);
  return (
    <PanelCard {...card} label="Today" title={<h2>Today</h2>}>
      <div className="stats three">
        <div>
          <strong>{sessions.length}</strong>
          <span>sessions</span>
        </div>
        <div>
          <strong>{hm(minutes)}</strong>
          <span>focused</span>
        </div>
        <div>
          <strong>{done}</strong>
          <span>tasks done</span>
        </div>
      </div>
      <ul className="rows">
        {sessions.map((s) => (
          <li key={s.id} className="today-row">
            <span className="muted">{clock(s.startedAt)}</span>
            <span className="row-title">
              <strong>{s.note || s.taskTitle || "Focus"}</strong>
              {s.note && s.taskTitle && <span className="muted">{s.taskTitle}</span>}
            </span>
            <span className="num muted">{s.focusMinutes} min</span>
          </li>
        ))}
        {sessions.length === 0 && <li className="empty">No sessions yet today.</li>}
      </ul>
    </PanelCard>
  );
}

function status(shared: SharedTask) {
  return shared.completedAt !== null
    ? "Done"
    : (shared.timesLeft ?? 1) > 1
      ? `${shared.timesLeft} to go`
      : shared.dueDate
        ? `Due ${shared.dueDate}`
        : "In progress";
}

function PartnerPanel({ user, ...card }: PanelProps) {
  const me = useUserDoc(user.uid);
  const partnerId = me?.partnerId ?? null;
  const partner = useUserDoc(partnerId);
  const mutual = partner?.partnerId === user.uid;
  const mine = useSharedTasks(user.uid);
  const theirs = useSharedTasks(mutual ? partnerId : null);
  const name = partner?.displayName ?? "No partner";
  return (
    <PanelCard
      {...card}
      label="Partner"
      title={
        <>
          <Avatar
            person={partner ?? { displayName: "", photoURL: null }}
            className="avatar inverse"
          />
          <span className="row-title">
            <h2>{name}</h2>
            <span className="muted">Accountability partner</span>
          </span>
        </>
      }
    >
      <div className="shared-line">
        <span className="muted">{partner ? `${name}’s shared tasks` : "Their shared tasks"}</span>
        {!partner ? (
          <Link to="/partner" className="muted underline">
            Choose a partner
          </Link>
        ) : !mutual ? (
          <span className="muted">They haven’t picked you back yet.</span>
        ) : theirs?.length === 0 ? (
          <span className="muted">No accountability tasks yet.</span>
        ) : null}
      </div>
      {mutual &&
        theirs?.map((task) => (
          <div className="shared-line" key={task.taskId}>
            <strong className={task.completedAt !== null ? "struck" : undefined}>
              {task.title}
            </strong>
            <span className={task.completedAt !== null ? "num done" : "num"}>{status(task)}</span>
            <Reactions
              reactions={task.reactions}
              myUid={user.uid}
              onRemove={(at) =>
                removeSharedReaction(partnerId as string, task, user.uid, at).catch(console.error)
              }
            />
            {task.completedAt !== null && (
              <ReactionPicker
                onReact={(emoji) =>
                  addSharedReaction(partnerId as string, task, user.uid, emoji).catch(console.error)
                }
              />
            )}
          </div>
        ))}
      <div className="shared-line">
        <span className="muted">Your shared tasks</span>
        {mine?.length === 0 && (
          <span className="muted">None yet. Add one from a task’s details.</span>
        )}
      </div>
      {mine?.map((task) => (
        <div className="shared-line" key={task.taskId}>
          <strong className={task.completedAt !== null ? "struck" : undefined}>{task.title}</strong>
          <span className={task.completedAt !== null ? "num done" : "num"}>{status(task)}</span>
        </div>
      ))}
    </PanelCard>
  );
}

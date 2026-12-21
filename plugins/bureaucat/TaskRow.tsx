import type { Task } from "./contract.js";
import { priorities } from "./model.js";

const stateColors: Record<string, string> = {
  started: "bg-amber-500",
  completed: "bg-emerald-500",
  unstarted: "bg-sky-500",
  cancelled: "bg-zinc-500",
};

export function TaskRow({
  task,
  board = false,
  showState = !board,
  onOpen,
  disabled,
}: {
  task: Pick<
    Task,
    | "task_id"
    | "title"
    | "priority"
    | "state_name"
    | "state_type"
    | "assignees"
    | "comment_count"
  >;
  showState?: boolean;
  board?: boolean;
  onOpen: (id: string) => void;
  disabled: boolean;
}) {
  const people = task.assignees?.map((a) => "@" + a.username) ?? [];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onOpen(task.task_id)}
      className={
        "group flex w-full min-w-0 cursor-pointer flex-col gap-2 px-3 py-3.5 text-left [overflow-wrap:anywhere] hover:bg-muted/60 focus-visible:outline-offset-[-2px] " +
        (board
          ? "rounded-lg border border-border bg-background"
          : "border-b border-border @2xl:flex-row @2xl:items-center @2xl:gap-5")
      }
    >
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="block text-[15px] font-medium leading-snug">
          {task.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-relaxed text-muted-foreground">
          <span className="font-mono font-medium">{task.task_id}</span>
          <span title={people.join(", ")}>
            {people.slice(0, 2).join(", ") || "Unassigned"}
            {people.length > 2 && " +" + (people.length - 2)}
          </span>
          {!!task.comment_count && (
            <span
              className="inline-flex items-center gap-1"
              aria-label={task.comment_count + " comments"}
            >
              <svg
                aria-hidden
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 16 16"
              >
                <path d="M2 3h12v9H7l-4 2v-2H2Z" />
              </svg>
              {task.comment_count}
            </span>
          )}
        </span>
      </span>
      <span
        className={
          "flex flex-wrap items-center gap-2 text-xs font-medium " +
          (board ? "" : "@2xl:w-56 @2xl:grid @2xl:grid-cols-[1fr_5rem]")
        }
      >
        {showState && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-2 py-1">
            <span
              className={
                "size-2 shrink-0 rounded-full " +
                (stateColors[task.state_type] ?? "bg-zinc-400")
              }
            />
            {task.state_name}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5" title="Priority">
          <svg
            aria-hidden
            width="14"
            height="14"
            viewBox="0 0 14 14"
            className={
              task.priority === 4
                ? "text-rose-500"
                : task.priority === 3
                  ? "text-orange-500"
                  : "text-muted-foreground"
            }
          >
            {[1, 2, 3, 4].map((i) => (
              <rect
                key={i}
                fill="currentColor"
                opacity={i <= task.priority ? 1 : 0.22}
                x={3 * i - 2}
                y={13 - i * 3}
                width="2"
                height={i * 3}
                rx=".7"
              />
            ))}
          </svg>
          {priorities[task.priority] || "None"}
        </span>
      </span>
    </button>
  );
}

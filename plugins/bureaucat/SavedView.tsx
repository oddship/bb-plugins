import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import type { rpcContract } from "./contract.js";
import { groupTasks, groupNames, isGrouping, taskRows } from "./taskGroups.js";
import { TaskRow } from "./TaskRow.js";
import { RichText } from "./RichText.js";
import { RecordView, label } from "./WorkspaceResults.js";
import { Button } from "@/components/ui/button";

const schema = z
  .object({
    name: z.string(),
    slug: z.string().trim().min(1),
    description: z.string().nullish(),
    default_tab: z.string().nullish(),
    group_by: z.string().nullish(),
    sort_by: z.string().nullish(),
    sort_dir: z.string().nullish(),
  })
  .passthrough();
const pageSchema = z.object({
  page: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  total_pages: z.number().int().nonnegative(),
  tasks: taskRows,
});
export type ViewConnection = { hostId: string; url: string; username: string };
export type RenderTask = (
  id: string,
  connection: ViewConnection,
  onBack: (changed: boolean) => void,
  backLabel?: string,
) => React.ReactNode;

export function parseView(data: unknown, slug: string) {
  const parsed = schema.safeParse({
    ...(data && typeof data === "object" ? data : {}),
    slug,
  });
  if (!parsed.success) throw new Error("Couldn’t read this saved view.");
  return parsed.data;
}
export function SavedView({
  view,
  project,
  connection,
  onBack,
  renderTask,
  workspace,
}: {
  view: z.infer<typeof schema>;
  project: string;
  connection: ViewConnection;
  onBack: () => void;
  renderTask: RenderTask;
  workspace: React.RefObject<HTMLDivElement | null>;
}) {
  const rpc = useRpc<typeof rpcContract>();
  const [board, setBoard] = useState(view.default_tab === "board");
  const [page, setPage] = useState(1);
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<z.infer<typeof pageSchema> | null>(null);
  const [error, setError] = useState("");
  const [selected, select] = useState("");
  const scroll = useRef(0);
  const columns = useRef<HTMLDivElement>(null);
  const horizontal = useRef(0);
  const { slug, sort_by, sort_dir } = view;
  useEffect(() => {
    let active = true;
    setResult(null);
    setError("");
    rpc
      .call("api", {
        hostId: connection.hostId,
        request: {
          operation: "list-tasks",
          confirm: false,
          params: {
            project_key: project,
            view: slug,
            page,
            per_page: 30,
            ...(sort_by ? { sort_by } : {}),
            ...(sort_by && sort_dir ? { sort_dir } : {}),
          },
        },
      })
      .then(({ data }) => {
        if (!active) return;
        const parsed = pageSchema.safeParse(data);
        if (!parsed.success || parsed.data.page !== page)
          throw new Error("Unexpected task response.");
        if (
          page > 1 &&
          !parsed.data.tasks.length &&
          page > parsed.data.total_pages
        ) {
          setPage(Math.max(1, parsed.data.total_pages));
          return;
        }
        setResult(parsed.data);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "Couldn’t load tasks.");
      });
    return () => {
      active = false;
    };
  }, [
    rpc,
    connection.hostId,
    project,
    slug,
    sort_by,
    sort_dir,
    page,
    revision,
  ]);
  useLayoutEffect(() => {
    if (workspace.current)
      workspace.current.scrollTop = selected ? 0 : scroll.current;
    if (columns.current) columns.current.scrollLeft = horizontal.current;
  }, [selected, workspace]);
  function open(id: string) {
    scroll.current = workspace.current?.scrollTop ?? 0;
    horizontal.current = columns.current?.scrollLeft ?? 0;
    select(id);
  }
  if (selected)
    return renderTask(selected, connection, (changed) => {
      select("");
      if (changed) refresh((v) => v + 1);
    });
  function changePage(next: number) {
    setPage(next);
    if (workspace.current) workspace.current.scrollTop = 0;
  }
  const requested = view.group_by || "state";
  const grouping = isGrouping(requested) ? requested : "state";
  const groups = groupTasks(result?.tasks ?? [], grouping);
  const { name, description, ...settings } = view;
  return (
    <main className="@container mx-auto max-w-6xl space-y-4 p-4 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" className="-ml-3" onClick={onBack}>
          <span aria-hidden>←</span> Back to views
        </Button>
        <span className="text-sm text-muted-foreground">{project}</span>
      </header>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold leading-tight tracking-tight">
          {name}
        </h1>
        {description && (
          <div className="text-muted-foreground">
            <RichText content={description} />
          </div>
        )}
      </div>
      <details className="text-sm text-muted-foreground">
        <summary className="mb-2 cursor-pointer">View settings</summary>
        <RecordView value={settings} />
      </details>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {result && (
          <h2 className="mr-auto text-sm font-semibold">
            {result.total} {result.total === 1 ? "task" : "tasks"}
          </h2>
        )}
        <div
          className="flex rounded-lg bg-muted p-1"
          role="group"
          aria-label="Task layout"
        >
          {["Board", "List"].map((title, i) => (
            <button
              type="button"
              className={
                "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium " +
                (board === (i === 0)
                  ? "bg-background shadow-sm"
                  : "text-muted-foreground")
              }
              key={title}
              aria-pressed={board === (i === 0)}
              onClick={() => setBoard(i === 0)}
            >
              {title}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!result && !error}
          onClick={() => refresh((n) => n + 1)}
        >
          {error ? "Retry" : "Refresh"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm">
          Couldn’t load this view. {error}
        </p>
      ) : !result ? (
        <p role="status">Loading tasks…</p>
      ) : !result.tasks.length ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          No tasks match this view.
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {[
              board
                ? "Grouped by " +
                  groupNames[grouping] +
                  (result.total_pages > 1 ? " on this page" : "")
                : "",
              sort_by
                ? label(sort_by) +
                  (sort_dir === "desc" ? " ↓" : sort_dir === "asc" ? " ↑" : "")
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {board && requested !== grouping && (
            <p role="status">
              Unknown grouping “{requested}”. Showing state instead.
            </p>
          )}
          {board ? (
            <div
              ref={columns}
              className="flex flex-col items-stretch gap-3 @2xl:flex-row @2xl:items-start @2xl:overflow-x-auto @2xl:pb-3"
            >
              {[...groups].map(([key, tasks]) => (
                <section
                  key={key}
                  className="min-w-0 space-y-2 rounded-xl bg-muted/50 p-2 @2xl:min-w-64 @2xl:flex-1"
                >
                  <h3 className="flex items-center justify-between gap-2 px-2 py-1.5 text-sm font-semibold">
                    {key}
                    <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">
                      {tasks.length}
                    </span>
                  </h3>
                  {tasks.map((t) => (
                    <TaskRow
                      key={t.task_id}
                      task={t}
                      board
                      showState={grouping !== "state"}
                      onOpen={open}
                      disabled={false}
                    />
                  ))}
                </section>
              ))}
            </div>
          ) : (
            <div>
              {result.tasks.map((t) => (
                <TaskRow
                  key={t.task_id}
                  task={t}
                  onOpen={open}
                  disabled={false}
                />
              ))}
            </div>
          )}
          {result.total_pages > 1 && (
            <footer className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 1}
                onClick={() => changePage(page - 1)}
              >
                Previous
              </Button>
              Page {page} of {result.total_pages}
              <Button
                size="sm"
                variant="outline"
                disabled={page >= result.total_pages}
                onClick={() => changePage(page + 1)}
              >
                Next
              </Button>
            </footer>
          )}
        </>
      )}
    </main>
  );
}

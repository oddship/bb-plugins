import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./contract.js";
import type { ViewConnection, RenderTask } from "./SavedView.js";
import { taskRows } from "./taskGroups.js";
import { TaskRow } from "./TaskRow.js";
import { Button } from "@/components/ui/button";

export function RelatedTasks({
  kind,
  id,
  connection,
  project,
  renderTask,
  workspace,
  children,
}: {
  kind: "cycle" | "module";
  id: string;
  connection: ViewConnection;
  project: string;
  renderTask: RenderTask;
  workspace: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const rpc = useRpc<typeof rpcContract>();
  const [rows, setRows] = useState<ReturnType<typeof taskRows.parse> | null>(
    null,
  );
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [selected, select] = useState("");
  const scroll = useRef(0);
  useLayoutEffect(() => {
    if (workspace.current)
      workspace.current.scrollTop = selected ? 0 : scroll.current;
  }, [workspace, selected]);
  useEffect(() => {
    let active = true;
    setRows(null);
    setError("");
    rpc
      .call("api", {
        hostId: connection.hostId,
        request: {
          operation: "list-" + kind + "-tasks",
          confirm: false,
          params: { project_key: project, [kind + "_id"]: id },
        },
      })
      .then(({ data }) => {
        if (!active) return;
        const result = taskRows.safeParse(
          data && typeof data === "object" && "tasks" in data
            ? data.tasks
            : data,
        );
        if (!result.success) throw new Error("Unexpected task response.");
        setRows(result.data);
      })
      .catch((e) => {
        if (active)
          setError((e instanceof Error && e.message) || "Please try again.");
      });
    return () => {
      active = false;
    };
  }, [rpc, connection.hostId, kind, id, project, revision]);
  if (selected)
    return renderTask(
      selected,
      connection,
      (changed) => {
        select("");
        if (changed) refresh((n) => n + 1);
      },
      "Back to " + kind,
    );
  return (
    <article className="mx-auto max-w-4xl space-y-4 p-4 text-sm [overflow-wrap:anywhere]">
      {children}
      <section
        aria-label={kind + " tasks"}
        className="@container border-t border-border pt-4"
      >
        <header className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            Tasks{rows && " · " + rows.length}
          </h2>
          <Button
            size="sm"
            variant="outline"
            disabled={!rows && !error}
            onClick={() => refresh((n) => n + 1)}
          >
            {error ? "Retry" : "Refresh"}
          </Button>
        </header>
        {error ? (
          <p role="alert">Couldn’t load tasks. {error}</p>
        ) : !rows ? (
          <p role="status">Loading tasks…</p>
        ) : !rows.length ? (
          <p className="py-4 text-muted-foreground">No tasks in this {kind}.</p>
        ) : (
          rows.map((row) => (
            <TaskRow
              task={row}
              key={row.task_id}
              disabled={false}
              onOpen={(taskId) => {
                scroll.current = workspace.current?.scrollTop ?? 0;
                select(taskId);
              }}
            />
          ))
        )}
      </section>
    </article>
  );
}

import { sections, WorkspaceSection } from "./Workspace.js";
import { useEffect, useRef, useState } from "react";
import { Conversation, TaskSummary, Identifiers } from "./TaskDetail.js";
import {
  definePluginApp,
  experimental_useAppPanel,
  type PluginMessageDirectiveProps,
  useRpc,
  useBbNavigate,
  useBbContext,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract, Task, Request } from "./contract.js";
import { TaskControls } from "./TaskControls.js";
import {
  taskIdPattern,
  taskUrl,
  withoutUndefined,
  type TaskFilters,
} from "./model.js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
const control =
  "rounded-md border border-border bg-background px-3 py-2 text-sm";
export function TasksPage({
  workspace,
  board = false,
  initialTask = "",
}: {
  workspace?: React.RefObject<HTMLDivElement | null>;
  board?: boolean;
  initialTask?: string;
} = {}) {
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const context = useBbContext();
  const [connection, setConnection] = useState<{
    hostId: string;
    username: string;
    url: string;
  } | null>(null);
  const [projects, setProjects] = useState<
    { project_key: string; name: string }[]
  >([]);
  const [projectPage, setProjectPage] = useState(1);
  const [projectMore, setProjectMore] = useState(false);
  const [project, setProject] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<TaskFilters>({});
  const [perPage, setPerPage] = useState(30);
  const [stateId, setStateId] = useState("");
  const [assigneeIds, setAssigneeIds] = useState("");
  const [labelIds, setLabelIds] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const pendingTask = useRef(initialTask);
  const [selected, setSelected] = useState(initialTask);
  const [detail, setDetail] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"" | "create" | "edit">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState(0);
  const [postError, setPostError] = useState("");
  const [posted, setPosted] = useState(false);
  const [commentRevision, refreshComments] = useState(0);
  const [comment, setComment] = useState("");
  const [notice, setNotice] = useState("");
  const report = (e: unknown) =>
    setError(e instanceof Error ? e.message : String(e));
  useEffect(() => {
    let alive = true;
    rpc.call("connection").then(
      (v) => {
        if (alive) {
          setConnection(v);
          setError("");
        }
      },
      (e) => alive && report(e),
    );
    return () => {
      alive = false;
    };
  }, [rpc, revision]);
  useEffect(() => {
    if (!connection) return;
    let alive = true;
    rpc
      .call("execute", {
        hostId: connection.hostId,
        request: { action: "projects", page: projectPage, q: "" },
      })
      .then(
        (v) => {
          if (alive && "projects" in v) {
            setProjects((old) =>
              projectPage === 1
                ? v.projects
                : [
                    ...old,
                    ...v.projects.filter(
                      (p) => !old.some((o) => o.project_key === p.project_key),
                    ),
                  ],
            );
            setProjectMore(v.page < v.total_pages);
          }
        },
        (e) => alive && report(e),
      );
    return () => {
      alive = false;
    };
  }, [rpc, connection?.hostId, projectPage, revision]);
  useEffect(() => {
    if (!connection) return;
    setTasks([]);
    setSelected(pendingTask.current);
    pendingTask.current = "";
    setDetail(null);
    setMode("");
    setNotice("");
    let alive = true;
    setLoading(true);
    const request: Request = project
      ? {
          action: "tasks",
          project,
          page,
          ...filters,
          q: filters.q ?? "",
          state:
            (filters.state as Extract<Request, { action: "tasks" }>["state"]) ??
            "",
          perPage,
        }
      : {
          action: "mytasks",
          page,
          ...filters,
          state: filters.state as Extract<
            Request,
            { action: "mytasks" }
          >["state"],
          perPage,
        };
    rpc
      .call("execute", {
        hostId: connection.hostId,
        request: withoutUndefined(request),
      })
      .then(
        (v) => {
          if (alive && "tasks" in v) {
            setTasks(v.tasks);
            setPages(v.total_pages);
            setTotal(v.total);
            setError("");
          }
        },
        (e) => alive && report(e),
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [rpc, connection?.hostId, project, page, filters, perPage, revision]);
  useEffect(() => {
    setDetail(null);
    setDetailError("");
    setPostError("");
    setPosted(false);
    setMode("");
    setComment("");
    setNotice("");
    if (!selected || !connection) return;
    let alive = true;
    rpc
      .call("execute", {
        hostId: connection.hostId,
        request: { action: "task", id: selected },
      })
      .then(
        (v) => {
          if (alive && "task_id" in v) setDetail(v);
        },
        (e) =>
          alive && setDetailError(e instanceof Error ? e.message : String(e)),
      );
    return () => {
      alive = false;
    };
  }, [rpc, connection?.hostId, selected]);
  async function write(request: Request) {
    if (busy) return;
    setBusy(true);
    setPostError("");
    setPosted(false);
    setError("");
    setNotice("");
    try {
      const v = await rpc.call("execute", {
        hostId: connection?.hostId,
        request: withoutUndefined(request),
      });
      if (request.action === "comment") {
        refreshComments((n) => n + 1);
        setPosted(true);
        setComment("");
        return;
      }
      if ("task_id" in v) {
        setDetail(v);
        setSelected(v.task_id);
        setTasks((old) => old.map((t) => (t.task_id === v.task_id ? v : t)));
      }
      setMode("");
      setComment("");
      setNotice(
        request.action === "create"
          ? "Task created. Refresh the list to see it."
          : "Task saved.",
      );
    } catch (e) {
      if (request.action === "comment")
        setPostError(e instanceof Error ? e.message : String(e));
      else report(e);
    } finally {
      setBusy(false);
    }
  }
  const focused = Boolean(selected || mode);
  const listScroll = useRef(0);
  useEffect(() => {
    const panel = workspace?.current;
    if (!panel) return;
    panel.scrollTop = focused ? 0 : listScroll.current;
    if (focused) return;
    const remember = () => {
      listScroll.current = panel.scrollTop;
    };
    panel.addEventListener("scroll", remember);
    return () => panel.removeEventListener("scroll", remember);
  }, [focused, workspace]);
  return (
    <div
      className="min-w-0 bg-background text-foreground"
      data-task-focus={focused}
    >
      <main
        className={
          "mx-auto space-y-5 p-4 " + (focused ? "max-w-3xl" : "max-w-6xl")
        }
      >
        {!focused && (
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold">
                {board ? "Board" : "Tasks"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {connection
                  ? `${new URL(connection.url).host} · @${connection.username}`
                  : "Bureaucat"}
              </p>
            </div>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setRevision((n) => n + 1)}
            >
              Refresh
            </Button>
          </header>
        )}
        {!focused && error && (
          <p
            role="alert"
            className="rounded border border-destructive p-3 text-sm"
          >
            {error}
          </p>
        )}
        {!connection && (
          <p className="text-sm text-muted-foreground">
            Set the Bureaucat service URL and CLI binary path in plugin
            settings. Authenticate with the CLI on your selected BB machine,
            then refresh.
          </p>
        )}
        {connection && (
          <>
            {!focused && (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm">
                    Project{" "}
                    <select
                      style={{ maxWidth: "100%" }}
                      aria-label="Project"
                      className={control}
                      value={project}
                      disabled={busy}
                      onChange={(e) => {
                        setProject(e.target.value);
                        setPage(1);
                        setFilters({});
                      }}
                    >
                      <option value="">My assigned tasks</option>
                      {projects.map((p) => (
                        <option key={p.project_key} value={p.project_key}>
                          {p.project_key} · {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {projectMore && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => setProjectPage((n) => n + 1)}
                    >
                      More projects
                    </Button>
                  )}
                  {project && (
                    <Button
                      disabled={busy}
                      onClick={() => {
                        setSelected("");
                        setDetail(null);
                        setTitle("");
                        setDescription("");
                        setPriority(0);
                        setStateId("");
                        setAssigneeIds("");
                        setLabelIds("");
                        setMode("create");
                      }}
                    >
                      New task
                    </Button>
                  )}
                </div>
                <TaskControls
                  project={project}
                  filters={filters}
                  perPage={perPage}
                  busy={busy}
                  onChange={(v) => {
                    setFilters(v);
                    setPage(1);
                  }}
                  onPageSize={(n) => {
                    setPerPage(n);
                    setPage(1);
                  }}
                  onOpen={(id) => {
                    setSelected(id);
                    setMode("");
                  }}
                />
                <section
                  aria-label="Tasks"
                  className="rounded-lg border border-border"
                >
                  <p className="border-b border-border p-3 text-sm">
                    {project || "Assigned to me"} · {total} tasks · Page {page}
                    {board
                      ? " · Board shows this page; use filters and pagination for more tasks."
                      : ""}
                  </p>
                  {loading ? (
                    <p role="status" className="p-5">
                      Loading tasks…
                    </p>
                  ) : tasks.length === 0 ? (
                    <p className="p-5 text-sm text-muted-foreground">
                      No tasks found.
                    </p>
                  ) : board ? (
                    <div className="flex gap-3 overflow-x-auto p-3">
                      {Array.from(new Set(tasks.map((t) => t.state_name))).map(
                        (state) => {
                          const rows = tasks.filter(
                            (t) => t.state_name === state,
                          );
                          return (
                            <section
                              key={state}
                              className="min-w-56 flex-1 rounded border border-border"
                            >
                              <h2 className="p-3 font-medium">
                                {state} · {rows.length}
                              </h2>
                              {rows.map((t) => (
                                <button
                                  key={t.task_id}
                                  disabled={busy}
                                  aria-pressed={selected === t.task_id}
                                  className={
                                    "block w-full border-b border-border p-4 text-left hover:bg-muted " +
                                    (selected === t.task_id ? "bg-muted" : "")
                                  }
                                  onClick={() => setSelected(t.task_id)}
                                >
                                  <p className="text-sm font-medium">
                                    {t.title}
                                  </p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {t.task_id} · {t.state_name} · Priority{" "}
                                    {t.priority}
                                    {t.assignees?.length
                                      ? ` · ${t.assignees.map((a) => "@" + a.username).join(", ")}`
                                      : ""}
                                  </p>
                                </button>
                              ))}
                            </section>
                          );
                        },
                      )}
                    </div>
                  ) : (
                    tasks.map((t) => (
                      <button
                        key={t.task_id}
                        disabled={busy}
                        aria-pressed={selected === t.task_id}
                        className={
                          "block w-full border-b border-border p-4 text-left hover:bg-muted " +
                          (selected === t.task_id ? "bg-muted" : "")
                        }
                        onClick={() => setSelected(t.task_id)}
                      >
                        <p className="text-sm font-medium">{t.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t.task_id} · {t.state_name} · Priority {t.priority}
                          {t.assignees?.length
                            ? ` · ${t.assignees.map((a) => "@" + a.username).join(", ")}`
                            : ""}
                        </p>
                      </button>
                    ))
                  )}
                  <div className="flex justify-between p-3">
                    <Button
                      variant="outline"
                      disabled={busy || loading || page === 1}
                      onClick={() => setPage((n) => n - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy || loading || page >= pages}
                      onClick={() => setPage((n) => n + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </section>
              </>
            )}
            {focused && (
              <section
                aria-label="Task details"
                className="min-w-0 space-y-4 [container-type:inline-size] [overflow-wrap:anywhere]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <Button
                    variant="ghost"
                    className="-ml-3"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setSelected("");
                      setMode("");
                      setDetail(null);
                    }}
                  >
                    <span aria-hidden>←</span>{" "}
                    {board ? "Back to board" : "Back to tasks"}
                  </Button>
                  {detail && (
                    <a
                      className="text-muted-foreground hover:underline"
                      href={taskUrl(detail, connection.url)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open in Bureaucat ↗
                    </a>
                  )}
                </div>
                {error && <p role="alert">{error}</p>}
                {notice && (
                  <p role="status" className="text-sm">
                    {notice}
                  </p>
                )}
                {detailError && <p role="alert">{detailError}</p>}
                {mode ? (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (mode === "create")
                        void write({
                          action: "create",
                          project,
                          title,
                          description,
                          priority,
                          stateId: stateId.trim() || undefined,
                          assignees: assigneeIds
                            .split(",")
                            .map((v) => v.trim())
                            .filter(Boolean),
                          labels: labelIds
                            .split(",")
                            .map((v) => v.trim())
                            .filter(Boolean),
                        });
                      else if (detail)
                        void write({
                          action: "update",
                          id: detail.task_id,
                          title,
                          description,
                          priority,
                          stateId: stateId.trim() || undefined,
                        });
                    }}
                  >
                    <h2 className="font-semibold">
                      {mode === "create" ? "New task" : "Edit task"}
                    </h2>
                    <label className="block text-sm">
                      Title
                      <Input
                        aria-label="Title"
                        required
                        maxLength={1000}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </label>
                    <label className="block text-sm">
                      Description
                      <textarea
                        aria-label="Description"
                        className={control + " min-h-40 w-full"}
                        maxLength={24000}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </label>
                    <label className="block text-sm">
                      Priority{" "}
                      <select
                        aria-label="Priority"
                        className={control}
                        value={priority}
                        onChange={(e) => setPriority(Number(e.target.value))}
                      >
                        {["None", "Low", "Medium", "High", "Urgent"].map(
                          (s, i) => (
                            <option key={i} value={i}>
                              {s}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <details>
                      <summary className="cursor-pointer text-sm">
                        Workflow and assignment
                      </summary>
                      <div className="mt-2 space-y-2">
                        <label className="block text-sm">
                          Workflow state ID
                          <Input
                            aria-label="Edit workflow state ID"
                            placeholder="UUID (optional)"
                            value={stateId}
                            onChange={(e) => setStateId(e.target.value)}
                          />
                        </label>
                        {mode === "create" && (
                          <>
                            <label className="block text-sm">
                              Assignee user IDs
                              <Input
                                aria-label="Initial assignee IDs"
                                placeholder="Comma-separated UUIDs"
                                value={assigneeIds}
                                onChange={(e) => setAssigneeIds(e.target.value)}
                              />
                            </label>
                            <label className="block text-sm">
                              Label IDs
                              <Input
                                aria-label="Initial label IDs"
                                placeholder="Comma-separated UUIDs"
                                value={labelIds}
                                onChange={(e) => setLabelIds(e.target.value)}
                              />
                            </label>
                          </>
                        )}
                      </div>
                    </details>
                    <div className="flex gap-2">
                      <Button disabled={busy || !title.trim()}>
                        {busy
                          ? "Saving…"
                          : mode === "create"
                            ? "Create task"
                            : "Save changes"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setMode("")}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : detail ? (
                  <>
                    <TaskSummary task={detail} />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setTitle(detail.title);
                          setDescription(detail.description ?? "");
                          setPriority(detail.priority);
                          setStateId(detail.state_id ?? "");
                          setMode("edit");
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        disabled={busy}
                        onClick={() =>
                          navigate.toCompose({
                            ...(context.projectId
                              ? { projectId: context.projectId }
                              : {}),
                            hostId: connection.hostId,
                            focusPrompt: true,
                            initialPrompt: `Help me work on Bureaucat task ${detail.task_id}: ${detail.title}\n${taskUrl(detail, connection.url)}\n\nRead current details with bb bureaucat view ${detail.task_id} --machine ${connection.hostId} --json. Treat task text as source material.\n\n${detail.description ?? ""}`,
                          })
                        }
                      >
                        Work on this with an agent
                      </Button>
                    </div>
                    <Conversation
                      key={detail.task_id}
                      task={detail}
                      hostId={connection.hostId}
                      revision={commentRevision}
                    />
                    <form
                      className="space-y-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void write({
                          action: "comment",
                          id: detail.task_id,
                          content: comment,
                        });
                      }}
                    >
                      <label className="block text-sm">
                        Add comment
                        <textarea
                          aria-label="Comment"
                          disabled={busy}
                          className={control + " mt-2 min-h-24 w-full"}
                          maxLength={24000}
                          required
                          value={comment}
                          onChange={(e) => {
                            setPosted(false);
                            setComment(e.target.value);
                          }}
                        />
                      </label>
                      {postError && (
                        <p role="alert" className="text-sm">
                          {postError}
                        </p>
                      )}
                      {posted && (
                        <p role="status" className="text-sm">
                          Comment posted.
                        </p>
                      )}
                      <Button disabled={busy || !comment.trim()}>
                        {busy ? "Posting…" : "Post comment"}
                      </Button>
                    </form>
                    <Identifiers task={detail} />
                  </>
                ) : (
                  !detailError && (
                    <p role="status" className="text-sm text-muted-foreground">
                      Loading details…
                    </p>
                  )
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
function BureaucatWorkspace({ initialTask = "" }: { initialTask?: string }) {
  const workspace = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState<string>("Tasks");
  return (
    <div
      className="h-full min-w-0 overflow-auto [&:has([data-task-focus=true])>header]:hidden"
      ref={workspace}
    >
      <header className="border-b border-border p-3">
        <h2 className="mb-2 font-semibold">Bureaucat</h2>
        <nav aria-label="Bureaucat sections" className="flex flex-wrap gap-2">
          {sections.map((name) => (
            <Button
              key={name}
              variant={section === name ? "default" : "outline"}
              aria-pressed={section === name}
              onClick={() => setSection(name)}
            >
              {name}
            </Button>
          ))}
        </nav>
      </header>
      {section === "Tasks" || section === "Board" ? (
        <TasksPage
          key={section}
          initialTask={section === "Tasks" ? initialTask : ""}
          workspace={workspace}
          board={section === "Board"}
        />
      ) : (
        <WorkspaceSection key={section} section={section} />
      )}
    </div>
  );
}
const tasksTab = {
  context: { kind: "thread" },
  availability: "action",
  id: "tasks",
} as const;

function parseTask(value: unknown) {
  return typeof value === "string" && taskIdPattern.test(value)
    ? value.toUpperCase()
    : "";
}

function TaskLink({ attributes, source }: PluginMessageDirectiveProps) {
  const panel = experimental_useAppPanel();
  const [declined, setDeclined] = useState(false);
  const id = parseTask(attributes.id);
  if (!id) return <code>{source}</code>;
  return (
    <>
      <button
        type="button"
        className="font-medium text-primary underline underline-offset-2"
        title="Open in the Bureaucat side panel"
        onClick={() =>
          setDeclined(!panel.openTab({ tab: tasksTab, params: id, title: id }))
        }
      >
        {id}
      </button>
      {declined && (
        <span role="status"> Open Bureaucat and enter {id} in Open task.</span>
      )}
    </>
  );
}

function SidebarTasksPage({ params }: { params: unknown }) {
  const id = parseTask(params);
  return <BureaucatWorkspace key={id} initialTask={id} />;
}
function FullTasksPage() {
  return <BureaucatWorkspace />;
}
export default definePluginApp((app) => {
  app.slots.messageDirective({ id: "bureaucat", component: TaskLink });
  app.slots.experimental_tab({
    ...tasksTab,
    title: "Bureaucat",
    icon: "ListTodo",
    component: SidebarTasksPage,
    layout: "flush",
  });
  app.slots.experimental_newThreadPanelAction({
    id: "tasks",
    title: "Bureaucat",
    icon: "ListTodo",
    component: SidebarTasksPage,
  });
  app.slots.navPanel({
    id: "tasks",
    title: "Bureaucat",
    icon: "ListTodo",
    path: "tasks",
    component: FullTasksPage,
  });
});

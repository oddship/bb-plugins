import { RelatedTasks } from "./RelatedTasks.js";
import { parseView, SavedView, type RenderTask } from "./SavedView.js";
import { WorkspaceResults, label } from "./WorkspaceResults.js";
import { ProjectPicker } from "./ProjectPicker.js";
import { PageList, PageReader, pageSchema, type Page } from "./Pages.js";
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./contract.js";
import { operations } from "./operations.js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
const control =
  "min-w-0 max-w-full rounded-md border border-border bg-background px-3 py-2 text-sm";
export const sections = [
  "Tasks",
  "Board",
  "Pages",
  "Cycles",
  "Modules",
  "Views",
  "Members",
  "Stats",
  "Workflows",
  "Settings",
  "More",
] as const;
const defaults: Record<string, string> = {
  Pages: "list-pages",
  Cycles: "list-cycles",
  Modules: "list-modules",
  Views: "list-views",
  Members: "list-project-members",
  Stats: "get-project-stats",
  Workflows: "get-workflow",
  Settings: "get-project",
  More: "list-workspaces",
};
function belongs(name: string, section: string) {
  if (section === "More") return true;
  if (section === "Pages") return name.includes("page");
  if (section === "Cycles") return name.includes("cycle");
  if (section === "Modules") return name.includes("module");
  if (section === "Views") return name.includes("view");
  if (section === "Members")
    return (
      name.includes("project-member") || name === "search-users-for-project"
    );
  if (section === "Stats")
    return name.includes("metrics") || name === "get-project-stats";
  if (section === "Workflows")
    return name.includes("workflow") || name.includes("state");
  return [
    "get-project",
    "update-project",
    "list-labels",
    "create-label",
    "update-label",
    "delete-label",
    "list-templates",
    "create-template",
    "update-template",
    "delete-template",
  ].includes(name);
}
export function WorkspaceSection({
  section,
  workspace,
  renderTask,
}: {
  renderTask: RenderTask;
  section: string;
  workspace: React.RefObject<HTMLDivElement | null>;
}) {
  const [reader, setReader] = useState<Page | null>(null);
  const [detail, setDetail] = useState<{
    operation: string;
    related?: { kind: "cycle" | "module"; id: string };
    data: unknown;
  } | null>(null);
  const [view, setView] = useState<ReturnType<typeof parseView> | null>(null);
  function openView(data: unknown, slug: string) {
    const next = parseView(data, slug);
    savedScroll.current = workspace.current?.scrollTop ?? 0;
    setView(next);
  }
  const savedScroll = useRef(0);
  useLayoutEffect(() => {
    if (workspace.current)
      workspace.current.scrollTop =
        reader || detail || view ? 0 : savedScroll.current;
  }, [reader, detail, view, workspace]);
  function openPage(value: unknown) {
    const result = pageSchema.safeParse(value);
    if (!result.success)
      throw new Error("Couldn’t read the page. Try refreshing.");
    savedScroll.current = workspace.current?.scrollTop ?? 0;
    setReader(result.data);
  }
  const rpc = useRpc<typeof rpcContract>();
  const [connection, setConnection] = useState<{
    hostId: string;
    url: string;
    username: string;
  } | null>(null);
  const [projects, setProjects] = useState<
    { project_key: string; name: string }[]
  >([]);
  const [project, setProject] = useState("");
  const [projectPage, setProjectPage] = useState(1);
  const [more, setMore] = useState(false);
  const [operation, setOperation] = useState(defaults[section]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [data, setData] = useState<unknown>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => setConfirmed(false), [values]);
  const op = operations.find((o) => o.name === operation)!;
  const creatingProject = operation === "create-project";
  const requiresProject =
    !creatingProject && op.params.some((p) => p.name === "project_key");
  const report = (e: unknown) =>
    setError(e instanceof Error ? e.message : String(e));
  useEffect(() => {
    let alive = true;
    rpc.call("connection").then(
      (v) => {
        if (alive) setConnection(v);
      },
      (e) => alive && report(e),
    );
    return () => {
      alive = false;
    };
  }, [rpc]);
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
              projectPage === 1 ? v.projects : [...old, ...v.projects],
            );
            setMore(v.page < v.total_pages);
            if (projectPage === 1) setProject(v.projects[0]?.project_key ?? "");
          }
        },
        (e) => alive && report(e),
      );
    return () => {
      alive = false;
    };
  }, [rpc, connection?.hostId, projectPage]);
  const activeProject = requiresProject ? project : "";
  useEffect(() => {
    setValues({});
    setShowOptions(false);
    setData(undefined);
    setError("");
    setConfirmed(false);
    setNotice("");
  }, [operation, activeProject]);
  useEffect(() => {
    if (
      !connection ||
      (!project && requiresProject) ||
      op.write ||
      op.params.some((p) => p.required && p.name !== "project_key")
    )
      return;
    let alive = true;
    setBusy(true);
    setData(undefined);
    setError("");
    rpc
      .call("api", {
        hostId: connection.hostId,
        request: {
          operation,
          params: requiresProject ? { project_key: project } : {},
          confirm: false,
        },
      })
      .then(
        (v) => {
          if (alive) setData(v.data);
        },
        (e) => alive && report(e),
      )
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [rpc, connection?.hostId, activeProject, operation]);
  function openDetail(
    operation: string,
    data: unknown,
    params: Record<string, unknown>,
  ) {
    savedScroll.current = workspace.current?.scrollTop ?? 0;
    const kind =
      operation === "get-cycle"
        ? "cycle"
        : operation === "get-module"
          ? "module"
          : null;
    setDetail({
      operation,
      data,
      related: kind ? { kind, id: String(params[kind + "_id"]) } : undefined,
    });
  }
  async function submit() {
    if (!connection || busy || (op.write && !confirmed)) return;
    setBusy(true);
    setError("");
    setData(undefined);
    setNotice("");
    try {
      const params: Record<string, any> = {};
      for (const p of op.params) {
        if (requiresProject && p.name === "project_key") {
          params[p.name] = project;
          continue;
        }
        const v = values[p.name];
        if (v === undefined || v === "") continue;
        params[p.name] =
          p.type === "boolean"
            ? v === "true"
            : p.type === "integer"
              ? Number(v)
              : p.type === "string|null" && v === "null"
                ? null
                : p.type.endsWith("[]") && p.type !== "object[]"
                  ? v
                      .split(",")
                      .map((s) =>
                        p.type === "integer[]" ? Number(s.trim()) : s.trim(),
                      )
                  : p.type.startsWith("object")
                    ? JSON.parse(v)
                    : v;
      }
      const result = await rpc.call("api", {
        hostId: connection.hostId,
        request: { operation, params, confirm: confirmed },
      });
      if (operation === "get-view")
        openView(result.data, String(params.slug ?? ""));
      else if (operation === "get-page") openPage(result.data);
      else if (operation === "get-cycle" || operation === "get-module")
        openDetail(operation, result.data, params);
      else setData(result.data);
      setConfirmed(false);
      if (op.write)
        setNotice(
          "Change applied. Read the record again to verify its current state.",
        );
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function readRecord(
    operation: string,
    params: Record<string, string | number>,
  ) {
    if (!connection || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await rpc.call("api", {
        hostId: connection.hostId,
        request: {
          operation,
          params:
            operation === "get-workspace"
              ? params
              : { project_key: project, ...params },
          confirm: false,
        },
      });
      if (operation === "get-view")
        openView(result.data, String(params.slug ?? ""));
      else if (operation === "get-page") openPage(result.data);
      else openDetail(operation, result.data, params);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const collection = Array.isArray(data)
    ? data
    : (data as { pages?: unknown } | null)?.pages;
  const fields = op.params.filter(
    (p) => !requiresProject || p.name !== "project_key",
  );
  const compact = !op.write && !fields.some((p) => p.required);
  if (view && connection)
    return (
      <SavedView
        view={view}
        project={project}
        connection={connection}
        onBack={() => setView(null)}
        workspace={workspace}
        renderTask={renderTask}
      />
    );
  if (detail) {
    const info = (
      <>
        <Button
          className="-ml-3"
          variant="ghost"
          onClick={() => setDetail(null)}
        >
          <span aria-hidden>←</span> Back to {section.toLowerCase()}
        </Button>
        <WorkspaceResults
          operation={detail.operation}
          data={detail.data}
          busy={busy}
        />
      </>
    );
    if (detail.related && connection)
      return (
        <RelatedTasks
          {...detail.related}
          project={project}
          connection={connection}
          renderTask={renderTask}
          workspace={workspace}
        >
          {info}
        </RelatedTasks>
      );
    return (
      <article className="mx-auto max-w-3xl space-y-4 p-4 text-sm [overflow-wrap:anywhere]">
        {info}
      </article>
    );
  }
  const tab = section === "Workflows" ? "workflow" : section.toLowerCase();
  const projectUrl = connection
    ? `${connection.url}/projects/${encodeURIComponent(project)}?tab=${tab}`
    : "";
  if (reader)
    return (
      <PageReader
        page={reader}
        project={project}
        url={projectUrl}
        onBack={() => setReader(null)}
      />
    );
  const listingPages = operation === "list-pages";
  return (
    <section className="mx-auto max-w-6xl space-y-4 p-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{section}</h1>
        {connection && project && requiresProject && (
          <a
            className="ml-auto text-sm text-muted-foreground hover:underline"
            href={projectUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open in Bureaucat
          </a>
        )}
      </div>
      <div
        className={
          !requiresProject
            ? "grid gap-2"
            : compact
              ? "grid grid-cols-[1fr_min(42%,13rem)] items-end gap-2"
              : "flex flex-wrap items-end gap-2"
        }
      >
        {requiresProject && (
          <label className="grid min-w-0 flex-auto gap-1 text-sm">
            <span className={compact ? "sr-only" : ""}>Project</span>
            <ProjectPicker
              projects={projects}
              project={project}
              disabled={busy}
              onChange={setProject}
              onMore={more ? () => setProjectPage((p) => p + 1) : undefined}
              className={control + " truncate"}
            />
          </label>
        )}
        <label className="grid min-w-0 max-w-full gap-1 text-sm">
          <span className={compact ? "sr-only" : ""}>Operation</span>
          <select
            aria-label="Operation"
            className={control + " truncate"}
            disabled={busy}
            value={operation}
            onChange={(e) => setOperation(e.target.value)}
          >
            {operations
              .filter((o) => belongs(o.name, section))
              .map((o) => (
                <option key={o.name} value={o.name}>
                  {o.name === defaults[section] &&
                  section !== "More" &&
                  section !== "Pages"
                    ? "Overview"
                    : o.title}
                  {o.write ? " (change)" : ""}
                </option>
              ))}
          </select>
        </label>
      </div>
      {listingPages ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Input
            type="search"
            aria-label="Search pages"
            placeholder="Search pages"
            maxLength={200}
            value={values.q ?? ""}
            className="min-w-0 text-sm"
            onChange={(e) => setValues({ q: e.target.value })}
          />
          <Button variant="outline" disabled={!project || busy}>
            {values.q ? "Search" : "Refresh"}
          </Button>
        </form>
      ) : (
        <>
          {!compact && (
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {op.description}
            </p>
          )}
          <form
            key={operation}
            className={
              compact && !showOptions
                ? "flex flex-wrap items-center justify-between gap-2"
                : "space-y-3"
            }
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {fields.length > 0 && (
              <div
                className={
                  compact && showOptions
                    ? "rounded-lg border border-border p-3"
                    : ""
                }
              >
                {compact && (
                  <button
                    type="button"
                    aria-expanded={showOptions}
                    className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground"
                    onClick={() => setShowOptions((v) => !v)}
                  >
                    {showOptions
                      ? "▾ Hide options"
                      : "▸ Filters and pagination"}{" "}
                    {Object.values(values).filter(Boolean).length || ""}
                  </button>
                )}
                {(!compact || showOptions) && (
                  <div className={compact ? "mt-3" : ""}>
                    <div
                      className="grid gap-3"
                      style={{
                        gridTemplateColumns:
                          "repeat(auto-fit,minmax(min(100%,18rem),1fr))",
                      }}
                    >
                      {fields.map((p) => (
                        <label
                          key={p.name}
                          className="grid min-w-0 max-w-full gap-1 text-sm"
                        >
                          {label(p.name)}
                          {p.required ? " *" : ""}
                          {("enum" in p && p.enum) || p.type === "boolean" ? (
                            <select
                              className={control}
                              required={p.required}
                              value={values[p.name] ?? ""}
                              onChange={(e) =>
                                setValues((v) => ({
                                  ...v,
                                  [p.name]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Use default</option>
                              {(p.type === "boolean"
                                ? ["true", "false"]
                                : (("enum" in p ? p.enum : []) ?? [])
                              ).map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          ) : ["content", "description"].includes(p.name) ||
                            p.type.startsWith("object") ? (
                            <textarea
                              className={control + " min-h-28"}
                              maxLength={24000}
                              required={p.required}
                              value={values[p.name] ?? ""}
                              onChange={(e) =>
                                setValues((v) => ({
                                  ...v,
                                  [p.name]: e.target.value,
                                }))
                              }
                            />
                          ) : (
                            <Input
                              {...(p.name === "project_key"
                                ? {
                                    pattern: "[A-Z0-9]{2,10}",
                                    "aria-label": "Project key",
                                  }
                                : {})}
                              type={p.type === "integer" ? "number" : "text"}
                              required={p.required}
                              maxLength={24000}
                              value={values[p.name] ?? ""}
                              onChange={(e) =>
                                setValues((v) => ({
                                  ...v,
                                  [p.name]:
                                    p.name === "project_key"
                                      ? e.target.value.toUpperCase()
                                      : e.target.value,
                                }))
                              }
                            />
                          )}
                          <span className="text-xs text-muted-foreground">
                            {p.description}
                            {p.type.endsWith("[]") && p.type !== "object[]"
                              ? " Separate values with commas."
                              : ""}
                            {p.type.startsWith("object") ? " Enter JSON." : ""}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {op.write && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Apply {op.title.toLowerCase()}
                {creatingProject
                  ? " " + (values.project_key ?? "")
                  : requiresProject
                    ? " to " + project
                    : ""}
                .{" "}
                {operation.startsWith("delete-") ||
                operation.startsWith("remove-")
                  ? "This removes existing data."
                  : ""}
              </label>
            )}
            <Button
              variant={compact ? "outline" : "default"}
              size={compact ? "sm" : "default"}
              disabled={
                busy ||
                (!project && requiresProject) ||
                (op.write && !confirmed)
              }
            >
              {busy
                ? "Loading…"
                : op.write
                  ? "Apply change"
                  : compact
                    ? showOptions
                      ? "Apply options"
                      : "Refresh"
                    : "Refresh / read"}
            </Button>
          </form>
        </>
      )}
      {busy && !op.write && (listingPages || data !== undefined) && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading…
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {listingPages && data !== undefined ? (
        <PageList
          rows={collection ?? []}
          busy={busy}
          onOpen={(page_number) => void readRecord("get-page", { page_number })}
        />
      ) : (
        data !== undefined && (
          <div className="@container min-w-0 text-sm">
            <WorkspaceResults
              operation={operation}
              data={data}
              busy={busy}
              onOpen={readRecord}
            />
          </div>
        )
      )}
    </section>
  );
}

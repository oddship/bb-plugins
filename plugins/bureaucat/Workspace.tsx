import { RichText } from "./RichText.js";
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
function label(s: string) {
  if (s === "q") return "Search";
  return s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}
export function RecordView({
  value,
  depth = 0,
}: {
  value: unknown;
  depth?: number;
}) {
  if (value === null || value === undefined)
    return <span className="text-muted-foreground">None</span>;
  if (typeof value !== "object")
    return (
      <span className="whitespace-pre-wrap break-words">
        {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
      </span>
    );
  if (depth > 6)
    return <span>Open this record in Bureaucat for more detail.</span>;
  if (Array.isArray(value))
    return value.length ? (
      <div className="space-y-3">
        {value.map((v, i) => (
          <article key={i} className="rounded border border-border p-3">
            <RecordView value={v} depth={depth + 1} />
          </article>
        ))}
      </div>
    ) : (
      <p className="text-muted-foreground">No records found.</p>
    );
  return (
    <dl className="space-y-2">
      {Object.entries(value).map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium text-muted-foreground">
            {label(k)}
          </dt>
          <dd>
            {k === "content" && typeof v === "string" ? (
              <RichText content={v} />
            ) : (
              <RecordView value={v} depth={depth + 1} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function StatsView({ data }: { data: Record<string, any> }) {
  const totals = data.totals ?? {};
  const states = Array.isArray(data.tasks_by_state) ? data.tasks_by_state : [];
  const workload = Array.isArray(data.workload) ? data.workload : [];
  const maxCount = Math.max(1, ...states.map((v: any) => Number(v.count) || 0));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.entries(totals).map(([key, value]) => (
          <article key={key} className="rounded-lg border border-border p-4">
            <p className="text-sm text-muted-foreground">{label(key)}</p>
            <p className="text-2xl font-semibold">{String(value)}</p>
          </article>
        ))}
      </div>
      <h2 className="font-medium">Tasks by state</h2>
      {states.map((row: any, i: number) => (
        <div key={i} className="space-y-1">
          <div className="flex justify-between text-sm">
            <span>{row.name}</span>
            <span>{row.count}</span>
          </div>
          <progress
            className="h-3 w-full"
            max={maxCount}
            value={row.count}
            aria-label={row.name}
          />
        </div>
      ))}
      <h2 className="font-medium">Member workload</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th>Member</th>
              <th>Open tasks</th>
            </tr>
          </thead>
          <tbody>
            {workload.map((row: any, i: number) => (
              <tr key={i} className="border-t border-border">
                <td className="py-2">{row.username}</td>
                <td>{row.open_tasks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary className="cursor-pointer text-sm">
          All statistics and activity
        </summary>
        <RecordView value={data} />
      </details>
    </div>
  );
}
export function WorkspaceSection({
  section,
  workspace,
}: {
  section: string;
  workspace: React.RefObject<HTMLDivElement | null>;
}) {
  const [reader, setReader] = useState<Page | null>(null);
  const savedScroll = useRef(0);
  useLayoutEffect(() => {
    if (workspace.current)
      workspace.current.scrollTop = reader ? 0 : savedScroll.current;
  }, [reader, workspace]);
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
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => setConfirmed(false), [values]);
  const op = operations.find((o) => o.name === operation)!;
  const requiresProject = op.params.some((p) => p.name === "project_key");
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
  useEffect(() => {
    setValues({});
    setData(undefined);
    setError("");
    setConfirmed(false);
    setNotice("");
  }, [operation, project]);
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
  }, [rpc, connection?.hostId, project, operation]);
  async function submit() {
    if (!connection || busy) return;
    setBusy(true);
    setError("");
    setData(undefined);
    setNotice("");
    try {
      const params: Record<string, any> = {};
      for (const p of op.params) {
        if (p.name === "project_key") {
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
      if (operation === "get-page") openPage(result.data);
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
          params: { project_key: project, ...params },
          confirm: false,
        },
      });
      if (operation === "get-page") openPage(result.data);
      else setData(result.data);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const resource = (
    {
      Pages: ["pages", "page_number", "get-page"],
      Cycles: ["cycles", "cycle_id", "get-cycle"],
      Modules: ["modules", "module_id", "get-module"],
      Views: ["views", "slug", "get-view"],
    } as Record<string, string[]>
  )[section];
  const collection =
    resource && operation.startsWith("list-")
      ? Array.isArray(data)
        ? data
        : data && typeof data === "object"
          ? (data as Record<string, unknown>)[resource[0]]
          : null
      : null;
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
        {connection && project && (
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
          listingPages
            ? "grid grid-cols-[1fr_min(42%,13rem)] items-end gap-2"
            : "flex flex-wrap items-end gap-2"
        }
      >
        <label className="grid min-w-0 flex-auto gap-1 text-sm">
          <span className={listingPages ? "sr-only" : ""}>Project</span>
          <ProjectPicker
            projects={projects}
            project={project}
            disabled={busy}
            onChange={setProject}
            onMore={more ? () => setProjectPage((p) => p + 1) : undefined}
            className={control + " truncate"}
          />
        </label>
        <label className="grid min-w-0 max-w-full gap-1 text-sm">
          <span className={listingPages ? "sr-only" : ""}>Operation</span>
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
                  {o.title}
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
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">
            {op.description}
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(min(100%,18rem),1fr))",
              }}
            >
              {op.params
                .filter((p) => p.name !== "project_key")
                .map((p) => (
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
                          setValues((v) => ({ ...v, [p.name]: e.target.value }))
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
                          setValues((v) => ({ ...v, [p.name]: e.target.value }))
                        }
                      />
                    ) : (
                      <Input
                        type={p.type === "integer" ? "number" : "text"}
                        required={p.required}
                        maxLength={24000}
                        value={values[p.name] ?? ""}
                        onChange={(e) =>
                          setValues((v) => ({ ...v, [p.name]: e.target.value }))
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
            {op.write && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Apply {op.title.toLowerCase()} to {project}.{" "}
                {operation.startsWith("delete-") ||
                operation.startsWith("remove-")
                  ? "This removes existing data."
                  : ""}
              </label>
            )}
            <Button
              disabled={
                busy ||
                (!project && requiresProject) ||
                (op.write && !confirmed)
              }
            >
              {busy ? "Loading…" : op.write ? "Apply change" : "Refresh / read"}
            </Button>
          </form>
        </>
      )}
      {busy && listingPages && data === undefined && (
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
          <div className="rounded-lg border border-border p-4">
            {operation === "get-project-stats" &&
            data &&
            typeof data === "object" &&
            !Array.isArray(data) ? (
              <StatsView data={data as Record<string, any>} />
            ) : Array.isArray(collection) ? (
              <div className="space-y-3">
                {collection.length === 0 ? (
                  <p>No records found.</p>
                ) : (
                  collection.map((row: any, i: number) => (
                    <article
                      key={row.id ?? i}
                      className="space-y-2 rounded border border-border p-4"
                    >
                      <h2 className="font-medium">{row.title ?? row.name}</h2>
                      {row.status && (
                        <p className="text-sm">{label(row.status)}</p>
                      )}
                      {row.start_date && (
                        <p className="text-sm">
                          {row.start_date} to {row.end_date}
                        </p>
                      )}
                      {typeof row.total_tasks === "number" && (
                        <p className="text-sm">
                          {row.completed_tasks ?? 0} of {row.total_tasks} tasks
                          completed
                        </p>
                      )}
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void readRecord(resource[2], {
                            [resource[1]]: row[resource[1]] ?? row.id,
                          })
                        }
                      >
                        Read details
                      </Button>
                      <details>
                        <summary className="cursor-pointer text-sm">
                          Record information
                        </summary>
                        <RecordView value={row} />
                      </details>
                    </article>
                  ))
                )}
              </div>
            ) : (
              <RecordView value={data} />
            )}
          </div>
        )
      )}
    </section>
  );
}

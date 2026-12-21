import { useState } from "react";
import { Input } from "@/components/ui/input";
import { RichText, Timestamp } from "./RichText.js";

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : "";
export function label(s: string) {
  return s === "q"
    ? "Search"
    : s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}
function date(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  const d = new Date(raw.slice(0, 10));
  return Number.isNaN(d.getTime())
    ? raw
    : d.toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" });
}

const secondary =
  /^(id|.*_id|.*_ids|created_by|updated_by|avatar_url|filter_tree|position|version)$/;
function Fields({ row, depth }: { row: Row; depth: number }) {
  const fields = Object.entries(row);
  function render(technical: boolean) {
    return (
      <dl
        className="grid gap-x-4 gap-y-3 text-sm"
        style={{
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,13rem),1fr))",
        }}
      >
        {fields
          .filter(([key]) => secondary.test(key) === technical)
          .map(([key, v]) => {
            const rich =
              typeof v === "string" && ["content", "description"].includes(key);
            const wide = rich || (v && typeof v === "object");
            return (
              <div
                key={key}
                className={wide ? "col-span-full min-w-0" : "min-w-0"}
              >
                <dt className="mb-1 text-xs text-muted-foreground">
                  {label(key)}
                </dt>
                <dd>
                  {rich && v ? (
                    <RichText content={v} />
                  ) : typeof v === "string" && key.endsWith("_at") ? (
                    <Timestamp value={v} />
                  ) : typeof v === "string" && key.endsWith("_date") ? (
                    date(v)
                  ) : (
                    <RecordView value={v} depth={depth + 1} />
                  )}
                </dd>
              </div>
            );
          })}
      </dl>
    );
  }
  return (
    <div className="space-y-3">
      {render(false)}
      {fields.some(([key]) => secondary.test(key)) && (
        <details>
          <summary className="mb-2 cursor-pointer text-xs text-muted-foreground">
            Technical details
          </summary>
          {render(true)}
        </details>
      )}
    </div>
  );
}

export function RecordView({
  value,
  depth = 0,
}: {
  value: unknown;
  depth?: number;
}) {
  if (value == null || value === "")
    return <span className="text-muted-foreground">None</span>;
  if (typeof value !== "object")
    return (
      <span className="whitespace-pre-wrap">
        {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
      </span>
    );
  if (depth > 6)
    return <span>Open this record in Bureaucat for more detail.</span>;
  if (Array.isArray(value))
    return value.length ? (
      <div className="space-y-2">
        {value.map((v, i) => (
          <div key={i} className="border-l-2 border-border pl-3">
            <RecordView value={v} depth={depth + 1} />
          </div>
        ))}
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">No records found.</p>
    );
  return <Fields row={value as Row} depth={depth} />;
}

function Stats({ data }: { data: Row }) {
  const totals = isRow(data.totals) ? data.totals : {};
  const states = Array.isArray(data.tasks_by_state)
    ? data.tasks_by_state.filter(isRow)
    : [];
  const people = Array.isArray(data.workload)
    ? data.workload.filter(isRow)
    : [];
  const maxCount = Math.max(1, ...states.map((row) => Number(row.count) || 0));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
        {Object.entries(totals).map(([k, v]) => (
          <div key={k} className="rounded-lg bg-muted/60 p-3">
            <p className="text-xs text-muted-foreground">{label(k)}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {typeof v === "number" ? v.toLocaleString() : text(v)}
            </p>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-6 @2xl:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-semibold">Tasks by state</h2>
          {states.length === 0 && <p>No task counts yet.</p>}
          {states.map((r, i) => (
            <div key={i}>
              <div className="flex justify-between gap-2">
                <span>{text(r.name)}</span>
                <span>{text(r.count)}</span>
              </div>
              <progress
                className="block h-2 w-full accent-sky-500"
                max={maxCount}
                value={Number(r.count) || 0}
                aria-label={text(r.name)}
              />
            </div>
          ))}
        </section>
        <section>
          <h2 className="mb-3 font-semibold">Member workload</h2>
          {people.length === 0 ? (
            <p>No workload data.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th>Member</th>
                  <th className="text-right">Open tasks</th>
                </tr>
              </thead>
              <tbody>
                {people.map((r, i) => (
                  <tr className="border-b border-border" key={i}>
                    <td className="py-2">@{text(r.username)}</td>
                    <td className="text-right tabular-nums">
                      {text(r.open_tasks)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <details>
        <summary className="mb-3 cursor-pointer text-muted-foreground">
          All statistics and activity
        </summary>
        <RecordView value={data} />
      </details>
    </div>
  );
}

function Summary({ row }: { row: Row }) {
  const name = [text(row.first_name), text(row.last_name)]
    .filter(Boolean)
    .join(" ");
  const title =
    text(row.title) ||
    text(row.name) ||
    name ||
    text(row.username) ||
    text(row.slug);
  const badge =
    text(row.status) ||
    text(row.role) ||
    text(row.visibility) ||
    text(row.state_type);
  const meta = [
    text(row.workspace_key),
    text(row.project_key),
    name && row.username ? "@" + text(row.username) : "",
    row.deactivated === true ? "Deactivated" : "",
    row.is_default === true ? "Default" : "",
    [date(row.start_date), date(row.end_date)].filter(Boolean).join(" to "),
    typeof row.project_count === "number"
      ? row.project_count + " projects"
      : "",
    typeof row.member_count === "number" ? row.member_count + " members" : "",
    row.group_by ? "Group by " + text(row.group_by).replaceAll("_", " ") : "",
    row.task_number ? "Task " + text(row.task_number) : "",
  ].filter(Boolean);
  return (
    <span className="min-w-0 flex-1 space-y-1.5">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-semibold">{title}</span>
        {badge && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
            {label(badge)}
          </span>
        )}
      </span>
      {meta.length > 0 && (
        <span className="block text-xs leading-relaxed text-muted-foreground">
          {meta.join(" · ")}
        </span>
      )}
      {typeof row.total_tasks === "number" && (
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <progress
            aria-label="Completed tasks"
            className="h-2 w-24 accent-emerald-500"
            max={row.total_tasks || 1}
            value={Number(row.completed_tasks) || 0}
          />
          {text(row.completed_tasks) || "0"} of {row.total_tasks} tasks complete
        </span>
      )}
    </span>
  );
}

const resources: Record<string, [string, string, string]> = {
  "list-cycles": ["cycles", "cycle_id", "get-cycle"],
  "list-all-cycles": ["cycles", "cycle_id", "get-cycle"],
  "list-modules": ["modules", "module_id", "get-module"],
  "list-views": ["views", "slug", "get-view"],
  "list-workspaces": ["workspaces", "workspace_key", "get-workspace"],
};
export function WorkspaceResults({
  operation,
  data,
  busy,
  onOpen,
}: {
  operation: string;
  data: unknown;
  busy: boolean;
  onOpen?: (op: string, params: Record<string, string>) => void;
}) {
  const [query, setQuery] = useState("");
  if (operation === "get-project-stats" && isRow(data))
    return <Stats data={data} />;
  if (operation === "get-workflow" && isRow(data)) {
    const { configured, enabled, states, transitions, ...rest } = data;
    return (
      <div className="space-y-4">
        <header className="rounded-xl bg-muted/60 p-4">
          <h2 className="font-semibold">
            {!configured
              ? "No custom workflow"
              : enabled
                ? "Workflow enabled"
                : "Workflow disabled"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {configured
              ? [
                  Array.isArray(states) ? states.length + " states" : "",
                  Array.isArray(transitions)
                    ? transitions.length + " transitions"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "Choose List states to see the project’s task states."}
          </p>
        </header>
        {Array.isArray(states) && states.length > 0 ? (
          <WorkspaceResults operation="list-states" data={states} busy={busy} />
        ) : null}
        {Array.isArray(transitions) && transitions.length > 0 ? (
          <details>
            <summary className="cursor-pointer">Transitions</summary>
            <RecordView value={transitions} />
          </details>
        ) : null}
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            Workflow information
          </summary>
          <RecordView
            value={{ configured, enabled, states, transitions, ...rest }}
          />
        </details>
      </div>
    );
  }
  const spec = resources[operation];
  const key =
    spec?.[0] ??
    (
      {
        "list-project-members": "members",
        "list-states": "states",
        "list-labels": "labels",
        "list-templates": "templates",
      } as Record<string, string>
    )[operation];
  const rows = Array.isArray(data)
    ? data
    : isRow(data) && key
      ? data[key]
      : undefined;
  if (
    (key ||
      operation === "list-module-members" ||
      operation === "list-workspace-members") &&
    Array.isArray(rows) &&
    rows.every((r) => isRow(r) && (r.title || r.name || r.username || r.slug))
  ) {
    if (!rows.length)
      return (
        <p className="py-6 text-center text-muted-foreground">
          No {key || "records"} found.
        </p>
      );
    const members = operation.endsWith("-members");
    const visible = members
      ? rows.filter((row) =>
          [row.first_name, row.last_name, row.username, row.role]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
      : rows;
    return (
      <div className="border-t border-border">
        {members && (
          <div className="my-3 flex items-center gap-3">
            <Input
              type="search"
              className="min-w-0 text-sm"
              placeholder="Find a member or role"
              aria-label="Find a member or role"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="shrink-0 text-xs text-muted-foreground">
              {visible.length} of {rows.length}
            </span>
          </div>
        )}
        {!visible.length && <p>No members match your search.</p>}
        {isRow(data) && typeof data.total === "number" && (
          <p className="py-2 text-xs text-muted-foreground">
            {data.total} {key} · Page {text(data.page) || 1} of{" "}
            {text(data.total_pages) || 1}
          </p>
        )}
        {visible.map((row, i) => {
          const id =
            spec &&
            text(
              row[spec[1]] ?? (spec[1].endsWith("_id") ? row.id : undefined),
            );
          const style =
            "flex w-full cursor-pointer list-none items-center gap-2 rounded-md px-2 py-3 text-left hover:bg-muted/50";
          return (
            <article className="border-b border-border" key={text(row.id) || i}>
              {onOpen && id ? (
                <button
                  type="button"
                  className={style}
                  disabled={busy}
                  onClick={() => onOpen(spec[2], { [spec[1]]: id })}
                >
                  <Summary row={row} />
                  <span aria-hidden>›</span>
                </button>
              ) : (
                <details className="group">
                  <summary className={style}>
                    <Summary row={row} />
                    <span aria-hidden className="group-open:rotate-90">
                      ›
                    </span>
                  </summary>
                  <div className="p-3">
                    <RecordView value={row} />
                  </div>
                </details>
              )}
            </article>
          );
        })}
      </div>
    );
  }
  if (isRow(data) && (text(data.name) || text(data.title))) {
    const heading = text(data.title) ? "title" : "name";
    const { [heading]: title, ...fields } = data;
    const description =
      typeof fields.description === "string" ? fields.description : "";
    if (description) delete fields.description;
    const related = operation === "get-module" || operation === "get-cycle";
    return (
      <article className="space-y-4">
        {related ? (
          <div>
            <Summary row={data} />
          </div>
        ) : (
          <h2 className="text-xl font-semibold">{text(title)}</h2>
        )}
        {typeof description === "string" && description.trim() && (
          <RichText content={description} />
        )}
        {related ? (
          <details>
            <summary className="mb-2 cursor-pointer text-muted-foreground">
              {operation === "get-module" ? "Module" : "Cycle"} information
            </summary>
            <RecordView value={fields} />
          </details>
        ) : (
          <div className="border-t border-border pt-4">
            <RecordView value={fields} />
          </div>
        )}
      </article>
    );
  }
  return <RecordView value={data} />;
}

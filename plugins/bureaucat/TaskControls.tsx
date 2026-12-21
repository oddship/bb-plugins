import { useEffect, useState } from "react";
import { Input } from "./components/ui/input.js";
import { Button } from "./components/ui/button.js";
import {
  taskIdPattern,
  priorities,
  sorts,
  type TaskFilters,
  type SortKey,
} from "./model.js";
const control =
  "max-w-full rounded-md border border-border bg-background px-3 py-2 text-sm";
export function TaskControls({
  project,
  filters,
  onChange,
  perPage,
  onPageSize,
  busy,
  onOpen,
}: {
  project: string;
  filters: TaskFilters;
  onChange: (f: TaskFilters) => void;
  perPage: number;
  onPageSize: (n: number) => void;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [expanded, setExpanded] = useState(false);
  const id = draft.q?.trim().toUpperCase() ?? "";
  const active = Object.entries(filters).filter(
    ([k, v]) =>
      !["direction", "sort", "q"].includes(k) && v !== undefined && v !== "",
  );
  const sorted = filters.sort && filters.sort !== "default";
  // Sorting should not discard filters the user is still editing.
  const appliedFilterKey = JSON.stringify([
    filters.q,
    filters.state,
    filters.priority,
    filters.label,
    filters.assignedTo,
    filters.createdBy,
    filters.stateId,
    filters.fromDate,
    filters.toDate,
  ]);
  useEffect(() => setDraft(filters), [project, appliedFilterKey]);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onChange({
          ...draft,
          sort: filters.sort,
          direction: filters.direction,
        });
      }}
    >
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            type="search"
            disabled={busy}
            aria-label="Search tasks"
            placeholder="Search or enter task ID"
            className="pr-10 text-sm"
            maxLength={200}
            value={draft.q ?? ""}
            onChange={(e) => setDraft((v) => ({ ...v, q: e.target.value }))}
          />
          <button
            type="submit"
            aria-label="Search"
            title="Search"
            className="absolute inset-y-0 right-0 grid w-9 cursor-pointer place-items-center text-muted-foreground hover:text-foreground"
            disabled={busy}
          >
            <svg
              aria-hidden
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="8" cy="8" r="6" />
              <path d="m13 13 5 5" />
            </svg>
          </button>
        </div>
        <Button
          type="button"
          variant="outline"
          className="px-3"
          aria-expanded={expanded}
          aria-label="Filters and sorting"
          onClick={() => setExpanded((v) => !v)}
        >
          <svg
            aria-hidden
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M1 6h4m4 0h10M1 14h10m4 0h4" />
            <circle cx="7" cy="6" r="2" />
            <circle cx="13" cy="14" r="2" />
          </svg>
          <span className="hidden @sm:inline">Filters</span>
          {active.length > 0 && active.length}
        </Button>
      </div>
      {taskIdPattern.test(id) && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy}
          className="max-w-full"
          onClick={() => onOpen(id)}
        >
          Open task <span className="truncate">{id}</span> ↗
        </Button>
      )}
      {!expanded && (active.length > 0 || filters.q || sorted) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {filters.q && (
            <span className="max-w-full truncate">Search “{filters.q}”</span>
          )}
          {active.map(([key, v]) => (
            <span
              className="max-w-full truncate rounded-md bg-muted px-2 py-1"
              key={key}
            >
              {key.replace(/[A-Z]/g, (m) => " " + m.toLowerCase())} ·{" "}
              {key === "priority" ? priorities[Number(v)] : v}
            </span>
          ))}
          {sorted && (
            <span>
              Sort by {filters.sort} {filters.direction === "desc" ? "↓" : "↑"}
            </span>
          )}
          {(active.length > 0 || filters.q) && (
            <button
              type="button"
              className="cursor-pointer underline"
              onClick={() =>
                onChange({ sort: filters.sort, direction: filters.direction })
              }
            >
              Clear filters
            </button>
          )}
        </div>
      )}
      {expanded && (
        <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 text-sm">
              State
              <select
                className={control + " block"}
                aria-label="State"
                disabled={busy}
                value={draft.state ?? ""}
                onChange={(e) =>
                  setDraft((v) => ({ ...v, state: e.target.value }))
                }
              >
                {[
                  "",
                  "backlog",
                  "unstarted",
                  "started",
                  "completed",
                  "cancelled",
                ].map((v) => (
                  <option key={v} value={v}>
                    {v || "All states"}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-sm">
              Priority
              <select
                className={control + " block"}
                aria-label="Filter priority"
                disabled={busy}
                value={draft.priority ?? ""}
                onChange={(e) =>
                  setDraft((v) => ({
                    ...v,
                    priority:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  }))
                }
              >
                <option value="">Any priority</option>
                {priorities.map((p, i) => (
                  <option key={i} value={i}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {project && (
            <details>
              <summary className="cursor-pointer text-sm">More filters</summary>
              <div
                className="mt-3 grid gap-3"
                style={{
                  gridTemplateColumns:
                    "repeat(auto-fit,minmax(min(100%,14rem),1fr))",
                }}
              >
                <label className="min-w-0 text-sm">
                  Label name
                  <Input
                    aria-label="Label filter"
                    disabled={busy}
                    maxLength={200}
                    value={draft.label ?? ""}
                    onChange={(e) =>
                      setDraft((v) => ({ ...v, label: e.target.value }))
                    }
                  />
                </label>
                {project && (
                  <>
                    {(
                      [
                        ["assignedTo", "Assignee"],
                        ["createdBy", "Creator"],
                        ["stateId", "Workflow state ID"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="min-w-0 text-sm">
                        {label}
                        <Input
                          aria-label={label}
                          disabled={busy}
                          placeholder={
                            key === "stateId" ? "UUID" : "Username or user ID"
                          }
                          value={draft[key] ?? ""}
                          onChange={(e) =>
                            setDraft((v) => ({
                              ...v,
                              [key]: e.target.value || undefined,
                            }))
                          }
                        />
                      </label>
                    ))}
                    <label className="min-w-0 text-sm">
                      Created from
                      <Input
                        type="date"
                        aria-label="Created from"
                        disabled={busy}
                        max={draft.toDate || undefined}
                        value={draft.fromDate ?? ""}
                        onChange={(e) =>
                          setDraft((v) => ({
                            ...v,
                            fromDate: e.target.value || undefined,
                          }))
                        }
                      />
                    </label>
                    <label className="min-w-0 text-sm">
                      Created through
                      <Input
                        type="date"
                        aria-label="Created through"
                        disabled={busy}
                        min={draft.fromDate || undefined}
                        value={draft.toDate ?? ""}
                        onChange={(e) =>
                          setDraft((v) => ({
                            ...v,
                            toDate: e.target.value || undefined,
                          }))
                        }
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">
                      Use IDs from Technical IDs or Bureaucat. Dates refer to
                      creation dates in UTC.
                    </p>
                  </>
                )}
              </div>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="min-w-0 text-sm">
              Sort
              <select
                aria-label="Sort tasks"
                className={control + " block"}
                disabled={busy}
                value={filters.sort ?? "default"}
                onChange={(e) => {
                  const sort = e.target.value as SortKey;
                  onChange({
                    ...filters,
                    sort,
                    direction: [
                      "priority",
                      "comments",
                      "created",
                      "updated",
                    ].includes(sort)
                      ? "desc"
                      : "asc",
                  });
                }}
              >
                {sorts
                  .filter((v) => project || !["created", "updated"].includes(v))
                  .map((v) => (
                    <option key={v} value={v}>
                      {
                        {
                          default: "Service order",
                          title: "Title",
                          priority: "Priority",
                          state: "State",
                          number: "Task number",
                          comments: "Comment count",
                          created: "Created",
                          updated: "Updated",
                        }[v]
                      }
                    </option>
                  ))}
              </select>
            </label>
            {filters.sort && filters.sort !== "default" && (
              <select
                aria-label="Sort direction"
                className={control}
                disabled={busy}
                value={filters.direction ?? "asc"}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    direction: e.target.value as "asc" | "desc",
                  })
                }
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            )}
            <label className="min-w-0 text-sm">
              Per page
              <select
                aria-label="Tasks per page"
                className={control + " block"}
                disabled={busy}
                value={perPage}
                onChange={(e) => onPageSize(Number(e.target.value))}
              >
                {[15, 30, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy}>Apply filters</Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => (
                setDraft({}),
                onChange({ sort: filters.sort, direction: filters.direction })
              )}
            >
              Clear filters
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

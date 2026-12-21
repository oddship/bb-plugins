import { z } from "zod";
import { priorities, taskIdPattern } from "./model.js";

export const taskRows = z
  .array(
    z.object({
      task_id: z.string().regex(taskIdPattern),
      title: z.string(),
      priority: z.number(),
      state_type: z.string(),
      state_name: z.string(),
      assignees: z.array(z.object({ username: z.string() })).nullish(),
      labels: z.array(z.object({ name: z.string() })).nullish(),
      comment_count: z.number().optional(),
      due_date: z.string().nullish(),
      start_date: z.string().nullish(),
      created_at: z.string().nullish(),
      updated_at: z.string().nullish(),
    }),
  )
  .nullable()
  .transform((rows) => rows ?? []);
type Row = z.infer<typeof taskRows>[number];

export const groupNames = {
  state: "state",
  state_type: "state type",
  priority: "priority",
  assignee: "assignee",
  label: "label",
  due_bucket: "due date",
  start_bucket: "start date",
  created_bucket: "creation date",
  updated_bucket: "update date",
};
type Group = keyof typeof groupNames;
export function isGrouping(value: string): value is Group {
  return Object.hasOwn(groupNames, value);
}

function calendarDay(date: Date) {
  // Use local calendar boundaries even when a day spans a DST change.
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
}
function dateGroup(
  t: Row,
  group: Exclude<
    Group,
    "state" | "state_type" | "priority" | "assignee" | "label"
  >,
  now: Date,
) {
  const field = (
    {
      due_bucket: "due_date",
      start_bucket: "start_date",
      created_bucket: "created_at",
      updated_bucket: "updated_at",
    } as const
  )[group];
  const raw = t[field];
  const date = raw
    ? new Date(raw.length === 10 ? raw + "T00:00:00" : raw)
    : null;
  if (!date || Number.isNaN(date.getTime())) return "No " + groupNames[group];
  const delta = calendarDay(date) - calendarDay(now);
  const weekday = (now.getDay() + 6) % 7;
  if (delta === 0) return "Today";
  if (field === "created_at" || field === "updated_at") {
    if (delta === -1) return "Yesterday";
    if (delta >= -weekday) return "This week";
    return delta > -now.getDate() ? "This month" : "Older";
  }
  if (delta < 0) {
    if (field === "start_date") return "Already started";
    return ["completed", "cancelled"].includes(t.state_type)
      ? "Past due date (closed)"
      : "Overdue";
  }
  if (delta < 7 - weekday) return "This week";
  return delta < 14 - weekday ? "Next week" : "Later";
}

function headings(t: Row, group: Group, now: Date): string[] {
  switch (group) {
    case "state":
      return [t.state_name];
    case "state_type":
      return [t.state_type.replace(/^./, (s) => s.toUpperCase())];
    case "priority":
      return [priorities[t.priority] ?? "None"];
    case "assignee":
      return t.assignees?.length
        ? t.assignees.map((a) => "@" + a.username)
        : ["Unassigned"];
    case "label":
      return t.labels?.length ? t.labels.map((l) => l.name) : ["No label"];
    default:
      return [dateGroup(t, group, now)];
  }
}
export function groupTasks(tasks: Row[], group: Group, now = new Date()) {
  const groups = new Map<string, Row[]>();
  for (const t of tasks) {
    for (const key of new Set(headings(t, group, now))) {
      const rows = groups.get(key);
      if (rows) rows.push(t);
      else groups.set(key, [t]);
    }
  }
  return groups;
}

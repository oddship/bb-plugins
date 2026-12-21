import test from "node:test";
import assert from "node:assert/strict";
import { groupTasks, taskRows, isGrouping, groupNames } from "./taskGroups.js";
import { operations } from "./operations.js";

const now = new Date(2026, 11, 16, 12); // Wednesday
const base = {
  task_id: "DEV-4",
  title: "Bug",
  priority: 2,
  state_name: "Doing",
  state_type: "started",
};
const rows = taskRows.parse([
  {
    ...base,
    assignees: [{ username: "kai" }, { username: "maya" }],
    labels: [{ name: "bug" }, { name: "ui" }],
    due_date: "2026-12-15",
    start_date: "2026-12-21",
    created_at: "2026-12-01",
    updated_at: "2026-12-15",
  },
  { ...base, task_id: "DEV-5" },
]);
test("saved board supports every catalog grouping and retains missing values", () => {
  const choices = operations
    .find((o) => o.name === "create-view")!
    .params.find((p) => p.name === "group_by")!;
  assert.deepEqual(
    Object.keys(groupNames).sort(),
    "enum" in choices ? [...(choices.enum ?? [])].sort() : [],
  );
  assert.equal(isGrouping("unknown"), false);
  const keys = (key: keyof typeof groupNames) => [
    ...groupTasks(rows, key, now).keys(),
  ];
  assert.deepEqual(keys("state"), ["Doing"]);
  assert.deepEqual(keys("state_type"), ["Started"]);
  assert.deepEqual(keys("priority"), ["Medium"]);
  assert.deepEqual(keys("assignee"), ["@kai", "@maya", "Unassigned"]);
  assert.deepEqual(keys("label"), ["bug", "ui", "No label"]);
  assert.deepEqual(keys("due_bucket"), ["Overdue", "No due date"]);
  assert.deepEqual(keys("start_bucket"), ["Next week", "No start date"]);
  assert.deepEqual(keys("created_bucket"), ["This month", "No creation date"]);
  assert.deepEqual(keys("updated_bucket"), ["Yesterday", "No update date"]);
});
test("calendar groups use local days and Monday weeks", () => {
  const dates = [
    "2026-12-15",
    "2026-12-16",
    "2026-12-20",
    "2026-12-21",
    "2026-12-28",
  ];
  const tasks = dates.map((date) => ({
    ...base,
    start_date: date,
    due_date: date,
  }));
  assert.deepEqual(
    [...groupTasks(tasks, "start_bucket", now).keys()],
    ["Already started", "Today", "This week", "Next week", "Later"],
  );
  assert.deepEqual(
    [...groupTasks(tasks, "due_bucket", now).keys()],
    ["Overdue", "Today", "This week", "Next week", "Later"],
  );
  assert.ok(
    !groupTasks(
      [{ ...tasks[0], state_type: "completed" }],
      "due_bucket",
      now,
    ).has("Overdue"),
  );
  const activity = [
    "2026-12-16",
    "2026-12-15",
    "2026-12-14",
    "2026-12-13",
    "2026-11-30",
  ].map((created_at) => ({ ...base, created_at }));
  assert.deepEqual(
    [...groupTasks(activity, "created_bucket", now).keys()],
    ["Today", "Yesterday", "This week", "This month", "Older"],
  );
});

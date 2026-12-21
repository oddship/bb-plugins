import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://bb.example/",
});
Object.defineProperty(globalThis, "window", {
  value: dom.window,
  configurable: true,
});
Object.defineProperty(globalThis, "document", {
  value: dom.window.document,
  configurable: true,
});
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
Object.assign(globalThis, {
  HTMLElement: dom.window.HTMLElement,
  MutationObserver: dom.window.MutationObserver,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { loadPluginApp, renderSlot } =
  await import("@get-bb/plugin-sdk/testing/app");
const { fireEvent, waitFor } = await import("@testing-library/react");
const { act } = await import("react");
const task = {
  id: "uuid1",
  task_id: "DEV-1",
  project_key: "DEV",
  task_number: 1,
  title: "Fix login",
  description:
    '<p>Task description</p><script>unsafe()</script><a href="javascript:alert(1)">bad link</a>',
  state_name: "Todo",
  state_type: "unstarted",
  priority: 0,
};
test("reads task details and prepares agent draft without a task write", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const writes: unknown[] = [];
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      context: { projectId: "p1", threadId: null },
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: (i: any) => {
          if (i.request.action === "projects")
            return { projects: [], page: 1, total: 0, total_pages: 0 };
          if (i.request.action === "mytasks")
            return { tasks: [task], page: 1, total: 1, total_pages: 1 };
          if (i.request.action === "task") return task;
          writes.push(i);
          return task;
        },
      },
    },
  );
  try {
    await slot.findByText("Fix login");
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: /Fix login/ }));
    });
    await slot.findByText("Task description");
    assert.equal(slot.getByText("bad link").getAttribute("href"), null);
    assert.equal(slot.container.querySelector("script"), null);
    await act(async () => {
      fireEvent.click(
        slot.getByRole("button", { name: "Work on this with an agent" }),
      );
    });
    assert.ok(JSON.stringify(slot.inspection.navigateCalls).includes("DEV-1"));
    assert.equal(writes.length, 0);
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Edit" }));
    });
    await slot.findByLabelText("Title");
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Title"), {
        target: { value: "Updated title" },
      });
      fireEvent.click(slot.getByRole("button", { name: "Save changes" }));
    });
    await slot.findByText("Task saved.");
    assert.equal(writes.length, 1);
  } finally {
    slot.lifecycle.unmount();
  }
});

test("thread sidebar opens tasks and returns from details to its list", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const tab = app.tabs.find(
    (
      t,
    ): t is Extract<
      (typeof app.tabs)[number],
      { context: { kind: "thread" }; availability: "action" }
    > =>
      t.id === "tasks" &&
      t.context.kind === "thread" &&
      t.availability === "action",
  )!;
  assert.equal(tab.availability, "action");
  assert.ok(app.newThreadPanelActions.some((t) => t.id === "tasks"));
  const slot = renderSlot(
    tab,
    { threadId: "t1", environment: null, params: {} },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: (i: any) =>
          i.request.action === "projects"
            ? { projects: [], page: 1, total: 0, total_pages: 0 }
            : i.request.action === "task"
              ? task
              : { tasks: [task], page: 1, total: 1, total_pages: 1 },
      },
    },
  );
  try {
    await slot.findByText("Fix login");
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: /Fix login/ }));
    });
    await slot.findByText("Task description");
    assert.equal(slot.queryByRole("region", { name: "Tasks" }), null);
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Back to tasks" }));
    });
    await slot.findByRole("region", { name: "Tasks" });
  } finally {
    slot.lifecycle.unmount();
  }
});

test("filter and sort controls send complete requests and reset pagination", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const reads: any[] = [];
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: (i: any) => {
          reads.push(i.request);
          return i.request.action === "projects"
            ? {
                projects: [
                  { id: "p1", project_key: "DEV", name: "Development" },
                ],
                page: 1,
                total: 1,
                total_pages: 1,
              }
            : {
                tasks: [task],
                page: i.request.page,
                total: 60,
                total_pages: 2,
              };
        },
      },
    },
  );
  try {
    await slot.findByText("Fix login");
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Next" }));
    });
    await waitFor(() =>
      assert.ok(reads.some((r) => r.action === "mytasks" && r.page === 2)),
    );
    await act(async () => {
      fireEvent.click(
        slot.getByRole("button", { name: "Filters and sorting" }),
      );
    });
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Filter priority"), {
        target: { value: "0" },
      });
      fireEvent.change(slot.getByLabelText("Search tasks"), {
        target: { value: "login" },
      });
    });
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Sort tasks"), {
        target: { value: "title" },
      });
    });
    await waitFor(() => assert.ok(reads.some((r) => r.sort === "title")));
    assert.equal(
      (slot.getByLabelText("Filter priority") as HTMLSelectElement).value,
      "0",
    );
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Apply filters" }));
    });
    await waitFor(() =>
      assert.ok(
        reads.some(
          (r) =>
            r.action === "mytasks" &&
            r.page === 1 &&
            r.priority === 0 &&
            r.q === "login",
        ),
      ),
    );
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Sort tasks"), {
        target: { value: "priority" },
      });
    });
    await waitFor(() =>
      assert.ok(
        reads.some(
          (r) =>
            r.sort === "priority" && r.direction === "desc" && r.priority === 0,
        ),
      ),
    );
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Tasks per page"), {
        target: { value: "100" },
      });
    });
    await waitFor(() =>
      assert.ok(reads.some((r) => r.perPage === 100 && r.page === 1)),
    );
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Clear filters" }));
    });
    await waitFor(() =>
      assert.ok(
        reads.at(-1).priority === undefined && reads.at(-1).sort === "priority",
      ),
    );
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Project"), {
        target: { value: "DEV" },
      });
    });
    await slot.findByLabelText("Created from");
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Assignee"), {
        target: { value: "alice" },
      });
      fireEvent.change(slot.getByLabelText("Created from"), {
        target: { value: "2026-10-01" },
      });
    });
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Apply filters" }));
    });
    await waitFor(() =>
      assert.ok(
        reads.some(
          (r) =>
            r.action === "tasks" &&
            r.assignedTo === "alice" &&
            r.fromDate === "2026-10-01",
        ),
      ),
    );
  } finally {
    slot.lifecycle.unmount();
  }
});

test("creation form sends initial workflow state, assignees and labels only on submit", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const writes: any[] = [];
  const uuid = "11111111-1111-4111-8111-111111111111";
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: (i: any) => {
          if (i.request.action === "projects")
            return {
              projects: [{ id: "p1", project_key: "DEV", name: "Development" }],
              page: 1,
              total: 1,
              total_pages: 1,
            };
          if (i.request.action === "task") return task;
          if (i.request.action === "create") {
            writes.push(i.request);
            return task;
          }
          return { tasks: [task], page: 1, total: 1, total_pages: 1 };
        },
      },
    },
  );
  try {
    await slot.findByRole("option", { name: "DEV · Development" });
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Project"), {
        target: { value: "DEV" },
      });
    });
    await slot.findByRole("button", { name: "New task" });
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "New task" }));
    });
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Title"), {
        target: { value: "New task title" },
      });
      fireEvent.change(slot.getByLabelText("Edit workflow state ID"), {
        target: { value: uuid },
      });
      fireEvent.change(slot.getByLabelText("Initial assignee IDs"), {
        target: { value: uuid },
      });
      fireEvent.change(slot.getByLabelText("Initial label IDs"), {
        target: { value: uuid },
      });
    });
    assert.equal(writes.length, 0);
    await act(async () => {
      fireEvent.click(slot.getByRole("button", { name: "Create task" }));
    });
    await waitFor(() => assert.equal(writes.length, 1));
    assert.equal(writes[0].stateId, uuid);
    assert.deepEqual(writes[0].assignees, [uuid]);
    assert.deepEqual(writes[0].labels, [uuid]);
  } finally {
    slot.lifecycle.unmount();
  }
});

test("Bureaucat sections read project pages and require confirmation for changes", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const requests: any[] = [];
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: (i: any) =>
          i.request.action === "projects"
            ? {
                projects: [
                  { id: "p1", project_key: "DEV", name: "Development" },
                ],
                page: 1,
                total: 1,
                total_pages: 1,
              }
            : { tasks: [], page: 1, total: 0, total_pages: 0 },
        api: (i: any) => {
          requests.push(i.request);
          return {
            data:
              i.request.operation === "list-pages"
                ? { pages: [{ page_number: 1, title: "Project handbook" }] }
                : i.request.operation === "get-page"
                  ? {
                      page_number: 1,
                      title: "Project handbook",
                      creator_username: "maya",
                      content:
                        '<h2>Labels</h2><table><tbody><tr><th>Scope</th></tr><tr><td><code>area/reports</code></td></tr></tbody></table><a href="https://example.com/docs">Guide</a><a href="javascript:bad()">Bad</a><script>bad()</script>',
                    }
                  : { title: "Created page" },
          };
        },
      },
    },
  );
  try {
    await act(async () => {
      fireEvent.click(await slot.findByRole("button", { name: "Pages" }));
    });
    await slot.findByRole("heading", { name: /Project handbook/ });
    assert.equal(requests[0].operation, "list-pages");
    fireEvent.change(slot.getByLabelText("Search pages"), {
      target: { value: "handbook" },
    });
    fireEvent.click(slot.getByRole("button", { name: "Search" }));
    fireEvent.click(
      await slot.findByRole("button", { name: /Project handbook/ }),
    );
    await slot.findByRole("heading", { name: "Labels" });
    assert.deepEqual(requests.at(-1), {
      operation: "get-page",
      params: { project_key: "DEV", page_number: 1 },
      confirm: false,
    });
    assert.equal(slot.getByRole("cell").textContent, "area/reports");
    assert.equal(slot.getByText("Guide").getAttribute("target"), "_blank");
    assert.equal(slot.getByText("Bad").getAttribute("href"), null);
    assert.equal(slot.container.querySelector("script"), null);
    assert.equal(slot.queryByLabelText("Operation"), null);
    fireEvent.click(slot.getByRole("button", { name: "Back to pages" }));
    assert.equal(
      (slot.getByLabelText("Search pages") as HTMLInputElement).value,
      "handbook",
    );
    await act(async () => {
      fireEvent.change(slot.getByLabelText("Operation"), {
        target: { value: "create-page" },
      });
    });
    const submit = slot.getByRole("button", { name: "Apply change" });
    assert.equal((submit as HTMLButtonElement).disabled, true);
    await act(async () => {
      fireEvent.change(slot.getByLabelText(/^Title/), {
        target: { value: "New handbook" },
      });
      fireEvent.click(slot.getByRole("checkbox"));
    });
    assert.equal((submit as HTMLButtonElement).disabled, false);
    await act(async () => {
      fireEvent.click(submit);
    });
    await slot.findByText("Created page");
    assert.deepEqual(requests.at(-1), {
      operation: "create-page",
      params: { project_key: "DEV", title: "New handbook" },
      confirm: true,
    });
  } finally {
    slot.lifecycle.unmount();
  }
});

test("chat task opens the requested detail outside the assigned list", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const directive = app.messageDirectives.find((d) => d.id === "bureaucat")!;
  const props = {
    attributes: { id: "dev-1" },
    source: '::bureaucat{id="dev-1"}',
    message: { id: "m1", threadId: "t1", turnId: null, projectId: null },
    openWorkspaceFile: null,
  };
  const link = renderSlot(directive, props, {
    experimental_panel: { openTab: () => true },
  });
  let params;
  try {
    assert.equal(link.experimental_panelCalls.length, 0);
    fireEvent.click(link.getByRole("button", { name: "DEV-1" }));
    const call = link.experimental_panelCalls[0];
    assert.ok(call.method === "openTab");
    assert.deepEqual(call.options.tab, {
      id: "tasks",
      context: { kind: "thread" },
      availability: "action",
    });
    assert.equal(call.options.title, task.task_id);
    params = call.options.params;
    assert.equal(params, task.task_id);
  } finally {
    link.lifecycle.unmount();
  }
  const tab = app.tabs.find(
    (
      t,
    ): t is Extract<
      typeof t,
      { context: { kind: "thread" }; availability: "action" }
    > =>
      t.id === "tasks" &&
      t.context.kind === "thread" &&
      t.availability === "action",
  )!;
  const requests: unknown[] = [];
  const page = renderSlot(
    tab,
    { threadId: "t1", environment: null, params },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        api: () => ({
          data: [
            {
              id: "m1",
              username: "alice",
              content: "See [the guide](https://example.com/guide).",
            },
          ],
        }),
        execute: ({ request }: any) => {
          if (request.action === "projects")
            return { projects: [], total_pages: 0 };
          if (request.action === "mytasks")
            return { tasks: [], total: 0, total_pages: 0 };
          requests.push(request);
          return task;
        },
      },
    },
  );
  try {
    await page.findByText("Task description");
    await page.findByRole("link", { name: "the guide" });
    assert.equal(page.queryByLabelText("Search tasks"), null);
    fireEvent.click(page.getByRole("button", { name: "Back to tasks" }));
    await page.findByRole("region", { name: "Tasks" });
    assert.deepEqual(requests, [{ action: "task", id: "DEV-1" }]);
  } finally {
    page.lifecycle.unmount();
  }
  for (const id of ["DEV-0", "https://example.com", "DEV-1"]) {
    const slot = renderSlot(
      directive,
      { ...props, attributes: { id }, source: id },
      {},
    );
    try {
      if (id === "DEV-1") {
        fireEvent.click(slot.getByRole("button"));
        assert.match(slot.getByRole("status").textContent ?? "", /Open task/);
      } else {
        assert.equal(slot.queryByRole("button"), null);
      }
    } finally {
      slot.lifecycle.unmount();
    }
  }
});

test("conversation retries, renders sanitized HTML and Markdown, and refreshes after a fixture post", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const long = "path/".repeat(1300);
  const sample = {
    ...task,
    title: "Prepare the staging rollout for the new billing service",
    state_name: "In progress",
    priority: 2,
    assignees: [{ username: "maya" }, { username: "arthur" }],
    labels: [{ name: "billing" }, { name: "staging" }, { name: "release" }],
    creator_username: "mira",
    created_at: "2026-06-11T12:45:00Z",
    updated_at: "2026-06-12T11:09:00Z",
    description:
      "Verify the migration on staging before enabling the new billing flow.",
  };
  const rows = [
    {
      id: "a",
      username: "maya",
      first_name: "Maya",
      last_name: "Roy",
      created_at: "2026-06-12T11:08:00Z",
      content:
        "**Staging is ready.** See the [rollout checklist](https://docs.example.com).\nPlease check the logs before enabling billing.",
    },
    {
      id: "b",
      username: "arthur",
      content:
        '<p>Logs <em>checked</em>.</p><img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:evil()">unsafe</a><pre>' +
        long +
        "</pre><p>" +
        long +
        "</p>",
    },
  ];
  let reads = 0,
    posts = 0;
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: ({ request: r }: any) => {
          if (r.action === "projects") return { projects: [] };
          if (r.action === "mytasks")
            return { tasks: [sample], total: 1, total_pages: 1 };
          if (r.action === "task") return sample;
          assert.deepEqual(r, {
            action: "comment",
            id: "DEV-1",
            content: "Thanks!",
          });
          posts++;
          return { id: "c", content: r.content };
        },
        api: async (input: any) => {
          assert.deepEqual(input, {
            hostId: "m1",
            request: {
              operation: "list-comments",
              params: { project_key: "DEV", task_number: 1 },
              confirm: false,
            },
          });
          if (++reads === 1) throw new Error("Offline");
          return {
            data: posts
              ? [...rows, { id: "c", username: "alice", content: "Thanks!" }]
              : rows,
          };
        },
      },
    },
  );
  try {
    fireEvent.click(await slot.findByText(sample.title));
    await slot.findByText(/Offline/);
    fireEvent.click(slot.getByText("Retry"));
    const link = await slot.findByRole("link", { name: "rollout checklist" });
    assert.equal(link.getAttribute("target"), "_blank");
    assert.equal(link.getAttribute("href"), "https://docs.example.com");
    assert.equal(slot.getByText("unsafe").getAttribute("href"), null);
    assert.equal(slot.container.querySelector("img,script"), null);
    assert.equal(slot.getByText("checked").tagName, "EM");
    assert.equal(slot.getByText("Staging is ready.").tagName, "STRONG");
    assert.equal(slot.container.querySelector("pre")?.textContent, long);
    assert.ok(slot.container.querySelector("article time"));
    assert.ok(slot.getByText(/Maya Roy/));
    assert.equal(slot.queryByLabelText("Project"), null);
    assert.equal(slot.container.querySelector("details")?.open, false);
    fireEvent.change(slot.getByLabelText("Comment"), {
      target: { value: "Thanks!" },
    });
    fireEvent.click(slot.getByText("Post comment"));
    await slot.findByText("Thanks!", { selector: "article p" });
    assert.equal(posts, 1);
    assert.equal(reads, 3);
    assert.equal(
      (slot.getByLabelText("Comment") as HTMLTextAreaElement).value,
      "",
    );
  } finally {
    slot.lifecycle.unmount();
  }
});

test("a late response after switching tasks cannot replace the empty conversation", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const second = {
    ...task,
    task_id: "DEV-2",
    task_number: 2,
    title: "Other task",
  };
  let finish!: (value: unknown) => void;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: ({ request: r }: any) =>
          r.action === "projects"
            ? { projects: [] }
            : r.action === "mytasks"
              ? { tasks: [task, second], total: 2, total_pages: 1 }
              : r.id === task.task_id
                ? task
                : second,
        api: ({ request: r }: any) =>
          r.params.task_number === 1 ? pending : { data: [] },
      },
    },
  );
  try {
    fireEvent.click(await slot.findByText(task.title));
    await slot.findByText("Loading comments…");
    fireEvent.click(slot.getByRole("button", { name: "Back to tasks" }));
    fireEvent.click(await slot.findByText(second.title));
    await slot.findByText("No comments yet.");
    await act(async () =>
      finish({ data: [{ id: "old", content: "stale comment" }] }),
    );
    assert.equal(slot.queryByText("stale comment"), null);
    assert.ok(slot.getByText("No comments yet."));
  } finally {
    slot.lifecycle.unmount();
  }
});

test("search opens a task by ID and the board returns to its grouped rows", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: ({ request: r }: any) =>
          r.action === "projects"
            ? { projects: [] }
            : r.action === "task"
              ? { ...task, task_id: r.id }
              : { tasks: [{ ...task, priority: 4 }], total: 1, total_pages: 1 },
        api: () => ({ data: [] }),
      },
    },
  );
  try {
    await slot.findByText("Urgent");
    assert.equal(slot.queryByLabelText("Filter priority"), null);
    fireEvent.change(slot.getByLabelText("Search tasks"), {
      target: { value: "dev-22" },
    });
    fireEvent.click(slot.getByRole("button", { name: /Open task DEV-22/ }));
    await slot.findByText("DEV-22");
    fireEvent.click(slot.getByRole("button", { name: "Back to tasks" }));
    fireEvent.click(slot.getByRole("button", { name: "Board" }));
    await slot.findByRole("heading", { name: /Todo/ });
    fireEvent.click(slot.getByText(task.title));
    await slot.findByText("Task description");
    fireEvent.click(slot.getByRole("button", { name: "Back to board" }));
    assert.ok(slot.getByText("Urgent"));
  } finally {
    slot.lifecycle.unmount();
  }
});

test("Pages renders Markdown from a direct get-page read", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: ({ request: r }: any) =>
          r.action === "projects"
            ? {
                projects: [{ project_key: "DEV", name: "Development" }],
                page: 1,
                total_pages: 1,
              }
            : { tasks: [], total: 0, total_pages: 0 },
        api: ({ request: r }: any) =>
          r.operation === "list-pages"
            ? { data: [] }
            : {
                data: {
                  page_number: 5,
                  title: "Migration notes",
                  content:
                    "## Checklist\n\n- **Back up**\n- [Runbook](https://example.com/runbook)",
                },
              },
      },
    },
  );
  try {
    fireEvent.click(slot.getByRole("button", { name: "Pages" }));
    await slot.findByText("No pages found.");
    fireEvent.change(slot.getByLabelText("Operation"), {
      target: { value: "get-page" },
    });
    fireEvent.change(await slot.findByRole("spinbutton"), {
      target: { value: "5" },
    });
    fireEvent.click(slot.getByRole("button", { name: "Refresh / read" }));
    await slot.findByRole("heading", { name: "Checklist" });
    assert.equal(slot.getByText("Back up").tagName, "STRONG");
    assert.equal(
      slot.getByRole("link", { name: "Runbook" }).getAttribute("href"),
      "https://example.com/runbook",
    );
  } finally {
    slot.lifecycle.unmount();
  }
});

test("workspace sections preserve results on back and keep technical details collapsed", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const cycles = [
    {
      id: "cycle-a",
      title: "June release",
      status: "in_progress",
      start_date: "2026-06-01",
      end_date: "2026-06-15",
      total_tasks: 20,
      completed_tasks: 14,
    },
    {
      id: "cycle-b",
      title: "July release",
      status: "planned",
      total_tasks: 8,
      completed_tasks: 0,
    },
  ];
  const responses: Record<string, unknown> = {
    "list-cycles": { cycles, total: 2, page: 1, total_pages: 1 },
    "get-cycle": {
      ...cycles[0],
      description: "<p>Ship the <strong>billing fixes</strong>.</p>",
    },
    "list-cycle-tasks": [],
    "list-modules": { modules: [] },
    "list-tasks": { tasks: [], page: 1, total: 0, total_pages: 0 },
    "list-views": [
      {
        name: "Team backlog",
        slug: "team-backlog",
        visibility: "project",
        group_by: "state",
      },
    ],
    "get-view": {
      name: "Team backlog",
      description: "**Grouped by state**",
      filter_tree: { op: "and" },
    },
    "list-project-members": [
      {
        username: "maya",
        first_name: "Maya",
        last_name: "Roy",
        role: "admin",
        user_id: "hidden-id",
      },
      { username: "li", first_name: "Li", last_name: "Chan", role: "member" },
    ],
    "get-project-stats": {
      totals: { tasks: 142, members: 12, cycles: 3, pages: 7 },
      tasks_by_state: [
        { name: "In progress", count: 15 },
        { name: "Done", count: 70 },
      ],
      workload: [
        { username: "maya", open_tasks: 4 },
        { username: "li", open_tasks: 6 },
      ],
    },
    "get-workflow": {
      configured: false,
      enabled: false,
      states: [],
      transitions: [],
    },
    "get-project": {
      name: "Development",
      id: "hidden-id",
      description: "<p>Engineering <strong>handbook</strong></p>",
      project_key: "DEV",
      role: "admin",
      updated_at: "2026-06-10T10:00:00Z",
    },
    "list-workspaces": {
      workspaces: [
        {
          name: "Engineering",
          workspace_key: "ENG",
          member_count: 20,
          project_count: 4,
          role: "admin",
        },
      ],
    },
    "get-workspace": { name: "Engineering", description: "Workspace overview" },
  };
  const requests: any[] = [];
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: ({ request: r }: any) =>
          r.action === "projects"
            ? {
                projects: [{ project_key: "DEV", name: "Development" }],
                page: 1,
                total_pages: 1,
              }
            : { tasks: [], total: 0, total_pages: 0 },
        api: ({ request: r }: any) => {
          requests.push(r);
          return { data: responses[r.operation] };
        },
      },
    },
  );
  async function open(section: string, expected: string) {
    fireEvent.change(slot.getByLabelText("Other sections"), {
      target: { value: section },
    });
    await slot.findAllByText(expected);
  }
  try {
    await open("Cycles", "June release");
    fireEvent.click(slot.getByText("June release"));
    await slot.findByText("billing fixes");
    await slot.findByText("No tasks in this cycle.");
    assert.deepEqual(requests.at(-1).params, {
      project_key: "DEV",
      cycle_id: "cycle-a",
    });
    fireEvent.click(slot.getByRole("button", { name: "Back to cycles" }));
    assert.ok(slot.getByText("July release"));
    assert.equal(
      requests.filter((r) => r.operation === "list-cycles").length,
      1,
    );
    await open("Modules", "No modules found.");
    await open("Views", "Team backlog");
    fireEvent.click(slot.getByText("Team backlog"));
    await slot.findByText("Grouped by state");
    await slot.findByText("No tasks match this view.");
    assert.deepEqual(requests.at(-2).params, {
      project_key: "DEV",
      slug: "team-backlog",
    });
    await open("Members", "Maya Roy");
    fireEvent.change(slot.getByLabelText("Find a member or role"), {
      target: { value: "admin" },
    });
    assert.equal(slot.queryByText("Li Chan"), null);
    assert.equal(slot.getByText("hidden-id").closest("details")?.open, false);
    await open("Stats", "Tasks by state");
    assert.equal(
      slot.getByRole("progressbar", { name: "Done" }).getAttribute("value"),
      "70",
    );
    await open("Workflows", "No custom workflow");
    await open("Settings", "handbook");
    assert.ok(slot.container.querySelector("time"));
    await open("More", "Engineering");
    fireEvent.click(slot.getByText("Engineering"));
    await slot.findByText("Workspace overview");
    assert.deepEqual(requests.at(-1).params, { workspace_key: "ENG" });
    assert.ok(requests.every((r) => r.confirm === false));
  } finally {
    slot.lifecycle.unmount();
  }
});

test("saved view loads its own tasks, preserves layout on return and retries failed reads", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const view = {
    name: "My bugs and incidents",
    description:
      "Open bugs and incidents assigned to you, including shared assignments.",
    slug: "my-bugs-and-incidents",
    sort_by: "priority",
    sort_dir: "desc",
    default_tab: "board",
    group_by: "state",
    visibility: "shared",
  };
  const rows = [
    "Retry billing events after a timeout",
    "Prevent duplicate webhook delivery",
    "Fix sign-in on mobile",
    "Update the staging health check",
    "Handle missing payment references",
    "Investigate intermittent sync delays",
  ].map((title, i) => ({
    ...task,
    task_id: "DEV-" + (i + 1),
    title,
    assignees: [{ username: "maya" }],
    priority: 3 - Math.floor(i / 2),
    state_name: ["In progress", "Inbox", "Backlog"][i % 3],
    comment_count: i,
  }));
  const requests: any[] = [];
  let fail = true;
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection: () => ({
          hostId: "m1",
          url: "https://tasks.example.com",
          username: "alice",
        }),
        execute: ({ request: r }: any) =>
          r.action === "projects"
            ? {
                projects: [{ project_key: "DEV", name: "Development" }],
                page: 1,
                total_pages: 1,
              }
            : r.action === "task"
              ? task
              : { tasks: [], total: 0, total_pages: 0 },
        api: async ({ request: r }: any) => {
          requests.push(r);
          if (r.operation === "list-views") return { data: [view] };
          if (r.operation === "get-view") return { data: view };
          if (r.operation === "list-comments") return { data: [] };
          if (fail) {
            fail = false;
            throw new Error("Offline");
          }
          return {
            data: {
              page: r.params.page,
              total_pages: 2,
              total: 31,
              tasks:
                r.params.page === 1
                  ? rows
                  : [{ ...task, title: "Other issue" }],
            },
          };
        },
      },
    },
  );
  try {
    fireEvent.change(slot.getByLabelText("Other sections"), {
      target: { value: "Views" },
    });
    fireEvent.click(await slot.findByText(view.name));
    await slot.findByText(/Offline/);
    fireEvent.click(slot.getByRole("button", { name: "Retry" }));
    await slot.findByText(rows[0].title);
    assert.deepEqual(requests.at(-1), {
      operation: "list-tasks",
      params: {
        project_key: "DEV",
        view: view.slug,
        sort_by: "priority",
        sort_dir: "desc",
        page: 1,
        per_page: 30,
      },
      confirm: false,
    });
    assert.equal(
      slot.getByText("View settings").closest("details")?.open,
      false,
    );
    assert.ok(slot.getByRole("heading", { name: /In progress/ }));
    fireEvent.click(slot.getByText(rows[0].title));
    await slot.findByText("No comments yet.");
    fireEvent.click(slot.getByRole("button", { name: "Back to view" }));
    assert.ok(slot.getByText(rows[0].title));
    fireEvent.click(slot.getByRole("button", { name: "List" }));
    assert.equal(slot.queryByRole("heading", { name: /In progress/ }), null);
    fireEvent.click(slot.getByRole("button", { name: "Next" }));
    await slot.findByText("Other issue");
    assert.equal(requests.at(-1).params.view, view.slug);
    assert.equal(requests.at(-1).params.page, 2);
    fireEvent.click(slot.getByRole("button", { name: "Back to views" }));
    assert.ok(slot.getByText(view.name));
    assert.ok(requests.every((r) => r.confirm === false));
  } finally {
    slot.lifecycle.unmount();
  }
});

const connection = () => ({
  hostId: "m1",
  url: "https://tasks.example.com",
  username: "alice",
});
const projects = {
  projects: [{ project_key: "DEV", name: "Development" }],
  page: 1,
  total_pages: 1,
};
const assigned = { tasks: [task], total: 1, total_pages: 1, page: 1 };

test("only changed fields are saved and comment drafts survive edits", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const updates: any[] = [];
  const original = {
    ...task,
    state_id: "11111111-1111-4111-8111-111111111111",
    priority: 3,
  };
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection,
        execute: ({ request: r }: any) => {
          if (r.action === "projects") return projects;
          if (r.action === "mytasks") return assigned;
          if (r.action === "task") return original;
          updates.push(r);
          return { ...original, ...r, title: "Rename" };
        },
        api: () => ({ data: [] }),
      },
    },
  );
  try {
    fireEvent.click(await slot.findByText(task.title));
    fireEvent.change(await slot.findByLabelText("Comment"), {
      target: { value: "Draft to keep" },
    });
    fireEvent.click(slot.getByText("Edit"));
    assert.ok((slot.getByText("Save changes") as HTMLButtonElement).disabled);
    fireEvent.change(slot.getByLabelText("Title"), {
      target: { value: "Rename" },
    });
    fireEvent.click(slot.getByText("Save changes"));
    await slot.findByText("Task saved.");
    assert.deepEqual(updates, [
      { action: "update", id: task.task_id, title: "Rename" },
    ]);
    assert.equal(
      (slot.getByLabelText("Comment") as HTMLTextAreaElement).value,
      "Draft to keep",
    );
    fireEvent.click(slot.getByText("Edit"));
    fireEvent.change(slot.getByLabelText("Description"), {
      target: { value: "" },
    });
    fireEvent.change(slot.getByLabelText("Priority"), {
      target: { value: "0" },
    });
    fireEvent.click(slot.getByText("Save changes"));
    await slot.findByText("No description.");
    assert.deepEqual(updates[1], {
      action: "update",
      id: task.task_id,
      priority: 0,
      description: "",
    });
    assert.equal(
      (slot.getByLabelText("Comment") as HTMLTextAreaElement).value,
      "Draft to keep",
    );
  } finally {
    slot.lifecycle.unmount();
  }
});

test("failed task pages hide stale counts and retry independently of project errors", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  let attempts = 0;
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection,
        execute: async ({ request: r }: any) => {
          if (r.action === "projects") throw new Error("Project problem");
          if (r.page === 2 && ++attempts === 1) throw new Error("Page problem");
          return { ...assigned, total: 47, total_pages: 2, page: r.page };
        },
      },
    },
  );
  try {
    await slot.findByText("47");
    fireEvent.click(slot.getByText("Next"));
    await slot.findByText(/Page problem/);
    assert.equal(slot.queryByText("47"), null);
    assert.equal(slot.queryByText(/Page 2 of/), null);
    assert.equal(slot.queryByText("No tasks found."), null);
    fireEvent.click(slot.getByText("Retry"));
    await slot.findByText("Page 2 of 2");
    assert.ok(slot.getByText(/Project problem/));
    assert.equal(slot.queryByText(/Page problem/), null);
  } finally {
    slot.lifecycle.unmount();
  }
});

test("create-project accepts a fresh key without any existing projects", async () => {
  const app = await loadPluginApp(() => import("./app.js"));
  const writes: any[] = [];
  const slot = renderSlot(
    app.navPanels[0]!,
    { subPath: "" },
    {
      rpc: {
        connection,
        execute: ({ request: r }: any) =>
          r.action === "projects" ? { ...projects, projects: [] } : assigned,
        api: ({ request: r }: any) => {
          if (r.confirm) writes.push(r);
          return { data: [] };
        },
      },
    },
  );
  try {
    fireEvent.change(slot.getByLabelText("Other sections"), {
      target: { value: "More" },
    });
    await slot.findByText("No workspaces found.");
    fireEvent.change(slot.getByLabelText("Operation"), {
      target: { value: "create-project" },
    });
    assert.equal(slot.queryByLabelText("Project"), null);
    const key = slot.getByLabelText("Project key") as HTMLInputElement;
    fireEvent.change(key, { target: { value: "bad-key" } });
    assert.equal(key.validity.valid, false);
    fireEvent.change(slot.getByLabelText(/^Name/), {
      target: { value: "Example" },
    });
    fireEvent.change(slot.getByLabelText(/^Workspace id/), {
      target: { value: "11111111-1111-4111-8111-111111111111" },
    });
    fireEvent.click(slot.getByRole("checkbox"));
    fireEvent.change(key, { target: { value: "new1" } });
    assert.equal(key.value, "NEW1");
    assert.ok((slot.getByText("Apply change") as HTMLButtonElement).disabled);
    fireEvent.click(slot.getByRole("checkbox"));
    fireEvent.click(slot.getByText("Apply change"));
    await slot.findByText(/Change applied/);
    assert.deepEqual(writes, [
      {
        operation: "create-project",
        params: {
          name: "Example",
          workspace_id: "11111111-1111-4111-8111-111111111111",
          project_key: "NEW1",
        },
        confirm: true,
      },
    ]);
  } finally {
    slot.lifecycle.unmount();
  }
});

for (const kind of ["cycle", "module"])
  test(
    kind + " details load tasks with retry, open comments and return",
    async () => {
      const app = await loadPluginApp(() => import("./app.js"));
      const section = kind === "cycle" ? "Cycles" : "Modules";
      const item = {
        id: "id-1",
        title: "June rollout",
        status: "in_progress",
        total_tasks: 1,
        completed_tasks: 0,
      };
      let reads = 0;
      const slot = renderSlot(
        app.navPanels[0]!,
        { subPath: "" },
        {
          rpc: {
            connection,
            execute: ({ request: r }: any) =>
              r.action === "projects"
                ? projects
                : r.action === "task"
                  ? task
                  : assigned,
            api: async ({ request: r }: any) => {
              assert.equal(r.confirm, false);
              if (r.operation === "list-" + kind + "s")
                return { data: { [kind + "s"]: [item] } };
              if (r.operation === "get-" + kind) return { data: item };
              if (r.operation === "list-comments")
                return { data: [{ id: "c", content: "Discuss the rollout" }] };
              assert.equal(r.operation, "list-" + kind + "-tasks");
              assert.deepEqual(r.params, {
                project_key: "DEV",
                [kind + "_id"]: item.id,
              });
              if (++reads === 1) throw new Error("Offline");
              return { data: reads === 2 ? [task] : [] };
            },
          },
        },
      );
      try {
        fireEvent.change(slot.getByLabelText("Other sections"), {
          target: { value: section },
        });
        fireEvent.click(await slot.findByText(item.title));
        await slot.findByText(/Offline/);
        fireEvent.click(slot.getByText("Retry"));
        fireEvent.click(await slot.findByText(task.title));
        await slot.findByText("Discuss the rollout");
        fireEvent.click(slot.getByRole("button", { name: "Back to " + kind }));
        assert.ok(slot.getByText(task.title));
        fireEvent.click(slot.getByText("Refresh"));
        await slot.findByText("No tasks in this " + kind + ".");
        fireEvent.click(
          slot.getByRole("button", { name: "Back to " + kind + "s" }),
        );
        assert.ok(slot.getByText(item.title));
      } finally {
        slot.lifecycle.unmount();
      }
    },
  );

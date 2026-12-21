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

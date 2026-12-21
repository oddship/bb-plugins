# Bureaucat for BB

Browse and manage Bureaucat tasks through the `bcat` CLI. Open **Bureaucat** in BB
navigation, in a thread's right-panel **New tab** menu, or from the new-thread
composer's panel actions. The same workspace is available in navigation and thread panels.

## Open a task from chat

Click a Bureaucat task button in an assistant reply to open the task in the
thread’s right panel. The task can belong to anyone. **Back to tasks** returns
to the list. Opening a task from the board or list uses the same focused view. Plain task IDs and existing web links keep their usual behavior.

To render a button, put `::bureaucat{id="DEV-123"}` on its own line in an
assistant reply. The plugin reads the task when you click.

## Workspace

On narrow panels, the header keeps Tasks, Board and Pages visible. Open the
section picker for the other views. Choose **Load more projects** in the project
picker to fetch another page of projects.

In Tasks and Board, type a task ID in search and choose **Open task** to go
straight to it. Press Enter to search the current list. **Filters and sorting**
also contains the page size and sort direction.

In Pages, search titles and content, then select a page to read it. **Back to
pages** restores the results. The reader formats HTML and Markdown, including
tables, headings, code and links. Use the operation picker to manage pages.

The Bureaucat header switches between Tasks, Board, Pages, Cycles, Modules,
Views, Members, Stats, Workflows and Settings. More exposes the complete supported
operation catalog, including workspaces, notifications, task relationships and
comment reads. Existing `/plugins/bureaucat/tasks` links still open the workspace.

Opening a saved view loads matching top-level tasks with Bureaucat’s saved
filters and sort order. Switch between List and Board without changing the saved
view. Boards group each page by state, state type, priority, assignee, label,
due date, start date, creation date or update date. A task can appear under
multiple people or labels. Date groups use local time and weeks start on Monday.
Open a task to read its conversation, then use **Back to view** to return.

Select a cycle or module to browse its tasks and open their conversations.
A failed task list has a separate **Retry** action. Back returns
to the same results. Expand **Filters and pagination** for optional read fields.
Search project members by name, username or role. Expand a row for its full
record and **Technical details** for identifiers.

In **More**, choose **Create project** and type a new key (2 to 10 letters
or digits), a name and the workspace ID. This also works for your first project.

For project operations, choose a project. Read views load automatically when the
project is selected. Forms expose the operation's supported fields and show its
result. Changes require submitting the form with its explicit confirmation
checked. Changing a field clears confirmation. Permissions remain enforced by
Bureaucat. Complex workflow graphs and filter trees use JSON fields; use the
Open in Bureaucat link for its visual editor. The board groups the current task
page by state, with pagination and filters visible. It does not load an entire
project or support dragging cards.

Requires the official **v0.16.45 or newer CLI** for the broader workspace.
The pinned installer verifies v0.16.45 for all four supported platforms.
The 103-operation catalog in `operations.json` comes from upstream commit
`fe2ec17` (`internal/assistant/tools.go`). Upload operations are excluded because
CLI uploads are not supported. New reads and changes use `bureaucat api` on the
selected machine. Credentials remain CLI-owned.

## Task features

- Assigned tasks and project tasks, text search, state and priority filters.
- Project filters for labels, assignee or creator (username or user UUID), workflow state
  UUID and an inclusive UTC creation-date range.
- Sorting by title, priority, state, task number or comment count, ascending or
  descending. Project lists also support creation and update dates. Sorting and
  filtering cover the complete source list before pagination, not just one page.
- Configurable page size (15, 30, 50 or 100 in the UI; 1–100 through the CLI).
- Direct task lookup by ID and task information with user/state/label IDs,
  creator, creation/update dates and comment count.
- Task creation with initial workflow state, assignees and labels; edits to title,
  description, priority or state; explicit comment posting.
- Prepare an agent draft with a task link and a command to read current details.

The agent action opens BB's composer. Select the intended BB project/repository
and send the draft to start work. No task updates or comments are posted automatically.

## Conversation

Opening a task reads its comments with `list-comments`. Use **Refresh** to check
for replies. After posting, the conversation reloads automatically. If a read
fails, **Retry** only repeats the read. Dates use your local time zone.
Descriptions and comments support editor HTML and older Markdown. Both are
sanitized and only HTTP and HTTPS links open in a new tab.

## Setup

Requires BB >=0.52 and Plugin SDK >=0.6.255.

1. Run `npm ci --include=dev`, then `bb plugin build` in this directory.
2. Install the plugin with `bb plugin install . --yes`.
3. Install the Bureaucat CLI on the chosen BB machine. Upstream releases name it
   `bureaucat`; `bcat` is also supported. Optionally use
   `python3 scripts/install-cli.py --destination /path/to/plugin-host-storage/bin/bcat`.
   This downloads an immutable official release and verifies its SHA-256. Keep
   runtime binaries in BB plugin-owned host storage, outside the source checkout.
4. Authenticate interactively in a private terminal with
   `bcat login --url https://tasks.example.com`. Supply your personal access token
   at its prompt. Existing valid CLI credentials can be reused.
5. In plugin settings set `baseUrl` to your Bureaucat URL and `binaryPath` to the
   CLI executable. The binary defaults to `bcat` on the host daemon's PATH.
6. Set `hostId` when multiple BB machines are connected. A sole connected machine
   is selected automatically. Verify with `bb bureaucat whoami`.

The URL setting is required. Changing it redirects the CLI to that service while
using the existing CLI-owned token; select the matching CLI account/configuration.
No service domain, credential, account identity or local checkout path is shipped
as a default.

## Commands

All commands accept `--machine ID` and `--json`. Use subcommand `--help` for flags.

- `operations --json` lists supported API operations and their parameters.
- `api list-pages --params '{"project_key":"DEV"}' --json` reads project pages.
- `api create-page --params '{"project_key":"DEV","title":"Handbook"}' --yes`
  creates a page. All catalog writes require `--yes`.
- Reads: `whoami`, `projects [--q TEXT --page N]`, `mytasks`, `tasks PROJECT`,
  and `view PROJECT-123`.
- Lists: `--q TEXT`, `--state started`, `--priority 0`, `--label NAME`,
  `--sort title`, `--direction asc`, `--page N`, `--per-page 30`.
- Project lists additionally accept `--assigned-to USER`, `--created-by USER`,
  `--state-id UUID`, `--from-date YYYY-MM-DD` and `--to-date YYYY-MM-DD`.
- Sort keys: `default`, `title`, `priority`, `state`, `number`, `comments`,
  `created`, `updated`. Assigned lists do not include labels or timestamps, so choose a
  project for label filtering or date sorting. The CLI defaults to ascending; the UI initially
  selects descending for priority, comment count and dates.
- Writes require `--yes`: `create PROJECT --title TEXT`,
  `update PROJECT-123` and `comment PROJECT-123 "Comment text"`.
- Creation accepts `--description`, `--priority`, `--state-id`, and comma-separated
  `--assignees` and `--labels` UUID lists. Updates accept title, description,
  priority and state. Priorities: 0 none, 1 low, 2 medium, 3 high, 4 urgent.

The UI puts advanced filters and creation fields in expandable sections. Open **Technical IDs** below the conversation to find identifiers. Members, Workflows and Settings also expose
the corresponding catalogs.

## Sorting and filtering constraints

The reviewed upstream API no longer consumes the legacy scalar filters emitted
by its CLI. The plugin therefore fetches unfiltered CLI pages and applies filters
and sorting itself. It does not read the token or call the API directly.
See [upstream research](UPSTREAM_FEATURES.md) for source references and
the history of the task-list implementation.

Filtered/sorted views scan at most **5,000 source tasks**, with at most four
concurrent read subprocesses and a 45-second overall deadline. Above the cap the
plugin refuses the operation; it never presents a partially sorted result as
complete. Use the default paginated view or the Bureaucat website for larger
sources. A changed total, duplicate task or incomplete scan requires a refresh.
Concurrent edits that preserve counts are still subject to the API's offset
pagination consistency limits. No cross-page snapshot guarantee is available.

Default lists keep the service's normal pagination and ordering. Every filtered
or sorted page is read fresh. Search is case-insensitive substring matching over
ID and title; project searches also include description text. Labels use case-insensitive name matching. Dates
refer to creation time in UTC and include both boundary dates.

## Credentials and execution

A typed BB host entry runs the CLI on the selected machine using argument arrays,
closed stdin, a 25-second per-process timeout and a 1 MiB per-process output cap.
Every subprocess sets `BUREAUCAT_URL` from the validated plugin URL setting.
Credentials remain owned by the CLI, normally in
`~/.config/bureaucat/config.json`, or via `BUREAUCAT_CONFIG_PATH` /
`BUREAUCAT_TOKEN`. The plugin does not read, store, log or return their values.

Responses are validated and descriptions are limited to 24,000 characters.
Larger descriptions fail validation instead of being silently truncated. HTML
is sanitized before rendering. Edits send only the fields you changed.
You can clear a description or set priority to zero. Saving an edit keeps
an unsent comment on the same task.

Writes are not retried. After an ambiguous write failure, read the task before
trying again. The API catalog also exposes comment reads, task deletion, assignment changes,
attachments metadata and workflow discovery. Uploading files requires Bureaucat.
The plugin does not retry failed changes.

## Development and rollback

Run `npm run check`, `npm test`, `bb plugin build`, then
`bb plugin reload bureaucat`. Tests cover complete-result sorting/filtering,
source limits, changing pages, command validation, write gating, URL validation,
sidebar navigation, controls, sanitized descriptions and agent drafts.
Live verification uses read operations only; write paths use fixtures.

Release metadata pins the official CLI archives for Linux/macOS amd64/arm64.
Review CLI changes before updating the immutable tag and digests in `release.json`.
No runtime download belongs in source control.

Disable with `bb plugin disable bureaucat`. Reinstall a previous source path to
roll back while preserving the same plugin ID and its settings/state. CLI login
and Bureaucat tasks are unaffected by plugin disable/reload.

## Collection install

```sh
bb plugin install git:https://github.com/oddship/bb-plugins.git@^0.2.0 --plugin bureaucat --tag-prefix bureaucat/
```

## Walkthrough

![Three-step walkthrough](screenshots/walkthrough.gif)

[Step 1](screenshots/step-1.jpg) · [Step 2](screenshots/step-2.jpg) · [Step 3](screenshots/step-3.jpg)

Captured from the installed plugin UI. Service integrations use visibly labeled
browser-only demo data; no live work records are shown. See the collection
[recording notes](../../scripts/MARKETPLACE_CAPTURES.md) for reproduction.

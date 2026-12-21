import { useEffect, useMemo, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { z } from "zod";
import type { rpcContract, Task } from "./contract.js";
import { priorities } from "./model.js";
import { Button } from "@/components/ui/button";

const dates = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
function Timestamp({ value }: { value?: string | null }) {
  if (!value || !Number.isFinite(Date.parse(value)))
    return <>Date unavailable</>;
  return (
    <time dateTime={value} title={value}>
      {dates.format(new Date(value))}
    </time>
  );
}

function RichText({ content }: { content: string }) {
  const html = useMemo(() => {
    // Keep editor HTML intact. Older tasks use Markdown, including bare URLs.
    const source = /^\s*<(p|div|ul|ol|blockquote|pre|h[1-6]|table)\b/i.test(
      content,
    )
      ? content
      : marked.parse(content, { async: false, breaks: true });
    const body = document.createElement("div");
    body.append(
      DOMPurify.sanitize(source, {
        RETURN_DOM_FRAGMENT: true,
        ALLOWED_TAGS:
          "p div span br strong b em i u s del ul ol li blockquote pre code a h1 h2 h3 h4 h5 h6 hr table thead tbody tr th td".split(
            " ",
          ),
        ALLOWED_ATTR: ["href", "title"],
        ALLOW_DATA_ATTR: false,
        ALLOW_ARIA_ATTR: false,
        ALLOWED_URI_REGEXP: /^https?:\/\//i,
      }),
    );
    for (const a of body.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return body.innerHTML;
  }, [content]);
  return (
    <div
      className="min-w-0 overflow-x-auto text-[15px] leading-relaxed [overflow-wrap:anywhere] [&_p+p]:mt-3 [&_ul]:list-disc [&_ol]:list-decimal [&_li]:ml-5 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_pre]:my-2 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-sm [&_a[href]]:text-[color-mix(in_srgb,var(--foreground)_55%,#0ea5e9)] [&_a[href]]:underline [&_a]:underline-offset-2 [&_th]:border [&_td]:border [&_td]:p-2 [&_th]:p-2 [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const chip = "rounded-full bg-muted px-2.5 py-1 text-xs font-medium";
export function TaskSummary({ task: t }: { task: Task }) {
  return (
    <>
      <div className="space-y-1.5">
        <div className="text-sm font-semibold tracking-wide text-muted-foreground">
          {t.task_id}
        </div>
        <h1 className="text-[clamp(1.25rem,4cqi,1.75rem)] font-semibold leading-tight tracking-tight">
          {t.title}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={
            chip + " flex items-center gap-2 bg-sky-500/15 text-foreground"
          }
        >
          <span className="size-2 shrink-0 rounded-full bg-sky-500" />
          {t.state_name}
        </span>
        <span className={chip}>
          {t.priority ? priorities[t.priority] + " priority" : "No priority"}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-3 text-sm">
        <dt className="text-muted-foreground">Assignees</dt>
        <dd className="flex flex-wrap gap-x-3 gap-y-1 font-medium">
          {t.assignees?.length
            ? t.assignees.map((a) => (
                <span key={a.username}>@{a.username}</span>
              ))
            : "Unassigned"}
        </dd>
        <dt className="text-muted-foreground">Labels</dt>
        <dd className="flex flex-wrap gap-1.5">
          {t.labels?.length
            ? t.labels.map((l) => (
                <span
                  className="rounded-md border border-border px-2 py-0.5 text-xs"
                  key={l.name}
                >
                  {l.name}
                </span>
              ))
            : "None"}
        </dd>
      </dl>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs leading-relaxed text-muted-foreground">
        {t.creator_username && <span>Created by @{t.creator_username}</span>}
        {t.created_at && <Timestamp value={t.created_at} />}
        {t.updated_at && (
          <span>
            Updated <Timestamp value={t.updated_at} />
          </span>
        )}
      </div>
      <section className="space-y-2 border-t border-border pt-4">
        <h2 className="font-semibold">Description</h2>
        {t.description?.trim() ? (
          <RichText content={t.description} />
        ) : (
          <p className="text-sm text-muted-foreground">No description.</p>
        )}
      </section>
    </>
  );
}

export function Identifiers({ task: t }: { task: Task }) {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">Technical IDs</summary>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <dt>Task</dt>
        <dd>{t.id}</dd>
        <dt>State</dt>
        <dd>{t.state_id || "Unavailable"}</dd>
        <dt>Creator</dt>
        <dd>{t.created_by || "Unavailable"}</dd>
        <dt>Assignees</dt>
        <dd>
          {t.assignees
            ?.map(
              (a) =>
                a.username + " (" + (a.user_id ?? a.id ?? "Unavailable") + ")",
            )
            .join(", ") || "None"}
        </dd>
        <dt>Labels</dt>
        <dd>
          {t.labels
            ?.map((l) => l.name + " (" + (l.id ?? "Unavailable") + ")")
            .join(", ") || "None"}
        </dd>
      </dl>
    </details>
  );
}

const comments = z.array(
  z.object({
    id: z.string(),
    content: z.string(),
    username: z.string().nullish(),
    first_name: z.string().nullish(),
    last_name: z.string().nullish(),
    created_at: z.string().nullish(),
  }),
);
export function Conversation({
  task,
  hostId,
  revision,
}: {
  task: Task;
  hostId: string;
  revision: number;
}) {
  const rpc = useRpc<typeof rpcContract>();
  const [rows, setRows] = useState<z.infer<typeof comments> | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const { project_key, task_number } = task;
  useEffect(() => {
    let active = true;
    setError("");
    setRows(null);
    rpc
      .call("api", {
        hostId,
        request: {
          operation: "list-comments",
          params: { project_key, task_number },
          confirm: false,
        },
      })
      .then(({ data }) => {
        if (!active) return;
        const result = comments.safeParse(data ?? []);
        if (!result.success) throw new Error("Unexpected comment format.");
        setRows(result.data);
      })
      .catch((e) => {
        if (active)
          setError((e instanceof Error && e.message) || "Please try again.");
      });
    return () => {
      active = false;
    };
  }, [rpc, hostId, project_key, task_number, revision, attempt]);
  return (
    <section
      aria-label="Conversation"
      className="space-y-4 border-t border-border pt-5"
    >
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Conversation</h2>
        {rows && <span className={chip}>{rows.length}</span>}
        <button
          type="button"
          className="ml-auto text-xs text-muted-foreground hover:underline"
          disabled={!rows && !error}
          onClick={() => retry((n) => n + 1)}
        >
          Refresh
        </button>
      </div>
      {error ? (
        <div role="alert" className="space-y-2 text-sm">
          <p>Couldn’t load comments. {error}</p>
          <Button variant="outline" onClick={() => retry((n) => n + 1)}>
            Retry
          </Button>
        </div>
      ) : !rows ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading comments…
        </p>
      ) : !rows.length ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : (
        rows.map((row) => {
          const author =
            [row.first_name, row.last_name].filter(Boolean).join(" ") ||
            row.username ||
            "Unknown author";
          return (
            <article
              key={row.id}
              className="space-y-3 rounded-xl border border-border bg-muted/30 p-4"
            >
              <header className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-sky-500/15 text-sm font-semibold"
                >
                  {author[0].toUpperCase()}
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className="text-sm font-semibold">
                    {author}{" "}
                    {row.username && row.username !== author && (
                      <span className="font-normal text-muted-foreground">
                        @{row.username}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    <Timestamp value={row.created_at} />
                  </span>
                </div>
              </header>
              <RichText content={row.content} />
            </article>
          );
        })
      )}
    </section>
  );
}

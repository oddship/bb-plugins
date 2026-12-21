import { z } from "zod";
import { RichText, Timestamp } from "./RichText.js";
import { Button } from "@/components/ui/button";

const summary = z.object({
  page_number: z.number(),
  title: z.string(),
  creator_username: z.string().nullish(),
  updated_at: z.string().nullish(),
  created_at: z.string().nullish(),
});
export const pageSchema = summary.extend({
  content: z.string().nullish(),
  id: z.string().optional(),
  created_by: z.string().nullish(),
});
export type Page = z.infer<typeof pageSchema>;
function Byline({ page }: { page: z.infer<typeof summary> }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span>Page {page.page_number}</span>
      {page.creator_username && <span>@{page.creator_username}</span>}
      {page.updated_at ? (
        <span>
          Updated <Timestamp value={page.updated_at} />
        </span>
      ) : (
        page.created_at && <Timestamp value={page.created_at} />
      )}
    </span>
  );
}
export function PageList({
  rows,
  onOpen,
  busy,
}: {
  rows: unknown;
  onOpen: (n: number) => void;
  busy: boolean;
}) {
  const result = z.array(summary).safeParse(rows);
  if (!result.success)
    return <p role="alert">Couldn’t read the page list. Try refreshing.</p>;
  if (!result.data.length)
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No pages found.
      </p>
    );
  return (
    <div className="border-t border-border">
      {result.data.map((page) => (
        <article key={page.page_number}>
          <h2>
            <button
              type="button"
              disabled={busy}
              className="flex w-full cursor-pointer items-center justify-between gap-3 border-b border-border px-2 py-4 text-left hover:bg-muted/60"
              onClick={() => onOpen(page.page_number)}
            >
              <span className="min-w-0 space-y-1.5">
                <span className="block font-semibold">
                  {page.title || "Untitled page"}
                </span>
                <Byline page={page} />
              </span>
              <span aria-hidden className="text-lg text-muted-foreground">
                ›
              </span>
            </button>
          </h2>
        </article>
      ))}
    </div>
  );
}
export function PageReader({
  page,
  project,
  onBack,
  url,
}: {
  page: Page;
  project: string;
  onBack: () => void;
  url: string;
}) {
  return (
    <article className="mx-auto max-w-3xl space-y-5 p-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Button variant="ghost" className="-ml-3" onClick={onBack}>
          <span aria-hidden>←</span> Back to pages
        </Button>
        <a
          href={url}
          className="text-muted-foreground hover:underline"
          target="_blank"
          rel="noreferrer"
        >
          Open in Bureaucat ↗
        </a>
      </div>
      <header className="space-y-2 border-b border-border pb-5">
        <p className="text-sm font-medium text-muted-foreground">
          {project} / Pages
        </p>
        <h1 className="text-2xl font-semibold leading-tight tracking-tight">
          {page.title || "Untitled page"}
        </h1>
        <Byline page={page} />
      </header>
      {page.content?.trim() ? (
        <RichText content={page.content} />
      ) : (
        <p className="text-sm text-muted-foreground">This page is empty.</p>
      )}
      <details className="border-t border-border pt-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer">Page information</summary>
        <div className="mt-2 space-y-1">
          {page.created_at && (
            <p>
              Created <Timestamp value={page.created_at} />
            </p>
          )}
          {page.id && <p>Page ID · {page.id}</p>}
          {page.created_by && <p>Creator ID · {page.created_by}</p>}
        </div>
      </details>
    </article>
  );
}

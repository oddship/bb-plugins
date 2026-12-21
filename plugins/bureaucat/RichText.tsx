import { useMemo } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";

const dates = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
export function Timestamp({ value }: { value?: string | null }) {
  if (!value || !Number.isFinite(Date.parse(value)))
    return <>Date unavailable</>;
  return (
    <time dateTime={value} title={value}>
      {dates.format(new Date(value))}
    </time>
  );
}

export function RichText({ content }: { content: string }) {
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
    // Keep wide tables scrollable without moving the rest of the page.
    for (const table of body.querySelectorAll("table")) {
      const wrapper = document.createElement("div");
      wrapper.className = "overflow-x-auto";
      table.replaceWith(wrapper);
      wrapper.append(table);
    }
    return body.innerHTML;
  }, [content]);
  return (
    <div
      className="min-w-0 overflow-x-auto text-[15px] leading-relaxed [overflow-wrap:anywhere] [&>*+*]:mt-3 [&_li+li]:mt-1 [&_hr]:my-5 [&_hr]:border-border [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_:is(h1,h2,h3)]:mt-6 [&_ul]:list-disc [&_ol]:list-decimal [&_li]:ml-5 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_pre]:my-2 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-sm [&_a[href]]:text-[color-mix(in_srgb,var(--foreground)_55%,#0ea5e9)] [&_a[href]]:underline [&_a]:underline-offset-2 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-sm [&_th]:bg-muted [&_:is(td,th)]:align-top [&_:is(td,th)]:border [&_:is(td,th)]:border-border [&_:is(td,th)]:p-2.5 [&_td]:min-w-28 [&_td_code]:text-[13px] [&_td_code]:whitespace-nowrap [&_td]:px-2 [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

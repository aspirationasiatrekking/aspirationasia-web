import { Fragment, type ReactNode } from "react";
import Link from "next/link";

import type { JSONContent } from "@tiptap/core";

function safeHref(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 2048 ||
    /[\s\\\u0000-\u001f\u007f]/.test(value)
  ) {
    return null;
  }

  if (
    /^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/.test(
      value
    )
  ) {
    return value;
  }

  if (!/^https:\/\//i.test(value)) {
    return null;
  }

  try {
    const url = new URL(value);

    if (
      url.protocol === "https:" &&
      url.hostname &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {
    return null;
  }

  return null;
}

function renderNode(
  node: JSONContent,
  depth = 0
): ReactNode {
  if (depth > 8) return null;

  if (node.type === "text") {
    let result: ReactNode = node.text ?? "";

    for (const mark of node.marks ?? []) {
      switch (mark.type) {
        case "bold":
          result = <strong>{result}</strong>;
          break;

        case "italic":
          result = <em>{result}</em>;
          break;

        case "underline":
          result = <u>{result}</u>;
          break;

        case "link": {
          const href = safeHref(mark.attrs?.href);

          if (!href) break;

          result = href.startsWith("/") ? (
            <Link
              href={href}
              className="font-medium text-sky-800 underline hover:text-sky-950"
            >
              {result}
            </Link>
          ) : (
            <a
              href={href}
              rel="noopener noreferrer"
              className="font-medium text-sky-800 underline hover:text-sky-950"
            >
              {result}
            </a>
          );

          break;
        }
      }
    }

    return result;
  }

  const children = node.content?.map((child, index) => (
    <Fragment key={index}>
      {renderNode(child, depth + 1)}
    </Fragment>
  ));

  switch (node.type) {
    case "doc":
      return <>{children}</>;

    case "paragraph":
      return <p>{children}</p>;

    case "heading":
      if (node.attrs?.level === 2) {
        return <h2>{children}</h2>;
      }

      if (node.attrs?.level === 3) {
        return <h3>{children}</h3>;
      }

      if (node.attrs?.level === 4) {
        return <h4>{children}</h4>;
      }

      return null;

    case "bulletList":
      return <ul>{children}</ul>;

    case "orderedList": {
      const start = node.attrs?.start;

      return (
        <ol
          start={
            typeof start === "number" &&
            Number.isInteger(start) &&
            start >= 1 &&
            start <= 1000
              ? start
              : 1
          }
        >
          {children}
        </ol>
      );
    }

    case "listItem":
      return <li>{children}</li>;

    case "hardBreak":
      return <br />;

    default:
      return null;
  }
}

export default function RichTextView({
  content,
}: {
  content: JSONContent;
}) {
  return (
    <div
      className={[
        "break-words text-base leading-8 text-slate-700",
        "[&_p]:mb-4",
        "[&_h2]:mt-6 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-slate-900",
        "[&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-slate-900",
        "[&_h4]:mt-4 [&_h4]:mb-2 [&_h4]:text-lg [&_h4]:font-semibold",
        "[&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6",
        "[&_ol]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6",
        "[&_li>p]:mb-1",
      ].join(" ")}
    >
      {renderNode(content)}
    </div>
  );
}
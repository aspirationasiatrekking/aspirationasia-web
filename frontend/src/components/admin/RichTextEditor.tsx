"use client";

import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link2,
  Undo2,
  Redo2,
} from "lucide-react";

interface RichTextEditorProps {
  initialContent: JSONContent;
  onChange: (content: JSONContent) => void;
  disabled?: boolean;
}

function isSafeLink(value: string): boolean {
  if (
    !value ||
    value.length > 2048 ||
    /[\s\\\u0000-\u001f\u007f]/.test(value)
  ) {
    return false;
  }

  if (/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/.test(value)) {
    return true;
  }

  if (!/^https:\/\//i.test(value)) {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function normalizeContent(
  node: JSONContent
): JSONContent {
  const result: JSONContent = {
    type: node.type,
  };

  if (node.type === "hardBreak") {
    return result;
  }

  if (node.text !== undefined) {
    result.text = node.text;
  }

  if (node.type === "heading") {
    result.attrs = {
      level: node.attrs?.level,
    };
  }

  if (node.type === "orderedList") {
    result.attrs = {
      start: node.attrs?.start ?? 1,
    };
  }

  if (node.marks) {
    result.marks = node.marks.map((mark) =>
      mark.type === "link"
        ? {
            type: "link",
            attrs: {
              href: mark.attrs?.href,
            },
          }
        : {
            type: mark.type,
          }
    );
  }

  if (node.content) {
    result.content = node.content.map(normalizeContent);
  }

  return result;
}

export default function RichTextEditor({
  initialContent,
  onChange,
  disabled = false,
}: RichTextEditorProps) {
  const [linkUrl, setLinkUrl] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [linkError, setLinkError] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        heading: {
          levels: [2, 3, 4],
        },
        hardBreak: {
          keepMarks: false,
        },
        link: {
          openOnClick: false,
          autolink: false,
          linkOnPaste: false,
          defaultProtocol: "https",
          isAllowedUri: (url) => isSafeLink(url),
          HTMLAttributes: {
            class: "text-sky-800 underline",
            rel: "noopener noreferrer",
          },
        },
      }),
    ],
    content: initialContent,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editable: !disabled,
    editorProps: {
      attributes: {
        class: [
          "min-h-72 px-5 py-4 text-sm leading-7 outline-none",
          "[&_p]:mb-3",
          "[&_h2]:my-4 [&_h2]:text-xl [&_h2]:font-semibold",
          "[&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold",
          "[&_h4]:my-2 [&_h4]:text-base [&_h4]:font-semibold",
          "[&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-6",
          "[&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6",
          "[&_a]:text-sky-800 [&_a]:underline",
        ].join(" "),
        "aria-label": "Detailed package overview",
      },
    },
    onUpdate: ({ editor }) => {
      onChange(normalizeContent(editor.getJSON()));
    },
  });

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);

  if (!editor) {
    return (
      <div className="rounded-lg border border-slate-200 p-6 text-sm text-slate-500">
        Loading editor...
      </div>
    );
  }

  const toolbarClass = (active = false) =>
    `rounded p-2 hover:bg-slate-200 disabled:opacity-40 ${
      active
        ? "bg-sky-100 text-sky-900"
        : "text-slate-700"
    }`;

  function openLinkEditor() {
    if (!editor || disabled) return;

    if (
      editor.state.selection.empty &&
      !editor.isActive("link")
    ) {
      setLinkError("Select the text you want to link first.");
      setShowLink(false);
      return;
    }

    setLinkError("");

    const href = editor.getAttributes("link").href;

    setLinkUrl(typeof href === "string" ? href : "");
    setShowLink(true);
  }

  function applyLink() {
    if (!editor || disabled) return;

    const url = linkUrl.trim();

    if (!isSafeLink(url)) {
      setLinkError("Use an internal path or a valid HTTPS URL.");
      return;
    }

    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: url })
      .run();

    setShowLink(false);
    setLinkError("");
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 p-2">
        <select
          aria-label="Text style"
          disabled={disabled}
          value={
            editor.isActive("heading", { level: 2 })
              ? "2"
              : editor.isActive("heading", { level: 3 })
                ? "3"
                : editor.isActive("heading", { level: 4 })
                  ? "4"
                  : "paragraph"
          }
          onChange={(event) => {
            const value = event.target.value;

            if (value === "paragraph") {
              editor.chain().focus().setParagraph().run();
            } else {
              editor
                .chain()
                .focus()
                .setHeading({
                  level: Number(value) as 2 | 3 | 4,
                })
                .run();
            }
          }}
          className="rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
        >
          <option value="paragraph">Paragraph</option>
          <option value="2">Heading 2</option>
          <option value="3">Heading 3</option>
          <option value="4">Heading 4</option>
        </select>

        <button
          type="button"
          title="Bold"
          aria-label="Bold"
          aria-pressed={editor.isActive("bold")}
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().toggleBold().run()
          }
          className={toolbarClass(editor.isActive("bold"))}
        >
          <Bold size={17} />
        </button>

        <button
          type="button"
          title="Italic"
          aria-label="Italic"
          aria-pressed={editor.isActive("italic")}
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().toggleItalic().run()
          }
          className={toolbarClass(editor.isActive("italic"))}
        >
          <Italic size={17} />
        </button>

        <button
          type="button"
          title="Underline"
          aria-label="Underline"
          aria-pressed={editor.isActive("underline")}
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().toggleUnderline().run()
          }
          className={toolbarClass(
            editor.isActive("underline")
          )}
        >
          <Underline size={17} />
        </button>

        <button
          type="button"
          title="Bullet list"
          aria-label="Bullet list"
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().toggleBulletList().run()
          }
          className={toolbarClass(
            editor.isActive("bulletList")
          )}
        >
          <List size={17} />
        </button>

        <button
          type="button"
          title="Numbered list"
          aria-label="Numbered list"
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().toggleOrderedList().run()
          }
          className={toolbarClass(
            editor.isActive("orderedList")
          )}
        >
          <ListOrdered size={17} />
        </button>

        <button
          type="button"
          title="Insert or edit link"
          aria-label="Insert or edit link"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={openLinkEditor}
          className={toolbarClass(editor.isActive("link"))}
        >
          <Link2 size={17} />
        </button>

        <button
          type="button"
          title="Undo"
          aria-label="Undo"
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().undo().run()
          }
          className={toolbarClass()}
        >
          <Undo2 size={17} />
        </button>

        <button
          type="button"
          title="Redo"
          aria-label="Redo"
          disabled={disabled}
          onClick={() =>
            editor.chain().focus().redo().run()
          }
          className={toolbarClass()}
        >
          <Redo2 size={17} />
        </button>
      </div>

      {showLink && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-sky-50 p-3">
          <input
            aria-label="Link URL"
            value={linkUrl}
            disabled={disabled}
            onChange={(event) =>
              setLinkUrl(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
            placeholder="/trips/annapurna-trek or https://..."
            className="min-w-48 flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          />

          <button
            type="button"
            disabled={disabled}
            onClick={applyLink}
            className="rounded bg-sky-800 px-3 py-2 text-sm text-white"
          >
            Apply link
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              editor
                .chain()
                .focus()
                .extendMarkRange("link")
                .unsetLink()
                .run();

              setShowLink(false);
              setLinkError("");
            }}
            className="text-sm text-red-700"
          >
            Remove
          </button>

          <button
            type="button"
            onClick={() => {
              setShowLink(false);
              setLinkError("");
            }}
            className="text-sm text-slate-600"
          >
            Cancel
          </button>
        </div>
      )}

      {linkError && (
        <p role="alert" className="px-4 pt-3 text-sm text-red-700">
          {linkError}
        </p>
      )}

      <EditorContent editor={editor} />
    </div>
  );
}
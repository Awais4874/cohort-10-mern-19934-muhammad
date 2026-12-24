import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Save, Underline, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Note } from "../types";

const markdownToHtml = (markdown: string) =>
  renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown || ""}</ReactMarkdown>);

const serializeInline = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  const children = Array.from(node.childNodes).map(serializeInline).join("");
  switch (node.tagName.toLowerCase()) {
    case "strong":
    case "b": return children ? `**${children}**` : "";
    case "em":
    case "i": return children ? `*${children}*` : "";
    case "u": return children ? `<u>${children}</u>` : "";
    case "del":
    case "s": return children ? `~~${children}~~` : "";
    case "code": return `\`${children}\``;
    case "a": {
      const href = node.getAttribute("href") ?? "";
      return /^(https?:|mailto:)/i.test(href) ? `[${children}](${href})` : children;
    }
    case "br": return "\n";
    default: return children;
  }
};

const htmlToMarkdown = (html: string): string => {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const renderBlock = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement)) return "";
    const tag = node.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.children).filter((child) => child.tagName.toLowerCase() === "li");
      return items.map((item, index) => {
        const body = Array.from(item.childNodes).map((child) =>
          child instanceof HTMLElement && ["ul", "ol"].includes(child.tagName.toLowerCase())
            ? "" : renderBlock(child),
        ).join("").trim();
        const nested = Array.from(item.children)
          .filter((child) => ["ul", "ol"].includes(child.tagName.toLowerCase()))
          .map(renderBlock).join("");
        return tag === "ol" ? `${index + 1}. ${body}${nested}` : `- ${body}${nested}`;
      }).join("\n") + "\n";
    }
    if (tag === "li") return Array.from(node.childNodes).map(renderBlock).join("");
    const inner = Array.from(node.childNodes).map((child) =>
      child instanceof HTMLElement && ["ul", "ol"].includes(child.tagName.toLowerCase())
        ? renderBlock(child) : renderBlock(child),
    ).join("");
    if (/^h[1-6]$/.test(tag)) return `${"#".repeat(Number(tag[1]))} ${inner.trim()}\n\n`;
    if (tag === "p" || tag === "div" || tag === "blockquote") {
      const prefix = tag === "blockquote" ? "> " : "";
      return `${prefix}${inner.trim()}\n\n`;
    }
    return serializeInline(node);
  };
  return Array.from(parsed.body.childNodes).map(renderBlock).join("")
    .replace(/[\t ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

type NoteDraft = { title: string; content: string; tags: string[] };

export function NoteEditor({
  note,
  onClose,
  onSave,
}: {
  note: Note | null;
  onClose: () => void;
  onSave: (data: NoteDraft) => Promise<void>;
}) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [tags, setTags] = useState(note?.tags.join(", ") ?? "");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editorRef = useRef<HTMLDivElement>(null);
  const initialHtml = useMemo(() => markdownToHtml(note?.content ?? ""), [note?._id]);

  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = initialHtml;
  }, [initialHtml]);

  const syncContent = () => {
    if (editorRef.current) setContent(htmlToMarkdown(editorRef.current.innerHTML));
  };

  const runCommand = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncContent();
  };

  const addLink = () => {
    const href = window.prompt("Enter the link URL (https://…):");
    if (href && /^https?:\/\//i.test(href)) runCommand("createLink", href);
  };

  const onEditorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const commands: Record<string, string> = { b: "bold", i: "italic", u: "underline" };
    if (commands[key]) {
      event.preventDefault();
      runCommand(commands[key]);
    } else if (key === "k") {
      event.preventDefault();
      addLink();
    } else if (event.shiftKey && (key === "8" || event.code === "Digit8")) {
      event.preventDefault();
      runCommand("insertUnorderedList");
    } else if (event.shiftKey && (key === "7" || event.code === "Digit7")) {
      event.preventDefault();
      runCommand("insertOrderedList");
    }
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    syncContent();
    const latestContent = editorRef.current ? htmlToMarkdown(editorRef.current.innerHTML) : content;
    setBusy(true);
    setError("");
    try {
      await onSave({
        title: title.trim(),
        content: latestContent,
        tags: [...new Set(tags.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 10),
      });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } }).response?.data?.message ||
          "Unable to save note.",
      );
    } finally {
      setBusy(false);
    }
  }

  const toolbarButton = (label: string, command: string, icon: ReactNode, value?: string) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => runCommand(command, value)}
    >
      {icon}
    </button>
  );

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="editor" onSubmit={submit}>
        <header className="editorhead">
          <div>
            <span className="eyebrow">{note ? "REFINE YOUR THOUGHT" : "CAPTURE A THOUGHT"}</span>
            <h2>{note ? "Edit note" : "New note"}</h2>
          </div>
          <button type="button" className="icon" onClick={onClose} aria-label="Close editor"><X /></button>
        </header>
        <input
          aria-label="Note title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Give this note a title…"
          required
        />
        <div className="editorbar" role="toolbar" aria-label="Text formatting">
          {toolbarButton("Bold (Ctrl+B)", "bold", <Bold size={16} />)}
          {toolbarButton("Italic (Ctrl+I)", "italic", <Italic size={16} />)}
          {toolbarButton("Underline (Ctrl+U)", "underline", <Underline size={16} />)}
          {toolbarButton("Heading", "formatBlock", <Heading2 size={16} />, "h2")}
          {toolbarButton("Bulleted list (Ctrl+Shift+8)", "insertUnorderedList", <List size={16} />)}
          {toolbarButton("Numbered list (Ctrl+Shift+7)", "insertOrderedList", <ListOrdered size={16} />)}
          <button type="button" title="Link (Ctrl+K)" aria-label="Link (Ctrl+K)" onMouseDown={(event) => event.preventDefault()} onClick={addLink}>
            <Link2 size={16} />
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={() => { syncContent(); setPreview((v) => !v); }}>
            {preview ? "Write" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="preview">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content || "Nothing to preview."}</ReactMarkdown>
          </div>
        ) : (
          <div
            ref={editorRef}
            className="rich-editor"
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label="Note content"
            aria-multiline="true"
            data-placeholder="Start writing… Select text and use the toolbar or Ctrl+B / Ctrl+I."
            onInput={syncContent}
            onKeyDown={onEditorKeyDown}
          />
        )}
        <label className="eyebrow">
          TAGS
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="work, ideas, reading (comma separated)" />
        </label>
        {error && <p className="error">{error}</p>}
        <footer className="editorfoot">
          <small className="muted">{content.length.toLocaleString()} / 20,000 characters</small>
          <button className="primary" disabled={busy || !title.trim() || !content.trim()}>
            <Save size={16} /> {busy ? "Saving…" : "Save note"}
          </button>
        </footer>
      </form>
    </div>
  );
}

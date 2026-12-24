import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Save, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Note } from "../types";

const markdownToHtml = (markdown: string) =>
  renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown || ""}</ReactMarkdown>);

const inlineMarkdown = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  const children = Array.from(node.childNodes).map(inlineMarkdown).join("");
  switch (node.tagName.toLowerCase()) {
    case "strong":
    case "b": return children ? `**${children}**` : "";
    case "em":
    case "i": return children ? `*${children}*` : "";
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

const listMarkdown = (list: HTMLElement, depth = 0): string => {
  const ordered = list.tagName.toLowerCase() === "ol";
  const start = Number(list.getAttribute("start") || 1);
  const indent = "  ".repeat(depth);
  return Array.from(list.children)
    .filter((child) => child.tagName.toLowerCase() === "li")
    .map((item, index) => {
      const nestedLists = Array.from(item.children)
        .filter((child) => ["ul", "ol"].includes(child.tagName.toLowerCase())) as HTMLElement[];
      const body = Array.from(item.childNodes)
        .filter((child) => !(child instanceof HTMLElement && ["ul", "ol"].includes(child.tagName.toLowerCase())))
        .map(inlineMarkdown).join("").replace(/\s+$/g, "");
      const marker = ordered ? `${start + index}.` : "-";
      const nested = nestedLists.map((nestedList) => listMarkdown(nestedList, depth + 1)).join("");
      return `${indent}${marker} ${body}\n${nested}`;
    }).join("");
};

const htmlToMarkdown = (html: string): string => {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const blocks = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement)) return "";
    const tag = node.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") return listMarkdown(node);
    if (/^h[1-6]$/.test(tag)) return `${"#".repeat(Number(tag[1]))} ${Array.from(node.childNodes).map(inlineMarkdown).join("").trim()}\n\n`;
    if (tag === "blockquote") {
      const text = Array.from(node.childNodes).map(blocks).join("").trim();
      return text.split("\n").map((line) => `> ${line}`).join("\n") + "\n\n";
    }
    if (tag === "p" || tag === "div") return Array.from(node.childNodes).map((child) =>
      child instanceof HTMLElement && ["ul", "ol"].includes(child.tagName.toLowerCase())
        ? blocks(child) : inlineMarkdown(child),
    ).join("").trim() + "\n\n";
    return inlineMarkdown(node);
  };
  return Array.from(parsed.body.childNodes).map(blocks).join("")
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

  useEffect(() => {
    if (!preview && editorRef.current) editorRef.current.innerHTML = markdownToHtml(content);
  }, [preview]); // Populate on mount and when returning from preview; do not overwrite active typing.

  const syncContent = () => {
    if (editorRef.current) setContent(htmlToMarkdown(editorRef.current.innerHTML));
  };

  const applyList = (kind: "ul" | "ol") => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    const parentElement = range.startContainer.nodeType === Node.ELEMENT_NODE
      ? range.startContainer as HTMLElement : range.startContainer.parentElement;
    const existingList = parentElement?.closest("ul, ol");
    if (existingList && editor.contains(existingList)) {
      const currentKind = existingList.tagName.toLowerCase();
      if (currentKind === kind) {
        const fragment = document.createDocumentFragment();
        Array.from(existingList.children).forEach((item) => {
          const paragraph = document.createElement("p");
          while (item.firstChild) paragraph.appendChild(item.firstChild);
          fragment.appendChild(paragraph);
        });
        existingList.replaceWith(fragment);
      } else {
        const replacement = document.createElement(kind);
        while (existingList.firstChild) replacement.appendChild(existingList.firstChild);
        existingList.replaceWith(replacement);
      }
      syncContent();
      return;
    }

    const selectedText = range.toString();
    const selectedBlocks = Array.from(editor.querySelectorAll("p, h1, h2, h3, h4, h5, h6"))
      .filter((candidate) => range.intersectsNode(candidate));
    const blockCandidate = parentElement?.closest("p, h1, h2, h3, h4, h5, h6, div");
    const currentBlock = blockCandidate === editor ? null : blockCandidate;
    const directText = parentElement === editor ? editor.textContent ?? "" : "";
    const sourceText = (currentBlock?.textContent || directText || selectedText).trim();
    if (!sourceText && selectedBlocks.length === 0) return;

    const list = document.createElement(kind);
    if (selectedBlocks.length > 0) {
      selectedBlocks.forEach((block) => {
        const item = document.createElement("li");
        Array.from(block.childNodes).forEach((child) => item.appendChild(child.cloneNode(true)));
        list.appendChild(item);
      });
    } else if (currentBlock) {
      const item = document.createElement("li");
      Array.from(currentBlock.childNodes).forEach((child) => item.appendChild(child.cloneNode(true)));
      list.appendChild(item);
    } else {
      sourceText.split(/\\r?\\n/).filter((line) => line.trim()).forEach((line) => {
        const item = document.createElement("li");
        item.textContent = line;
        list.appendChild(item);
      });
    }
    if (selectedBlocks.length > 0) {
      selectedBlocks[0].replaceWith(list);
      selectedBlocks.slice(1).forEach((candidate) => candidate.remove());
    } else if (currentBlock && editor.contains(currentBlock)) {
      currentBlock.replaceWith(list);
    } else if (directText && !selectedText) {
      editor.replaceChildren(list);
    } else {
      range.deleteContents();
      range.insertNode(list);
    }
    const lastItem = list.lastElementChild;
    if (lastItem) {
      const caret = document.createRange();
      caret.selectNodeContents(lastItem);
      caret.collapse(false);
      selection.removeAllRanges();
      selection.addRange(caret);
    }
    editor.focus();
    syncContent();
  };

  const runCommand = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    if (command === "insertUnorderedList") return applyList("ul");
    if (command === "insertOrderedList") return applyList("ol");
    document.execCommand(command, false, value);
    syncContent();
  };

  const addLink = () => {
    const href = window.prompt("Enter the link URL (https://…):");
    if (href && /^(https?:\/\/|mailto:)/i.test(href)) runCommand("createLink", href);
  };

  const onEditorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const commands: Record<string, string> = { b: "bold", i: "italic" };
    if (commands[key]) {
      event.preventDefault();
      runCommand(commands[key]);
    } else if (key === "k") {
      event.preventDefault();
      addLink();
    } else if (event.shiftKey && (event.code === "Digit8" || key === "*")) {
      event.preventDefault();
      runCommand("insertUnorderedList");
    } else if (event.shiftKey && (event.code === "Digit7" || key === "&")) {
      event.preventDefault();
      runCommand("insertOrderedList");
    }
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const latestContent = editorRef.current ? htmlToMarkdown(editorRef.current.innerHTML) : content;
    setContent(latestContent);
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
        <input aria-label="Note title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Give this note a title…" required />
        <div className="editorbar" role="toolbar" aria-label="Text formatting">
          {toolbarButton("Bold (Ctrl+B)", "bold", <Bold size={16} />)}
          {toolbarButton("Italic (Ctrl+I)", "italic", <Italic size={16} />)}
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

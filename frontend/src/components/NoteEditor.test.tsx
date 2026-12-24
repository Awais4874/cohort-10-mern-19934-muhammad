import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NoteEditor } from "./NoteEditor";

describe("rich text note editor", () => {
  beforeEach(() => {
    document.execCommand = jest.fn(() => true);
  });

  const fillTitle = () => fireEvent.change(screen.getByRole("textbox", { name: "Note title" }), {
    target: { value: "Formatting test" },
  });

  it("maps Ctrl+B and Ctrl+I to native rich-text formatting commands", () => {
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={jest.fn().mockResolvedValue(undefined)} />);
    const editor = screen.getByRole("textbox", { name: "Note content" });
    fireEvent.keyDown(editor, { key: "b", ctrlKey: true });
    fireEvent.keyDown(editor, { key: "i", ctrlKey: true });
    expect(document.execCommand).toHaveBeenNthCalledWith(1, "bold", false, undefined);
    expect(document.execCommand).toHaveBeenNthCalledWith(2, "italic", false, undefined);
  });

  it("creates real unordered and ordered lists from selected text", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={onSave} />);
    fillTitle();
    const editor = screen.getByRole("textbox", { name: "Note content" }) as HTMLDivElement;
    editor.innerHTML = "<p>First <strong>item</strong></p><p>Second item</p>";
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor);
    selection?.removeAllRanges();
    selection?.addRange(range);

    fireEvent.click(screen.getByRole("button", { name: "Bulleted list (Ctrl+Shift+8)" }));
    fireEvent.input(editor);
    expect(editor.querySelector("ul")).toBeInTheDocument();
    expect(editor.querySelectorAll("ul > li")).toHaveLength(2);
    expect(editor.querySelector("ul > li strong")).toHaveTextContent("item");
    fireEvent.click(screen.getByRole("button", { name: /Save note/ }));
    await waitFor(() => expect(onSave).toHaveBeenNthCalledWith(1, expect.objectContaining({
      content: expect.stringContaining("- First **item**"),
    })));

    editor.innerHTML = "<p>First item</p><p>Second item</p>";
    const numberedRange = document.createRange();
    numberedRange.selectNodeContents(editor);
    selection?.removeAllRanges();
    selection?.addRange(numberedRange);
    fireEvent.click(screen.getByRole("button", { name: "Numbered list (Ctrl+Shift+7)" }));
    fireEvent.input(editor);
    expect(editor.querySelector("ol")).toBeInTheDocument();
    expect(editor.querySelectorAll("ol > li")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /Save note/ }));
    await waitFor(() => expect(onSave).toHaveBeenNthCalledWith(2, expect.objectContaining({
      content: expect.stringContaining("1. First item"),
    })));
  });

  it("supports keyboard shortcuts for bulleted and numbered lists", () => {
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={jest.fn().mockResolvedValue(undefined)} />);
    const editor = screen.getByRole("textbox", { name: "Note content" }) as HTMLDivElement;
    editor.innerHTML = "<p>Task one</p><p>Task two</p>";
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor);
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.keyDown(editor, { key: "*", code: "Digit8", ctrlKey: true, shiftKey: true });
    expect(editor.querySelectorAll("ul > li")).toHaveLength(2);

    editor.innerHTML = "<p>Task one</p><p>Task two</p>";
    const numberedRange = document.createRange();
    numberedRange.selectNodeContents(editor);
    selection?.removeAllRanges();
    selection?.addRange(numberedRange);
    fireEvent.keyDown(editor, { key: "&", code: "Digit7", ctrlKey: true, shiftKey: true });
    expect(editor.querySelectorAll("ol > li")).toHaveLength(2);
  });

  it("provides accessible toolbar buttons for common formatting", () => {
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={jest.fn().mockResolvedValue(undefined)} />);
    expect(screen.getByRole("toolbar", { name: "Text formatting" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bold (Ctrl+B)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Italic (Ctrl+I)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Heading" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bulleted list (Ctrl+Shift+8)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Numbered list (Ctrl+Shift+7)" })).toBeInTheDocument();
  });

  it("converts visible rich-text formatting back to Markdown when saving", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={onSave} />);
    fillTitle();
    const editor = screen.getByRole("textbox", { name: "Note content" });
    editor.innerHTML = "<p>Hello <strong>bold</strong> and <em>italic</em></p>";
    fireEvent.input(editor);
    fireEvent.click(screen.getByRole("button", { name: /Save note/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      title: "Formatting test",
      content: "Hello **bold** and *italic*",
      tags: [],
    }));
  });
});

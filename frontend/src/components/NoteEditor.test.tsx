import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NoteEditor } from "./NoteEditor";

describe("rich text note editor", () => {
  beforeEach(() => {
    document.execCommand = jest.fn(() => true);
  });

  it("maps Ctrl+B and Ctrl+I to native rich-text formatting commands", () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={onSave} />);
    const editor = screen.getByRole("textbox", { name: "Note content" });

    fireEvent.keyDown(editor, { key: "b", ctrlKey: true });
    fireEvent.keyDown(editor, { key: "i", ctrlKey: true });

    expect(document.execCommand).toHaveBeenNthCalledWith(1, "bold", false, undefined);
    expect(document.execCommand).toHaveBeenNthCalledWith(2, "italic", false, undefined);
  });

  it("supports keyboard shortcuts for bulleted and numbered lists", () => {\n    render(<NoteEditor note={null} onClose={jest.fn()} onSave={jest.fn().mockResolvedValue(undefined)} />);\n    const editor = screen.getByRole("textbox", { name: "Note content" });\n\n    fireEvent.keyDown(editor, { key: "*", code: "Digit8", ctrlKey: true, shiftKey: true });\n    fireEvent.keyDown(editor, { key: "&", code: "Digit7", ctrlKey: true, shiftKey: true });\n\n    expect(document.execCommand).toHaveBeenNthCalledWith(1, "insertUnorderedList", false, undefined);\n    expect(document.execCommand).toHaveBeenNthCalledWith(2, "insertOrderedList", false, undefined);\n  });\n\n  it("provides accessible toolbar buttons for common formatting", () => {
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={jest.fn().mockResolvedValue(undefined)} />);

    expect(screen.getByRole("toolbar", { name: "Text formatting" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bold (Ctrl+B)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Italic (Ctrl+I)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Heading" })).toBeInTheDocument();\n    expect(screen.getByRole("button", { name: "Bulleted list (Ctrl+Shift+8)" })).toBeInTheDocument();
  });

  it("converts visible rich-text formatting back to Markdown when saving", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<NoteEditor note={null} onClose={jest.fn()} onSave={onSave} />);

    fireEvent.change(screen.getByRole("textbox", { name: "Note title" }), {
      target: { value: "Formatting test" },
    });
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

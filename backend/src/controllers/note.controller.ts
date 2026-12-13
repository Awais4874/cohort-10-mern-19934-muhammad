import type { Request, Response } from "express";
import { createNote, deleteNote, getNote, listNotes, updateNote } from "../services/note.service.js";
import { validateTags, validateText } from "../middleware/validate.middleware.js";

const userId = (req: Request): string => req.auth!.userId;

export const list = async (req: Request, res: Response): Promise<void> => {
  const result = await listNotes(userId(req), {
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    tag: typeof req.query.tag === "string" ? req.query.tag : undefined,
    page: typeof req.query.page === "string" ? req.query.page : undefined,
    limit: typeof req.query.limit === "string" ? req.query.limit : undefined
  });
  res.status(200).json({ success: true, data: result });
};

export const create = async (req: Request, res: Response): Promise<void> => {
  const title = validateText(req.body.title, "Title", 1, 120);
  const content = validateText(req.body.content, "Content", 1, 20000);
  const note = await createNote(userId(req), { title, content, tags: validateTags(req.body.tags) });
  res.status(201).json({ success: true, data: { note } });
};

export const get = async (req: Request, res: Response): Promise<void> => {
  const note = await getNote(userId(req), req.params.id!);
  res.status(200).json({ success: true, data: { note } });
};

export const update = async (req: Request, res: Response): Promise<void> => {
  const input: { title?: string; content?: string; tags?: string[] } = {};
  if (req.body.title !== undefined) input.title = validateText(req.body.title, "Title", 1, 120);
  if (req.body.content !== undefined) input.content = validateText(req.body.content, "Content", 1, 20000);
  if (req.body.tags !== undefined) input.tags = validateTags(req.body.tags);
  const note = await updateNote(userId(req), req.params.id!, input);
  res.status(200).json({ success: true, data: { note } });
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  await deleteNote(userId(req), req.params.id!);
  res.status(200).json({ success: true, message: "Note deleted successfully." });
};

import { Types, type FilterQuery } from "mongoose";
import { Note, type NoteRecord } from "../models/note.model.js";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";

const plainText = (value: string, field: string): string => {
  if (/[<>]/.test(value)) throw new ApiError(400, `${field} must be plain text; HTML markup is not accepted.`);
  return value.trim();
};

export const listNotes = async (userId: string, query: { q?: string; tag?: string; page?: string; limit?: string }) => {
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit ?? "10", 10) || 10));
  const filter: FilterQuery<NoteRecord> = { userId: new Types.ObjectId(userId) };
  if (query.tag?.trim()) filter.tags = query.tag.trim().toLowerCase();
  if (query.q?.trim()) {
    const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ title: { $regex: escaped, $options: "i" } }, { content: { $regex: escaped, $options: "i" } }];
  }
  const [items, total] = await Promise.all([
    Note.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Note.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const createNote = async (userId: string, input: { title: string; content: string; tags?: string[] }) => {
  const note = await Note.create({ userId: new Types.ObjectId(userId), title: plainText(input.title, "Title"), content: plainText(input.content, "Content"), tags: input.tags ?? [] });
  logger.info({ userId, noteId: String(note._id) }, "Note created");
  return note;
};

export const updateNote = async (userId: string, noteId: string, input: { title?: string; content?: string; tags?: string[] }) => {
  if (!Types.ObjectId.isValid(noteId)) throw new ApiError(400, "Note ID is invalid.");
  const update: Record<string, unknown> = {};
  if (input.title !== undefined) update.title = plainText(input.title, "Title");
  if (input.content !== undefined) update.content = plainText(input.content, "Content");
  if (input.tags !== undefined) update.tags = input.tags;
  if (Object.keys(update).length === 0) throw new ApiError(400, "Provide at least one field to update.");
  const note = await Note.findOneAndUpdate({ _id: noteId, userId }, { $set: update }, { new: true, runValidators: true });
  if (!note) throw new ApiError(404, "Note not found.");
  logger.info({ userId, noteId }, "Note updated");
  return note;
};

export const getNote = async (userId: string, noteId: string) => {
  if (!Types.ObjectId.isValid(noteId)) throw new ApiError(400, "Note ID is invalid.");
  const note = await Note.findOne({ _id: noteId, userId });
  if (!note) throw new ApiError(404, "Note not found.");
  return note;
};

export const deleteNote = async (userId: string, noteId: string) => {
  if (!Types.ObjectId.isValid(noteId)) throw new ApiError(400, "Note ID is invalid.");
  const note = await Note.findOneAndDelete({ _id: noteId, userId });
  if (!note) throw new ApiError(404, "Note not found.");
  logger.info({ userId, noteId }, "Note deleted");
};

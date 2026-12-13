import { Schema, model, type Model, type Types } from "mongoose";

export interface NoteRecord {
  userId: Types.ObjectId;
  title: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const noteSchema = new Schema<NoteRecord>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  content: { type: String, required: true, maxlength: 20000 },
  tags: { type: [String], default: [] }
}, { timestamps: true });

noteSchema.index({ userId: 1, updatedAt: -1 });
noteSchema.index({ userId: 1, tags: 1 });

export const Note: Model<NoteRecord> = model<NoteRecord>("Note", noteSchema);

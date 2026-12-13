import type { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError.js";

export const requireObjectBody = (req: Request, _res: Response, next: NextFunction): void => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    next(new ApiError(400, "Request body must be a JSON object."));
    return;
  }
  next();
};

export const validateText = (value: unknown, field: string, min: number, max: number): string => {
  if (typeof value !== "string") throw new ApiError(400, `${field} must be a string.`);
  const cleaned = value.trim();
  if (cleaned.length < min || cleaned.length > max) {
    throw new ApiError(400, `${field} must be between ${min} and ${max} characters.`);
  }
  return cleaned;
};

export const validateEmail = (value: unknown): string => {
  const email = validateText(value, "Email", 5, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "Please provide a valid email address.");
  return email;
};

export const validatePassword = (value: unknown): string => {
  if (typeof value !== "string" || value.length < 10 || value.length > 128) {
    throw new ApiError(400, "Password must be between 10 and 128 characters.");
  }
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
    throw new ApiError(400, "Password must include lowercase, uppercase, and numeric characters.");
  }
  return value;
};

export const validateTags = (value: unknown): string[] => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10 || value.some(tag => typeof tag !== "string")) {
    throw new ApiError(400, "Tags must be an array containing up to 10 strings.");
  }
  return [...new Set(value.map(tag => (tag as string).trim().toLowerCase()).filter(Boolean))].slice(0, 10);
};

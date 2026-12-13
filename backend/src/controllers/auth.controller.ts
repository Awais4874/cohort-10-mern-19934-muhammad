import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { loginUser, refreshUserSession, registerUser, revokeAllSessions, revokeSession } from "../services/auth.service.js";
import { validateEmail, validatePassword, validateText } from "../middleware/validate.middleware.js";
import { ApiError } from "../utils/ApiError.js";

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: "strict" as const,
  path: "/api/v1/auth",
  expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
});

const setRefreshCookie = (res: Response, token: string): void => { res.cookie("notesmesh_refresh", token, cookieOptions()); };
const clearRefreshCookie = (res: Response): void => { res.clearCookie("notesmesh_refresh", { httpOnly: true, secure: env.nodeEnv === "production", sameSite: "strict", path: "/api/v1/auth" }); };
const readCookie = (req: Request, name: string): string | undefined => {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  const entry = raw.split(";").map(x => x.trim()).find(x => x.startsWith(`${name}=`));
  if (!entry) return undefined;
  try { return decodeURIComponent(entry.slice(name.length + 1)); } catch { return undefined; }
};

export const register = async (req: Request, res: Response): Promise<void> => {
  const name = validateText(req.body.name, "Name", 2, 60);
  const email = validateEmail(req.body.email);
  const password = validatePassword(req.body.password);
  const result = await registerUser({ name, email, password });
  setRefreshCookie(res, result.refreshToken);
  res.status(201).json({ success: true, message: "Account created successfully.", data: { user: result.user, accessToken: result.accessToken } });
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const email = validateEmail(req.body.email);
  if (typeof req.body.password !== "string" || !req.body.password) throw new ApiError(400, "Password is required.");
  const result = await loginUser(email, req.body.password);
  setRefreshCookie(res, result.refreshToken);
  res.status(200).json({ success: true, message: "Logged in successfully.", data: { user: result.user, accessToken: result.accessToken } });
};

export const refresh = async (req: Request, res: Response): Promise<void> => {
  const token = readCookie(req, "notesmesh_refresh");
  if (!token) throw new ApiError(401, "Refresh session is missing.");
  const result = await refreshUserSession(token);
  setRefreshCookie(res, result.refreshToken);
  res.status(200).json({ success: true, data: { user: result.user, accessToken: result.accessToken } });
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  await revokeSession(readCookie(req, "notesmesh_refresh"));
  clearRefreshCookie(res);
  res.status(200).json({ success: true, message: "Logged out successfully." });
};

export const logoutAll = async (req: Request, res: Response): Promise<void> => {
  await revokeAllSessions(req.auth!.userId);
  clearRefreshCookie(res);
  res.status(200).json({ success: true, message: "All sessions have been logged out." });
};

export const me = async (req: Request, res: Response): Promise<void> => {
  res.status(200).json({ success: true, data: { user: { id: req.auth!.userId, email: req.auth!.email } } });
};

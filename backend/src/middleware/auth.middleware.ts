import type { Request, Response, NextFunction } from "express";
import { readAccessToken } from "../utils/crypto.js";
import { ApiError } from "../utils/ApiError.js";

export const requireAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    next(new ApiError(401, "Authentication is required."));
    return;
  }
  try {
    const payload = readAccessToken(header.slice(7).trim());
    req.auth = { userId: payload.sub, email: payload.email };
    next();
  } catch {
    next(new ApiError(401, "Access token is invalid or expired."));
  }
};

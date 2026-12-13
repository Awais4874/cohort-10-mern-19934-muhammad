import { Types } from "mongoose";
import { User } from "../models/user.model.js";
import { Session } from "../models/session.model.js";
import { ApiError } from "../utils/ApiError.js";
import { createAccessToken, createRefreshToken, hashPassword, sha256, verifyPassword, readRefreshToken } from "../utils/crypto.js";
import { logger } from "../utils/logger.js";

const safeUser = (user: { _id: Types.ObjectId; name: string; email: string }) => ({
  id: String(user._id), name: user.name, email: user.email
});

export const registerUser = async (input: { name: string; email: string; password: string }) => {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (await User.exists({ email })) throw new ApiError(409, "An account with this email already exists.");
  try {
    const user = await User.create({ name, email, passwordHash: await hashPassword(input.password) });
    const result = await createSessionForUser(user);
    logger.info({ userId: String(user._id) }, "User registered");
    return result;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new ApiError(409, "An account with this email already exists.");
    }
    throw error;
  }
};

export const loginUser = async (emailInput: string, password: string) => {
  const email = emailInput.trim().toLowerCase();
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw new ApiError(401, "Email or password is incorrect.");
  const result = await createSessionForUser(user);
  logger.info({ userId: String(user._id) }, "User logged in");
  return result;
};

const createSessionForUser = async (user: { _id: Types.ObjectId; name: string; email: string }) => {
  const session = await Session.create({
    userId: user._id,
    refreshTokenHash: "pending",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    revokedAt: null
  });
  const refresh = createRefreshToken(String(user._id), user.email, String(session._id));
  session.refreshTokenHash = sha256(refresh.token);
  session.expiresAt = refresh.expiresAt;
  await session.save();
  return { user: safeUser(user), accessToken: createAccessToken(String(user._id), user.email), refreshToken: refresh.token, refreshTokenExpiresAt: refresh.expiresAt };
};

export const refreshUserSession = async (token: string) => {
  let payload;
  try { payload = readRefreshToken(token); } catch { throw new ApiError(401, "Refresh token is invalid or expired."); }
  const session = await Session.findById(payload.sid).select("+refreshTokenHash");
  if (!session || session.revokedAt || session.expiresAt <= new Date() || session.refreshTokenHash !== sha256(token) || String(session.userId) !== payload.sub) {
    throw new ApiError(401, "Refresh session is no longer valid.");
  }
  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, "Account no longer exists.");
  const next = createRefreshToken(String(user._id), user.email, String(session._id));
  session.refreshTokenHash = sha256(next.token);
  session.expiresAt = next.expiresAt;
  await session.save();
  return { user: safeUser(user), accessToken: createAccessToken(String(user._id), user.email), refreshToken: next.token, refreshTokenExpiresAt: next.expiresAt };
};

export const revokeSession = async (token: string | undefined): Promise<void> => {
  if (!token) return;
  try {
    const payload = readRefreshToken(token);
    const session = await Session.findById(payload.sid).select("+refreshTokenHash");
    if (session && session.refreshTokenHash === sha256(token)) {
      session.revokedAt = new Date();
      await session.save();
      logger.info({ userId: String(session.userId) }, "User logged out");
    }
  } catch { /* An invalid logout token is already unusable. */ }
};

export const revokeAllSessions = async (userId: string): Promise<void> => {
  await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  logger.info({ userId }, "All user sessions revoked");
};

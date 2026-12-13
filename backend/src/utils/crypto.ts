import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { env } from "../config/env.js";

const scrypt = promisify(scryptCallback);
const encode = (value: string): string => Buffer.from(value).toString("base64url");
const decode = (value: string): string => Buffer.from(value, "base64url").toString("utf8");

export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
};

export const verifyPassword = async (password: string, stored: string): Promise<boolean> => {
  const [algorithm, salt, expectedHex] = stored.split(":");
  if (algorithm !== "scrypt" || !salt || !expectedHex || !/^[a-f0-9]{128}$/i.test(expectedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await scrypt(password, salt, expected.length) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

type TokenPayload = { sub: string; email: string; type: "access" | "refresh"; sid?: string; iat: number; exp: number };

const createToken = (payload: TokenPayload, secret: string): string => {
  const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = encode(JSON.stringify(payload));
  const unsigned = `${header}.${body}`;
  const signature = createHmac("sha256", secret).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
};

const verifyToken = (token: string, secret: string): TokenPayload => {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");
  const [header, body, signature] = parts as [string, string, string];
  const expected = createHmac("sha256", secret).update(`${header}.${body}`).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error("Invalid token signature");
  const parsedHeader = JSON.parse(decode(header)) as { alg?: string; typ?: string };
  if (parsedHeader.alg !== "HS256" || parsedHeader.typ !== "JWT") throw new Error("Invalid token header");
  const payload = JSON.parse(decode(body)) as TokenPayload;
  if (!payload.sub || !payload.email || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) throw new Error("Expired or invalid token");
  return payload;
};

const expirySeconds = (value: string): number => {
  const match = /^(\d+)([smhd])$/.exec(value);
  if (!match) throw new Error("Invalid token expiry format");
  const amount = Number(match[1]);
  const unit = match[2];
  return amount * (unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400);
};

export const createAccessToken = (userId: string, email: string): string => {
  const now = Math.floor(Date.now() / 1000);
  return createToken({ sub: userId, email, type: "access", iat: now, exp: now + expirySeconds(env.jwt.accessExpiresIn) }, env.jwt.accessSecret);
};

export const createRefreshToken = (userId: string, email: string, sessionId: string): { token: string; expiresAt: Date } => {
  const now = Math.floor(Date.now() / 1000);
  const seconds = expirySeconds(env.jwt.refreshExpiresIn);
  const token = createToken({ sub: userId, email, type: "refresh", sid: sessionId, iat: now, exp: now + seconds }, env.jwt.refreshSecret);
  return { token, expiresAt: new Date((now + seconds) * 1000) };
};

export const readAccessToken = (token: string): TokenPayload => {
  const payload = verifyToken(token, env.jwt.accessSecret);
  if (payload.type !== "access") throw new Error("Wrong token type");
  return payload;
};

export const readRefreshToken = (token: string): TokenPayload => {
  const payload = verifyToken(token, env.jwt.refreshSecret);
  if (payload.type !== "refresh" || !payload.sid) throw new Error("Wrong token type");
  return payload;
};

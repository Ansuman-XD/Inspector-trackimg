import jwt from "jsonwebtoken";
import { config } from "../config.js";

export interface AccessTokenPayload {
  userId: string;
  badgeId: string;
  role: "admin" | "employee";
  name: string;
}

export interface RefreshTokenPayload {
  userId: string;
  tokenId: string;
  exp?: number;
}

export function generateAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: "15m",
  });
}

// export function generateRefreshToken(payload: RefreshTokenPayload): string {
//   return jwt.sign(payload, config.jwt.refreshSecret, {
//     expiresIn: "7d",
//   });
// }
export function generateRefreshToken(
  payload: RefreshTokenPayload,
  expiresInSeconds: number = 7 * 24 * 60 * 60,
): string {
  return jwt.sign({ userId: payload.userId, tokenId: payload.tokenId }, config.jwt.refreshSecret, {
    expiresIn: expiresInSeconds,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, config.jwt.accessSecret) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, config.jwt.refreshSecret) as RefreshTokenPayload;
}

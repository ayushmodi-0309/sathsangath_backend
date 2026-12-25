import crypto from "node:crypto";
import { prisma } from "./db";
import { config } from "./config";

export type RefreshKind = "member" | "account";

const hash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

/** Mints a refresh token for a member or account and stores only its hash. */
export async function issueRefreshToken(kind: RefreshKind, subjectId: string, platform?: string): Promise<string> {
  const token = crypto.randomBytes(48).toString("base64url");
  await prisma.refreshToken.create({
    data: { tokenHash: hash(token), kind, subjectId, platform: platform?.slice(0, 20), expiresAt: new Date(Date.now() + config.refreshDays * 86_400_000) },
  });
  return token;
}

/**
 * Trades a refresh token for its row, revoking it (rotation). Returns null if it is unknown,
 * expired or already used. A token used twice is treated as stolen: every session of that
 * subject is revoked.
 */
export async function consumeRefreshToken(token: string) {
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hash(token) } });
  if (!row) return null;
  if (row.revokedAt) {
    // Allow a short grace for a retried request whose response was lost; beyond it, assume theft.
    if (Date.now() - row.revokedAt.getTime() > 30_000) await revokeRefreshTokens(row.kind as RefreshKind, row.subjectId);
    return null;
  }
  if (row.expiresAt.getTime() < Date.now()) return null;
  // updateMany with revokedAt: null makes the rotation atomic if two requests race.
  const won = await prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date(), lastUsedAt: new Date() } });
  return won.count === 1 ? row : null;
}

export const revokeRefreshTokens = (kind: RefreshKind, subjectId: string) =>
  prisma.refreshToken.updateMany({ where: { kind, subjectId, revokedAt: null }, data: { revokedAt: new Date() } });

export const revokeRefreshToken = (token: string) =>
  prisma.refreshToken.updateMany({ where: { tokenHash: hash(token), revokedAt: null }, data: { revokedAt: new Date() } });

/** Housekeeping, run opportunistically: rows nobody can use any more. */
export const purgeRefreshTokens = () =>
  prisma.refreshToken.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: new Date(Date.now() - 7 * 86_400_000) } }] } });

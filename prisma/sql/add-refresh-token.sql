-- Rotating refresh tokens for the mobile app, so a session survives past the 7-day access token.
-- Only a SHA-256 of each token is stored. Additive only (one new table): safe to apply before or
-- after the API that uses it, but /auth/refresh needs it. Safe to run more than once.
--
--   cd sathsangath_backend && set -a && . ./.env && set +a
--   psql "$DIRECT_URL" -f prisma/sql/add-refresh-token.sql
--
-- NOT YET APPLIED.

BEGIN;

CREATE TABLE IF NOT EXISTS "RefreshToken" (
  "id"         TEXT         NOT NULL,
  "tokenHash"  TEXT         NOT NULL,
  "kind"       TEXT         NOT NULL,
  "subjectId"  TEXT         NOT NULL,
  "platform"   TEXT,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  "expiresAt"  TIMESTAMP(3) NOT NULL,
  "revokedAt"  TIMESTAMP(3),
  CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "RefreshToken_kind_subjectId_idx" ON "RefreshToken"("kind", "subjectId");
CREATE INDEX IF NOT EXISTS "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

COMMIT;

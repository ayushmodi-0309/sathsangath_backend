import { prisma } from "./db";

/** The pair is stored once, smaller id first, so (a, b) and (b, a) are the same row. */
export const pair = (a: string, b: string) => (a < b ? { memberAId: a, memberBId: b } : { memberAId: b, memberBId: a });

/** Whether our team has approved these two members to see each other's mobile number and email. */
export async function isContactShared(a: string, b: string) {
  try {
    return !!(await prisma.contactShare.findUnique({ where: { memberAId_memberBId: pair(a, b) }, select: { id: true } }));
  } catch (e) {
    console.error("contactShare lookup failed (run `prisma db push`?):", (e as Error).message); // never break a profile page over this
    return false;
  }
}

/** Both members have liked each other. */
export async function areMutual(a: string, b: string) {
  const n = await prisma.like.count({ where: { OR: [{ likerId: a, likedId: b }, { likerId: b, likedId: a }] } });
  return n === 2;
}

/** Ids of the members this viewer has been approved to see contact details (and names) of. Empty if the table is missing. */
export async function sharedWith(viewerId: string): Promise<Set<string>> {
  try {
    const rows = await prisma.contactShare.findMany({ where: { OR: [{ memberAId: viewerId }, { memberBId: viewerId }] }, select: { memberAId: true, memberBId: true } });
    return new Set(rows.map((r) => (r.memberAId === viewerId ? r.memberBId : r.memberAId)));
  } catch (e) {
    console.error("contactShare lookup failed (run `prisma db push`?):", (e as Error).message);
    return new Set();
  }
}

/** True when a database error means the ContactShare table has not been created yet. */
export const isMissingTable = (e: unknown) => (e as { code?: string })?.code === "P2021" || /ContactShare.*does not exist|relation .*ContactShare/i.test((e as Error)?.message ?? "");

/** Creates the table if the database has not been updated with `prisma db push` yet. Safe to run more than once. */
export async function ensureContactShareTable() {
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ContactShare" ("id" TEXT NOT NULL, "memberAId" TEXT NOT NULL, "memberBId" TEXT NOT NULL, "approvedBy" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ContactShare_pkey" PRIMARY KEY ("id"))`);
  await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "ContactShare_memberAId_memberBId_key" ON "ContactShare"("memberAId", "memberBId")`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "ContactShare_memberBId_idx" ON "ContactShare"("memberBId")`);
}

/**
 * Whether this member has a paid membership running today. Contact details are shown only to a paid member:
 * when two members liked each other and our team approved the pair, the one with a package sees the other's
 * mobile number and email, and a free member does not (they are offered an upgrade instead).
 */
export async function hasActivePlan(memberId: string) {
  const now = new Date();
  const n = await prisma.membershipPlan.count({ where: { memberId, startDate: { lte: now }, OR: [{ endDate: null }, { endDate: { gte: now } }] } });
  return n > 0;
}

/**
 * Who sees the other side's name, mobile number and email once our team has approved a pair:
 *   - a bride (female member) always does, whether she is on the free plan or a paid one;
 *   - a groom (male member) only does while he has a paid package running. A free groom sees nothing and is
 *     offered an upgrade instead.
 */
export async function canSeeContact(memberId: string) {
  const m = await prisma.member.findUnique({ where: { id: memberId }, select: { gender: true } });
  if (!m) return false;
  if (m.gender === "FEMALE") return true;
  return hasActivePlan(memberId);
}

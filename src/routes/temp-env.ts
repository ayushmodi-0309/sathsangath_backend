// TEMPORARY: returns every environment variable the server process can see.
// Owner (SUPER_ADMIN) only, never cached, and audited. DELETE this file and its
// mount in src/app.ts once the lost secrets are recovered, then rotate any
// secret that was read through it.
import { Router } from "express";
import { audit } from "../lib/util";
import { OWNER_ROLE, requireAdmin } from "../lib/auth";
import { wrap } from "../lib/http";

export const tempEnvRouter = Router();

tempEnvRouter.get("/", requireAdmin([OWNER_ROLE]), wrap(async (req, res) => {
  const env = Object.fromEntries(
    Object.entries(process.env).sort(([a], [b]) => a.localeCompare(b)),
  );
  const actorId = (req as { actor?: { id: string } }).actor?.id;
  await audit(actorId, "TEMP_ENV_DUMP", "system", undefined, { count: Object.keys(env).length })
    .catch((e) => console.error("temp-env audit failed:", e?.message ?? e));
  res.setHeader("Cache-Control", "no-store");
  res.json({ count: Object.keys(env).length, env });
}));

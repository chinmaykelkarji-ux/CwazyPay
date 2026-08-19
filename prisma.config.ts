import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * `prisma generate` loads this config but never opens a connection — only
 * the migrate commands actually need a reachable database. Using Prisma's
 * `env()` helper here would throw at config-load time whenever DATABASE_URL
 * is absent, which breaks CI and platform builds (Vercel runs `generate`
 * during the build, before runtime env vars are necessarily present).
 *
 * So the URL is read leniently and falls back to an obviously-named
 * placeholder: generate succeeds, while any migrate command fails with a
 * connection error that names the placeholder and points at the cause.
 */
const datasourceUrl = process.env.DATABASE_URL ?? "postgresql://DATABASE_URL-is-not-set";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: datasourceUrl,
  },
});

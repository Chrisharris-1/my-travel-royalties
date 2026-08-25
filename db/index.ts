/**
 * Database client — works on Vercel Postgres and locally via DATABASE_URL.
 *
 * On Cloudflare Workers use the D1 version in db/index.cf.ts instead.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

let _db: ReturnType<typeof drizzle> | null = null;

export function getDb() {
  if (_db) return _db;

  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. " +
      "Vercel: add it under Project Settings → Storage → Connect a Postgres database. " +
      "Local: set DATABASE_URL in .env"
    );
  }

  _db = drizzle(url, { schema });
  return _db;
}

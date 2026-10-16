import { neon } from "@neondatabase/serverless";

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.VERCEL_ENV === "production") {
    throw new Error("DATABASE_URL is required in the Vercel Production environment. Refusing to use local fallback storage.");
  }
  return url ? neon(url) : null;
}

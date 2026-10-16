if (!process.env.DATABASE_URL) {
  console.log("DATABASE_URL is not configured; database migration skipped.");
} else {
  await import("./migrate-neon.mjs");
}

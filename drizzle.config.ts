import { defineConfig } from "drizzle-kit";
import "dotenv/config";
import { databaseSslFor } from "./src/lib/db/ssl";

const databaseUrl = process.env.DATABASE_URL ?? "";

function postgresCredentials(connectionString: string) {
  const url = new URL(connectionString);
  const database = url.pathname.replace(/^\//, "");
  if (!database) {
    throw new Error("DATABASE_URL must include a database name.");
  }

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 5432,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
    ssl: databaseSslFor(connectionString),
  };
}

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: databaseUrl
    ? postgresCredentials(databaseUrl)
    : {
        host: "127.0.0.1",
        port: 5432,
        user: "vconvention",
        password: "",
        database: "vconvention",
      },
});

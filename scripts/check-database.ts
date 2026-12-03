import { checkDatabase } from "../src/lib/db/health";
import { closePool } from "../src/lib/db/client";
import { sanitizeErrorMessage } from "../src/lib/utils/redact";

async function main() {
  const result = await checkDatabase();
  if (!result.ok) {
    console.error("Database connection failed.");
    process.exitCode = 1;
    return;
  }
  console.log("Database connection succeeded.");
}

main()
  .catch((error: unknown) => {
    console.error(sanitizeErrorMessage(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });

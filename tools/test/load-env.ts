import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Local runs read the repo's .env. CI sets DATABASE_URL itself.
const envFile = resolve(import.meta.dirname, "../../.env");
if (!process.env.CI && existsSync(envFile)) process.loadEnvFile(envFile);

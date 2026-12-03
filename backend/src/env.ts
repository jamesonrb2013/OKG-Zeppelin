import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { rootDir } from "./paths.js";

export const CORE_GUILD_ID = "1488682722606977175";

const BUILT_IN_ALLOWED_SERVERS = [CORE_GUILD_ID];

const envType = z.object({
  KEY: z.string().length(32),

  CLIENT_ID: z.string().min(16),
  CLIENT_SECRET: z.string().length(32),
  BOT_TOKEN: z.string().min(50),

  DASHBOARD_URL: z.string().url(),
  API_URL: z.string().url(),
  MODERATION_API_URL: z.preprocess((v) => v === "" ? undefined : v, z.string().url().optional()),
  MODERATION_API_SECRET: z.preprocess((v) => v === "" ? undefined : v, z.string().min(32).optional()),

  STAFF: z
    .preprocess(
      (v) =>
        String(v)
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s !== ""),
      z.array(z.string()),
    )
    .optional(),

  DEFAULT_ALLOWED_SERVERS: z
    .preprocess(
      (value) => {
        const configured =
          typeof value === "string" ? value.split(",").map((item) => item.trim()).filter(Boolean) : [];
        return Array.from(new Set([...BUILT_IN_ALLOWED_SERVERS, ...configured]));
      },
      z.array(z.string()),
    )
    .default(BUILT_IN_ALLOWED_SERVERS),

  PHISHERMAN_API_KEY: z.string().optional(),
  FISHFISH_API_KEY: z.string().optional(),

  DEFAULT_SUCCESS_EMOJI: z.string().optional().default("✅"),
  DEFAULT_ERROR_EMOJI: z.string().optional().default("❌"),

  DB_HOST: z.string().optional(),
  DB_PORT: z.preprocess((v) => Number(v), z.number()).optional(),
  DB_USER: z.string().optional(),
  DB_PASSWORD: z.string().optional(),
  DB_DATABASE: z.string().optional(),

  REDIS_URL: z.string().min(1),
  REDIS_USERNAME: z.string().optional(),
  REDIS_PASSWORD: z.string().optional(),

  DEVELOPMENT_MYSQL_PASSWORD: z.string().optional(),

  API_PATH_PREFIX: z.string().optional(),

  DEBUG: z
    .string()
    .optional()
    .transform((str) => str === "true"),

  NODE_ENV: z.string().default("development"),
});

let toValidate = { ...process.env };
const envPath = path.join(rootDir, ".env");
if (fs.existsSync(envPath)) {
  const buf = fs.readFileSync(envPath);
  // Local .env values are defaults only. Deployment-injected environment variables
  // must win, especially API keys rotated in the hosting dashboard.
  toValidate = { ...dotenv.parse(buf), ...process.env };
}

export const env = envType.parse(toValidate);

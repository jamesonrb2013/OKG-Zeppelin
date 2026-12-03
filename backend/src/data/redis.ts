import { createClient } from "redis";
import { env } from "../env.js";

// Render injects REDIS_URL at runtime. Never bake environment-specific
// connection details into the image or source code.
const redisUrl = env.REDIS_URL.trim();
const parsedRedisUrl = new URL(redisUrl);

if (parsedRedisUrl.protocol !== "redis:" && parsedRedisUrl.protocol !== "rediss:") {
  throw new Error("[REDIS] REDIS_URL must use redis:// or rediss://");
}

if (!parsedRedisUrl.hostname) {
  throw new Error("[REDIS] REDIS_URL is missing its hostname");
}

// Optional ACL credentials can be supplied separately in Render. When present,
// they override credentials embedded in REDIS_URL without logging the secret.
if (env.REDIS_USERNAME || env.REDIS_PASSWORD) {
  parsedRedisUrl.username = env.REDIS_USERNAME || parsedRedisUrl.username || "default";
  parsedRedisUrl.password = env.REDIS_PASSWORD || parsedRedisUrl.password;
}

const connectionUrl = parsedRedisUrl.toString();

console.log(
  `[REDIS] Connecting to ${parsedRedisUrl.hostname}:${parsedRedisUrl.port || "6379"} using ${parsedRedisUrl.protocol === "rediss:" ? "TLS" : "plain TCP"}; authentication=${Boolean(parsedRedisUrl.username || parsedRedisUrl.password)}`,
);

export const redis = createClient({
  url: connectionUrl,
  socket: {
    reconnectStrategy: (retries, cause) => {
      const message = cause.message || "";

      if (/WRONGPASS|NOAUTH|Authentication required/i.test(message)) {
        console.error("[REDIS] Authentication was rejected. Verify REDIS_URL and the Key Value authentication setting.");
        return false;
      }

      const delay = Math.min(1000 * 2 ** retries, 15000);
      console.warn(`[REDIS] Connection lost; retrying in ${delay}ms (attempt ${retries + 1}): ${message}`);
      return delay;
    },
  },
});

redis.on("error", (error) => {
  console.error("[REDIS] Client error:", error.message);
});

await redis.connect();
console.log("[REDIS] Connected successfully");

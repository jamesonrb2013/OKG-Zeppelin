import { createClient } from "redis";
import { env } from "../env.js";

// Render Key Value internal connections are plain redis:// connections.
// This service and its Key Value instance are both in the Oregon region and
// share the same Render workspace. Internal authentication is disabled.
const RENDER_INTERNAL_REDIS_URL = "redis://red-dc8nj8flot8c73bar94g:6379";

// Use the known Render-private endpoint in production so a stale external
// rediss:// URL or stale REDIS_USERNAME/REDIS_PASSWORD values cannot override it.
// Local development continues to use REDIS_URL from the developer's environment.
const redisUrl =
  env.NODE_ENV === "production"
    ? RENDER_INTERNAL_REDIS_URL
    : env.REDIS_URL.trim();

const parsedRedisUrl = new URL(redisUrl);

if (parsedRedisUrl.protocol !== "redis:" && parsedRedisUrl.protocol !== "rediss:") {
  throw new Error("[REDIS] Redis URL must use redis:// or rediss://");
}

if (!parsedRedisUrl.hostname) {
  throw new Error("[REDIS] Redis URL is missing its hostname");
}

console.log(
  `[REDIS] Connecting to ${parsedRedisUrl.hostname}:${parsedRedisUrl.port || "6379"} using ${parsedRedisUrl.protocol === "rediss:" ? "TLS" : "plain TCP"}; authentication=${Boolean(parsedRedisUrl.username || parsedRedisUrl.password)}`,
);

export const redis = createClient({
  url: redisUrl,
  socket: {
    reconnectStrategy: (retries, cause) => {
      const message = cause.message || "";

      if (/WRONGPASS|NOAUTH|Authentication required/i.test(message)) {
        console.error("[REDIS] Authentication was rejected. Check the Key Value internal-authentication setting.");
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

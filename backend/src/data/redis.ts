import { createClient } from "redis";
import { env } from "../env.js";

// Silly type inference issue...
type RedisClient = ReturnType<typeof createClient>;

// Support both Render's private redis:// URL and its TLS-protected rediss://
// URL. Separate credential variables override credentials embedded in the URL.
const redisUrl = new URL(env.REDIS_URL);

if (redisUrl.protocol !== "redis:" && redisUrl.protocol !== "rediss:") {
  throw new Error("[REDIS] REDIS_URL must use redis:// or rediss://");
}

const username = env.REDIS_USERNAME || (redisUrl.username ? decodeURIComponent(redisUrl.username) : undefined);
const password = env.REDIS_PASSWORD || (redisUrl.password ? decodeURIComponent(redisUrl.password) : undefined);
const database = redisUrl.pathname.length > 1 ? Number(redisUrl.pathname.slice(1)) : undefined;
const port = Number(redisUrl.port || 6379);
const useTls = redisUrl.protocol === "rediss:";

if (!redisUrl.hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("[REDIS] REDIS_URL has an invalid host or port");
}

console.log(
  `[REDIS] Target ${redisUrl.hostname}:${port}; TLS=${useTls}; authentication=${Boolean(password)}; username=${username || (password ? "default" : "none")}`,
);

export const redis: RedisClient = createClient({
  socket: {
    host: redisUrl.hostname,
    port,
    ...(useTls ? { tls: true } : {}),
    reconnectStrategy: (retries, cause) => {
      const message = cause.message || "";
      if (/WRONGPASS|NOAUTH|Authentication required/i.test(message)) {
        console.error("[REDIS] Authentication rejected. Check REDIS_URL or REDIS_USERNAME/REDIS_PASSWORD in Render.");
        return false;
      }

      const delay = Math.min(1000 * 2 ** retries, 15000);
      console.warn(`[REDIS] Connection lost; retrying in ${delay}ms (attempt ${retries + 1}): ${message}`);
      return delay;
    },
  },
  ...(username ? { username } : {}),
  ...(password ? { password } : {}),
  ...(database !== undefined && Number.isInteger(database) ? { database } : {}),
});

redis.on("error", (error) => {
  console.error("[REDIS] Client error:", error.message);
});

await redis.connect();
console.log("[REDIS] Connected successfully");

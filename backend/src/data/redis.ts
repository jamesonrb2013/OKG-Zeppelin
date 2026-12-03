import { createClient } from "redis";
import { env } from "../env.js";

// Silly type inference issue...
type RedisClient = ReturnType<typeof createClient>;

// Render's documented authenticated URL is normally:
// redis://default:<password>@<host>:6379
// For compatibility with the URL format requested for this deployment:
// redis://<host>:<password>@<host>:6379
// treat a username equal to the Redis hostname as the Redis default user.
const redisUrl = new URL(env.REDIS_URL.trim());

if (redisUrl.protocol !== "redis:" && redisUrl.protocol !== "rediss:") {
  throw new Error("[REDIS] REDIS_URL must use redis:// or rediss://");
}

const hostname = redisUrl.hostname;
const urlUsername = redisUrl.username ? decodeURIComponent(redisUrl.username) : undefined;
const urlPassword = redisUrl.password ? decodeURIComponent(redisUrl.password) : undefined;

const usernameFromUrl =
  urlUsername && urlUsername.toLowerCase() === hostname.toLowerCase()
    ? "default"
    : urlUsername;

const username = env.REDIS_USERNAME?.trim() || usernameFromUrl;
const password = env.REDIS_PASSWORD || urlPassword;
const database = redisUrl.pathname.length > 1 ? Number(redisUrl.pathname.slice(1)) : undefined;
const port = Number(redisUrl.port || 6379);
const useTls = redisUrl.protocol === "rediss:";

if (!hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("[REDIS] REDIS_URL has an invalid host or port");
}

if ((username && !password) || (!username && password)) {
  throw new Error("[REDIS] Configure both a Redis username and password, or neither");
}

console.log(
  `[REDIS] Target ${hostname}:${port}; TLS=${useTls}; authentication=${Boolean(password)}; username=${username ?? "none"}`,
);

export const redis: RedisClient = createClient({
  url: redisUrl.toString(),
  // Explicit credentials are only supplied when configured. When the URL's
  // username is the hostname, the URL is normalized to Redis ACL user "default".
  ...(username || password
    ? {
        username: username ?? "default",
        password,
      }
    : {}),
  socket: {
    ...(useTls ? { tls: true } : {}),
    reconnectStrategy: (retries, cause) => {
      const message = cause.message || "";
      if (/WRONGPASS|NOAUTH|Authentication required/i.test(message)) {
        console.error("[REDIS] Authentication rejected. Check the Redis username/password configured in Render.");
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

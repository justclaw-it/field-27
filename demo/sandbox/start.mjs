/**
 * Runs everything in the demo container: Postgres, Auth, the Data API, Storage, the app and the
 * front door (door.mjs), on port 8080. The app itself also answers on 3000; don't publish that one.
 *
 *   DEMO_URL=<address> node start.mjs --build   once, while the image is built: makes the secrets, applies the
 *                            migrations, loads the sample company, then stops
 *   node start.mjs           a visitor's sandbox
 *
 * It sets everything the services need itself, since a sandbox host may drop an image's environment.
 *
 * The app isn't run as a production build (NODE_ENV), because a production build refuses the
 * stand-ins below: every email and text goes to the demo's own outbox, and calls to Stripe, Twilio
 * and the rest go to an address in here that turns them down.
 */
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const building = process.argv.includes("--build");
const SECRETS = "/demo/data/secrets.json";
if (building && !existsSync(SECRETS)) {
  const hex = (bytes) => randomBytes(bytes).toString("hex");
  writeFileSync(SECRETS, JSON.stringify({ db: hex(24), jwt: hex(32), encryption: randomBytes(32).toString("base64"), url: (process.env.DEMO_URL || "http://localhost:8080").replace(/\/$/, "") }), { mode: 0o600 });
}
const secrets = JSON.parse(readFileSync(SECRETS, "utf8"));
const { url } = secrets;
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** The app's own keys, made as apps/api/src/lib/stack.ts makes them. */
const key = (role) => {
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role, iss: "supabase", iat: 1_760_000_000, exp: 2_075_000_000 })}`;
  return `${unsigned}.${createHmac("sha256", secrets.jwt).update(unsigned).digest("base64url")}`;
};
const db = (user) => `postgres://${user}:${secrets.db}@127.0.0.1:5432/postgres`;
const base = { PATH: "/nix/var/nix/profiles/default/bin:/usr/lib/postgresql/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME: "/tmp", LANG: "en_US.UTF-8" };

const children = new Map();
let stopping = false;
function run(name, command, args, env, cwd = "/demo") {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "inherit", "inherit"] });
  children.set(name, child);
  child.on("error", (error) => console.error(`${name}: ${error.message}`));
  child.on("exit", (code, signal) => {
    children.delete(name);
    if (stopping) return;
    console.error(`${name} stopped (${signal ?? code}); ending the demo`);
    void stop(1);
  });
}
async function stop(code) {
  if (stopping) return;
  stopping = true;
  const end = (name, signal) => new Promise((resolve) => {
    const child = children.get(name);
    if (!child) return resolve();
    child.once("exit", resolve);
    child.kill(signal);
    setTimeout(() => child.kill("SIGKILL"), 10_000).unref(); // One that was still starting can miss the first signal.
  });
  await Promise.all([...children.keys()].filter((name) => name !== "db").map((name) => end(name, "SIGTERM")));
  await end("db", "SIGINT"); // Postgres's fast shutdown: saved, and quick to start again.
  process.exit(code);
}
process.on("SIGTERM", () => void stop(0));
process.on("SIGINT", () => void stop(0));

async function until(what, check, seconds = 120) {
  const deadline = Date.now() + seconds * 1000;
  while (!(await check().catch(() => false))) {
    if (stopping) return;
    if (Date.now() > deadline) throw new Error(`${what} didn't start within ${seconds} seconds`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  console.log(`${what} ready at ${process.uptime().toFixed(1)}s`);
}
const answers = (address) => async () => (await fetch(address, { signal: AbortSignal.timeout(2000) })).ok;
const finished = (command, args, env = base) => new Promise((resolve) => spawn(command, args, { env, stdio: building ? "inherit" : "ignore" }).on("exit", (code) => resolve(code)));

async function main() {
  // Durability is off: a sandbox's data is thrown away with it.
  const pg = {
    ...base, LANGUAGE: "en_US:en", LC_ALL: "en_US.UTF-8", LOCALE_ARCHIVE: "/nix/var/nix/profiles/default/lib/locale/locale-archive", GRN_PLUGINS_DIR: "/usr/lib/groonga/plugins",
    PGDATA: "/demo/data/pg", PGPORT: "5432", JWT_EXP: "3600", POSTGRES_PORT: "5432", POSTGRES_HOST: "/var/run/postgresql", POSTGRES_USER: "supabase_admin", POSTGRES_DB: "postgres", POSTGRES_PASSWORD: secrets.db,
    POSTGRES_INITDB_ARGS: "--allow-group-access --locale-provider=icu --encoding=UTF-8 --icu-locale=en_US.UTF-8",
  };
  const settings = ["config_file=/etc/postgresql/postgresql.conf", "data_directory=/demo/data/pg", "listen_addresses=127.0.0.1", "log_min_messages=fatal", "shared_buffers=64MB", "max_connections=60", "fsync=off", "synchronous_commit=off", "full_page_writes=off",
    // Only setting up uses the socket; its folder may not exist in a running sandbox.
    ...(building ? [] : ["unix_socket_directories="])];
  run("db", "docker-entrypoint.sh", ["postgres", ...settings.flatMap((s) => ["-c", s])], pg);
  await until("Postgres", async () => (await finished("pg_isready", ["-q", "-h", "127.0.0.1", "-U", "postgres"])) === 0);

  run("auth", "auth", [], {
    ...base, GOTRUE_DB_MIGRATIONS_PATH: "/usr/local/etc/auth/migrations", GOTRUE_API_HOST: "127.0.0.1", GOTRUE_API_PORT: "9999",
    API_EXTERNAL_URL: `${url}/auth/v1`, GOTRUE_DB_DRIVER: "postgres", GOTRUE_DB_DATABASE_URL: db("supabase_auth_admin"), GOTRUE_SITE_URL: url, GOTRUE_URI_ALLOW_LIST: `${url}/**`,
    GOTRUE_DISABLE_SIGNUP: "true", GOTRUE_EXTERNAL_EMAIL_ENABLED: "true", GOTRUE_MAILER_AUTOCONFIRM: "true", GOTRUE_MAILER_OTP_LENGTH: "10", GOTRUE_EXTERNAL_PHONE_ENABLED: "false",
    GOTRUE_PASSWORD_MIN_LENGTH: "8", GOTRUE_JWT_SECRET: secrets.jwt, GOTRUE_JWT_EXP: "3600", GOTRUE_JWT_AUD: "authenticated", GOTRUE_JWT_ADMIN_ROLES: "service_role", GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated", GOTRUE_LOG_LEVEL: "warn",
  });
  run("rest", "postgrest", [], {
    ...base, PGRST_DB_URI: db("authenticator"), PGRST_DB_SCHEMAS: "public,graphql_public", PGRST_DB_EXTRA_SEARCH_PATH: "public,extensions", PGRST_DB_MAX_ROWS: "1000", PGRST_DB_ANON_ROLE: "anon",
    PGRST_DB_USE_LEGACY_GUCS: "false", PGRST_JWT_SECRET: secrets.jwt, PGRST_APP_SETTINGS_JWT_EXP: "3600", PGRST_SERVER_HOST: "127.0.0.1", PGRST_SERVER_PORT: "3001", PGRST_ADMIN_SERVER_PORT: "3002", PGRST_LOG_LEVEL: "error", GHCRTS: "-N2",
  });
  run("storage", "node", ["dist/start/server.js"], {
    ...base, NODE_ENV: "production", PORT: "5000", SERVER_HOST: "127.0.0.1", AUTH_JWT_SECRET: secrets.jwt, DATABASE_URL: db("supabase_storage_admin"), POSTGREST_URL: "http://127.0.0.1:3001", STORAGE_BACKEND: "file", FILE_STORAGE_BACKEND_PATH: "/demo/data/files",
    FILE_SIZE_LIMIT: "10485760", TENANT_ID: "crewtavo", REGION: "local", GLOBAL_S3_BUCKET: "crewtavo", REQUEST_ALLOW_X_FORWARDED_PATH: "true", ENABLE_IMAGE_TRANSFORMATION: "false", S3_PROTOCOL_ENABLED: "false", LOG_LEVEL: "error",
  }, "/storage");
  run("door", "node", ["door.mjs"], { ...base, DEMO_URL: url, SERVICE_KEY: key("service_role") });
  run("app", "node", ["server.mjs"], {
    ...base, NODE_ENV: "demo", PORT: "3000", APP_URL: url, CREWTAVO_PLATFORM: "compose", JWT_SECRET: secrets.jwt, ENCRYPTION_KEY: secrets.encryption, CREWTAVO_VERSION: "demo",
    SUPABASE_AUTH_URL: "http://127.0.0.1:9999", SUPABASE_REST_URL: "http://127.0.0.1:3001", SUPABASE_STORAGE_URL: "http://127.0.0.1:5000",
    MAILPIT_URL: "http://127.0.0.1:8025", LOOKALYKE_URL: "http://127.0.0.1:8025/outside", CREWTAVO_USAGE_REPORTS: "off",
    // The app applies the migrations itself when it has this; the image is already migrated.
    ...(building ? { SUPABASE_DB_URL: db("postgres"), CREWTAVO_SCHEDULER: "off" } : {}),
  }, "/app");
  await Promise.all([
    until("Auth", answers("http://127.0.0.1:9999/health")),
    until("Data API", answers("http://127.0.0.1:3002/ready")),
    until("Storage", answers("http://127.0.0.1:5000/status")),
    until("App", answers("http://127.0.0.1:3000/api/health"), 300),
  ]);
  if (!building) return console.log(`Demo ready at ${process.uptime().toFixed(1)}s`);

  writeFileSync("/demo/seed/.dev.vars", [`SUPABASE_URL=http://127.0.0.1:3000`, `SUPABASE_PUBLISHABLE_KEY=${key("anon")}`, `SUPABASE_SECRET_KEY=${key("service_role")}`].join("\n"), { mode: 0o600 });
  const seeded = await finished("node", ["/demo/seed/scripts/seed-demo.mjs"], { ...base, CREWTAVO_API_URL: "http://127.0.0.1:3000" });
  rmSync("/demo/seed", { recursive: true, force: true });
  if (seeded !== 0) throw new Error("The sample company didn't load");
  await stop(0);
}
main().catch((error) => {
  console.error(error);
  void stop(1);
});

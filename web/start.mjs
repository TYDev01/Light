// Starts the built dashboard using HOST and PORT from the .env shared with the tracker.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

process.chdir(import.meta.dirname);
const envFile = join("..", ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile); // real environment variables win

const { HOST = "127.0.0.1", PORT = "3000" } = process.env;
process.env.NODE_ENV = "production";
// Read once, so it stays the version that is running even if a new one is built meanwhile.
process.env.APP_VERSION = readFileSync(join(".next", "BUILD_ID"), "utf8").trim();
process.argv.push("start", "-H", HOST || "127.0.0.1", "-p", PORT || "3000");
createRequire(import.meta.url)("next/dist/bin/next");

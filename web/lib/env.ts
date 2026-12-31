import "server-only";
import { existsSync } from "node:fs";
import { join } from "node:path";

// The tracker and this app share the .env in the folder above. Real environment
// variables win over the file, so a host can set them its own way.
const file = join(/* turbopackIgnore: true */ process.cwd(), "..", ".env");
if (existsSync(file)) process.loadEnvFile(file);

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

function number(key: string, fallback: number): number {
  const value = Number(process.env[key] || fallback);
  if (!Number.isFinite(value)) throw new Error(`${key} must be a number`);
  return value;
}

export const env = {
  // Read when used, so the app can be built without secrets.
  get databaseUrl() { return required("DATABASE_URL"); },
  /** Running on Railway rather than at home. */
  get hosted() { return !!process.env.RAILWAY_ENVIRONMENT_NAME; },
  /** Empty means no sign-in, which is only allowed at home. */
  get password() { return this.hosted ? required("DASHBOARD_PASSWORD") : process.env.DASHBOARD_PASSWORD ?? ""; },
  get sessionSecret() { return required("SESSION_SECRET"); },
  get widgetToken() { return process.env.WIDGET_TOKEN ?? ""; },
  get spendPin() { return required("SPEND_PIN"); },
  get tariff() { return number("TARIFF", 67.5); },
  get voltLow() { return number("VOLT_LOW", 198); },
  get voltHigh() { return number("VOLT_HIGH", 253); },
  /** The build that is running, set by start.mjs. Empty in development, where Next.js reloads by itself. */
  get version() { return process.env.APP_VERSION ?? ""; },
  /** With no check of the plug for this long, the tracker counts as stopped. */
  get staleSecs() { return Math.max(300, 3 * number("POLL_INTERVAL", 60)); },
};

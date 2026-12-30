import "server-only";
import { Pool, type QueryResultRow } from "pg";
import { env } from "./env";

// Kept on globalThis so hot reloads in development don't pile up connections.
const store = globalThis as typeof globalThis & { nepaPool?: Pool };

/** Makes "sslmode=require" mean what it means to Postgres and the tracker: encrypted, any certificate. */
function connectionString(): string {
  const url = new URL(env.databaseUrl);
  if (url.searchParams.get("sslmode") === "require") url.searchParams.set("uselibpqcompat", "true");
  return url.toString();
}

function pool(): Pool {
  if (!store.nepaPool) {
    store.nepaPool = new Pool({ connectionString: connectionString(), max: 5, connectionTimeoutMillis: 10_000, keepAlive: true });
    // Without a listener, a dropped idle connection would crash the server.
    store.nepaPool.on("error", (error) => console.error("Idle database connection dropped:", error.message));
  }
  return store.nepaPool;
}

export async function query<Row extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await pool().query<Row>(sql, params)).rows;
}

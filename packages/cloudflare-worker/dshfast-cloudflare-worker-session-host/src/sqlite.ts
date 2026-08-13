/**
 * Durable Object SQLite boundary for Cloudflare Workers (`workerd`).
 *
 * Maps Cloudflare Durable Object `storage.sql` and `storage.transactionSync`
 * onto the synchronous statement interface consumed by the forked
 * `session-persistence-sqlite` and `storage-sqlite` backends.
 */
export type SqlValue = string | number | bigint | null | Uint8Array;

export interface SqliteStatement {
  get(...params: SqlValue[]): unknown;
  all(...params: SqlValue[]): unknown[];
  run(...params: SqlValue[]): void;
}

export interface SqliteLike {
  prepare(sql: string): SqliteStatement;
  exec(sql: string): void;
  transaction<T>(body: () => T): T;
  close(): void;
}

export interface DoSqlStorage {
  readonly sql: {
    exec(query: string, ...bindings: SqlValue[]): { toArray(): unknown[] };
  };
  transactionSync?<T>(body: () => T): T;
}

export function doSqlite(storage: DoSqlStorage): SqliteLike {
  return {
    prepare(sql) {
      return {
        get: (...params) => storage.sql.exec(sql, ...params).toArray()[0],
        all: (...params) => storage.sql.exec(sql, ...params).toArray(),
        run: (...params) => {
          storage.sql.exec(sql, ...params);
        },
      };
    },
    exec(sql) {
      for (const raw of sql.split(";")) {
        const stmt = raw.trim();
        if (stmt.length === 0) continue;
        if (/^(?:BEGIN|COMMIT|ROLLBACK|PRAGMA)\b/iu.test(stmt)) continue;
        storage.sql.exec(stmt);
      }
    },
    transaction<T>(body: () => T): T {
      if (typeof storage.transactionSync === "function") {
        return storage.transactionSync(() => body());
      }
      return body();
    },
    close() {
      // Durable Object storage lifecycle is owned by the Cloudflare Workers runtime.
    },
  };
}

/**
 * Fork of `@deepseek-ai/dsh-session-persistence-sqlite` for Cloudflare Workers.
 *
 * Delegates all write-behind batching, crash-tail repair, and prepared-session
 * caching to official `@deepseek-ai/dsh-session-persistence` (`PersistenceCoordinator`),
 * replacing only the `node:sqlite` `DatabaseSync` handle with Durable Object SQL.
 */
import type { Context } from "@deepseek-ai/cordis";
import {
  DEFAULT_PREPARED_SESSION_CACHE_SIZE,
  DEFAULT_WRITE_BATCH_MAX_DELAY_MS,
  PersistenceCoordinator,
  SessionPersistence,
  SessionPersistenceRevision,
  type PersistenceBackend,
  type SessionInspection,
  type SessionLocation,
  type SessionPersistenceRevision as PersistenceRevision,
  type SessionPersistenceSnapshot,
  type SessionRawArtifact,
  type StoredPrefix,
  type StoredSuffix,
} from "@deepseek-ai/dsh-session-persistence";
import {
  packChunkRuns,
  type SessionEvent,
  type SessionHeader,
  type SessionId,
  type SessionPreparation,
  type SurfaceEventType,
} from "@deepseek-ai/dsh-session";
import type { SqliteLike } from "../sqlite.ts";
import { openDatabase, rowToMeta, scanRows, type EventRow, type SessionRow } from "./schema.ts";

export { SCHEMA_VERSION } from "./schema.ts";

function envelopeBindings(event: SessionEvent): [string | null, string | null, number | null] {
  const se = event as SessionEvent<SurfaceEventType>;
  return [
    se.sourceEventSeqs ? JSON.stringify(se.sourceEventSeqs) : null,
    se.surfaceOp !== undefined ? JSON.stringify(se.surfaceOp) : null,
    event.ignorable === true ? 1 : null,
  ];
}

function sqliteRevision(storeIdentity: string, row: SessionRow): PersistenceRevision {
  return SessionPersistenceRevision(`${storeIdentity}:incarnation:${row.incarnation}:revision:${row.revision}`);
}

export interface Config {
  preparedSessionCacheSize?: number;
  writeBatchMaxDelayMs?: number;
}

export class SqliteSessionPersistence extends SessionPersistence implements PersistenceBackend<number> {
  override readonly supportsRawArtifacts = true;
  static inject = ["sessions"];
  override readonly name = "session-persistence-sqlite";

  private readonly db: SqliteLike;
  private storeIdentity = "";
  readonly ready: Promise<void>;
  private readonly coordinator: PersistenceCoordinator<number>;

  constructor(ctx: Context, config: Config, db: SqliteLike) {
    super(ctx);
    this.db = db;
    this.ready = this.openDb();
    this.coordinator = new PersistenceCoordinator<number>(this.ctx, this, {
      preparedSessionCacheSize: config.preparedSessionCacheSize ?? DEFAULT_PREPARED_SESSION_CACHE_SIZE,
      writeBatchMaxDelayMs: config.writeBatchMaxDelayMs ?? DEFAULT_WRITE_BATCH_MAX_DELAY_MS,
    });
  }

  private async openDb(): Promise<void> {
    openDatabase(this.db);
    const row = this.db
      .prepare("SELECT store_id FROM persistence_state WHERE singleton = 1")
      .get() as { store_id: string } | undefined;
    if (row === undefined || row.store_id.length === 0) {
      throw new Error("session database has no store identity");
    }
    this.storeIdentity = `do:store:${row.store_id}`;
  }

  locate(_meta: SessionHeader): SessionLocation | undefined {
    return undefined;
  }

  override async readRaw(id: SessionId, signal?: AbortSignal): Promise<SessionRawArtifact | undefined> {
    const prefix = await this.readPrefix(id, signal);
    signal?.throwIfAborted();
    if (prefix === undefined) return undefined;
    const headerLine = JSON.stringify({
      type: "session",
      version: prefix.meta.version,
      id: prefix.meta.id,
      createdAt: prefix.meta.createdAt,
      ...(prefix.meta.cwd !== undefined ? { cwd: prefix.meta.cwd } : {}),
      ...(prefix.meta.parentSession !== undefined ? { parentSession: prefix.meta.parentSession } : {}),
      ...(prefix.meta.seedLength !== undefined ? { seedLength: prefix.meta.seedLength } : {}),
      ...(prefix.meta.origin !== undefined ? { origin: prefix.meta.origin } : {}),
      delegationDepth: prefix.meta.delegationDepth ?? 0,
      ...(prefix.meta.agentPreset !== undefined ? { agentPreset: prefix.meta.agentPreset } : {}),
    });
    const records = packChunkRuns(prefix.events);
    const body = records.map((record) => JSON.stringify(record)).join("\n");
    const content = body.length > 0 ? `${headerLine}\n${body}\n` : `${headerLine}\n`;
    return {
      meta: prefix.meta,
      filename: "session.jsonl",
      content,
    };
  }

  create(meta: SessionHeader): Promise<void> {
    return this.coordinator.create(meta);
  }

  append(id: SessionId, events: readonly SessionEvent[]): Promise<void> {
    return this.coordinator.append(id, events);
  }

  override prepare(id: SessionId, signal?: AbortSignal): Promise<SessionPreparation> {
    return this.coordinator.prepare(id, signal);
  }

  load(id: SessionId): Promise<SessionInspection> {
    return this.coordinator.load(id);
  }

  inspect(id: SessionId, signal?: AbortSignal): Promise<SessionInspection> {
    return this.coordinator.inspect(id, signal);
  }

  readFrom(id: SessionId, fromSeq: number, signal?: AbortSignal): Promise<{ meta: SessionHeader; events: SessionEvent[] }> {
    return this.coordinator.readFrom(id, fromSeq, signal);
  }

  loadStored(id: SessionId, signal?: AbortSignal): Promise<StoredPrefix<number> | undefined> {
    return this.readPrefix(id, signal);
  }

  async readStoredRevision(id: SessionId, signal?: AbortSignal): Promise<PersistenceRevision | undefined> {
    signal?.throwIfAborted();
    await this.ready;
    signal?.throwIfAborted();
    const row = this.rowFor(id);
    return row === undefined ? undefined : sqliteRevision(this.storeIdentity, row);
  }

  async loadStoredFrom(id: SessionId, fromSeq: number, signal?: AbortSignal): Promise<StoredSuffix | undefined> {
    signal?.throwIfAborted();
    await this.ready;
    signal?.throwIfAborted();
    const row = this.rowFor(id);
    if (row === undefined) return undefined;
    const meta = rowToMeta(row);
    const eventRows = this.db
      .prepare(
        "SELECT seq, type, time, data, source_event_seqs, surface_op, ignorable FROM events WHERE session_id = ? AND seq >= ? ORDER BY seq",
      )
      .all(id, fromSeq) as unknown as EventRow[];
    signal?.throwIfAborted();
    const { preserved } = scanRows(eventRows, fromSeq);
    return { meta, events: preserved };
  }

  private async readPrefix(id: SessionId, signal?: AbortSignal): Promise<StoredPrefix<number> | undefined> {
    signal?.throwIfAborted();
    await this.ready;
    signal?.throwIfAborted();
    const snapshot = this.db.transaction<{ row: SessionRow; eventRows: EventRow[] } | undefined>(() => {
      const row = this.rowFor(id);
      if (row === undefined) return undefined;
      const eventRows = this.db
        .prepare("SELECT seq, type, time, data, source_event_seqs, surface_op, ignorable FROM events WHERE session_id = ? ORDER BY seq")
        .all(id) as unknown as EventRow[];
      return { row, eventRows };
    });
    signal?.throwIfAborted();
    if (snapshot === undefined) return undefined;
    const { row, eventRows } = snapshot;
    const { preserved, tornFrom } = scanRows(eventRows);
    return {
      meta: rowToMeta(row),
      events: preserved,
      revision: sqliteRevision(this.storeIdentity, row),
      ...(tornFrom !== undefined ? { tornMarker: tornFrom } : {}),
    };
  }

  async appendBatch(meta: SessionHeader, events: readonly SessionEvent[], isMaterialized: boolean): Promise<void> {
    await this.ready;
    this.db.transaction(() => {
      if (!isMaterialized) this.writeRow(meta);
      const insertEvent = this.db.prepare(
        "INSERT INTO events (session_id, seq, type, time, data, source_event_seqs, surface_op, ignorable) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      );
      for (const event of events) {
        const [surfaceSeqs, surfaceOp, ignorable] = envelopeBindings(event);
        insertEvent.run(meta.id, event.seq, event.type, event.time, JSON.stringify(event.data), surfaceSeqs, surfaceOp, ignorable);
      }
      this.db.prepare("UPDATE sessions SET revision = revision + 1 WHERE id = ?").run(meta.id);
    });
  }

  async commitRepair(meta: SessionHeader, tornMarker: number | undefined, closers: readonly SessionEvent[]): Promise<void> {
    await this.ready;
    this.db.transaction(() => {
      if (tornMarker !== undefined) {
        this.db.prepare("DELETE FROM events WHERE session_id = ? AND seq >= ?").run(meta.id, tornMarker);
      }
      if (closers.length > 0) {
        const insertEvent = this.db.prepare(
          "INSERT INTO events (session_id, seq, type, time, data, source_event_seqs, surface_op, ignorable) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        );
        for (const event of closers) {
          const [surfaceSeqs, surfaceOp, ignorable] = envelopeBindings(event);
          insertEvent.run(meta.id, event.seq, event.type, event.time, JSON.stringify(event.data), surfaceSeqs, surfaceOp, ignorable);
        }
      }
      if (tornMarker !== undefined || closers.length > 0) {
        this.db.prepare("UPDATE sessions SET revision = revision + 1 WHERE id = ?").run(meta.id);
      }
    });
  }

  async list(signal?: AbortSignal): Promise<SessionHeader[]> {
    signal?.throwIfAborted();
    await this.ready;
    signal?.throwIfAborted();
    const rows = this.db.prepare("SELECT * FROM sessions").all() as unknown as SessionRow[];
    signal?.throwIfAborted();
    return rows.map(rowToMeta);
  }

  async listSnapshots(signal?: AbortSignal): Promise<SessionPersistenceSnapshot[]> {
    signal?.throwIfAborted();
    await this.ready;
    signal?.throwIfAborted();
    const rows = this.db.prepare("SELECT * FROM sessions").all() as unknown as SessionRow[];
    signal?.throwIfAborted();
    return rows.map((row) => ({
      header: rowToMeta(row),
      revision: SessionPersistenceRevision(`${this.storeIdentity}:incarnation:${row.incarnation}:revision:${row.revision}`),
    }));
  }

  async close(): Promise<void> {
    await this.ready;
  }

  private rowFor(id: SessionId): SessionRow | undefined {
    return this.db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as unknown as SessionRow | undefined;
  }

  private writeRow(meta: SessionHeader): void {
    this.db
      .prepare(`
        INSERT INTO sessions
          (id, version, created_at, cwd, parent_session, seed_length, origin, delegation_depth, agent_preset, incarnation, revision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          version = excluded.version,
          created_at = excluded.created_at,
          cwd = excluded.cwd,
          parent_session = excluded.parent_session,
          seed_length = excluded.seed_length,
          origin = excluded.origin,
          delegation_depth = excluded.delegation_depth,
          agent_preset = excluded.agent_preset
      `)
      .run(
        meta.id,
        meta.version,
        meta.createdAt,
        meta.cwd ?? null,
        meta.parentSession ?? null,
        meta.seedLength ?? null,
        meta.origin ?? null,
        meta.delegationDepth ?? null,
        meta.agentPreset ?? null,
        crypto.randomUUID(),
      );
  }
}

export default SqliteSessionPersistence;

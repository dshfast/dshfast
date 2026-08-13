/**
 * Schema + load-time helpers for the Durable Object SQLite session-persistence
 * backend. Preserves upstream `@deepseek-ai/dsh-session-persistence-sqlite`
 * SCHEMA_VERSION 15, APPLICATION_ID 0x44534850, lazy `sessions` row
 * materialization, 1:1 `events` rows, and last-`turn/end` crash-tail cut,
 * storing schema metadata in `persistence_state` rather than `PRAGMA` statements
 * restricted by the Cloudflare Durable Object SQLite authorizer.
 */
import type { SessionEvent, SessionHeader, SessionId, SurfaceOp } from "@deepseek-ai/dsh-session";
import type { SqliteLike } from "../sqlite.ts";

export const SCHEMA_VERSION = 15;
export const SESSION_PERSISTENCE_SQLITE_APPLICATION_ID = 0x44534850;

export interface SessionRow {
  id: string;
  version: number;
  created_at: number;
  cwd: string | null;
  parent_session: string | null;
  seed_length: number | null;
  origin: "subagent" | null;
  incarnation: string;
  revision: number;
  delegation_depth: number | null;
  agent_preset: string | null;
}

export interface EventRow {
  seq: number;
  type: string;
  time: number;
  data: string;
  source_event_seqs: string | null;
  surface_op: string | null;
  ignorable: number | null;
}

export function openDatabase(db: SqliteLike): SqliteLike {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS persistence_state (
        singleton      INTEGER PRIMARY KEY CHECK (singleton = 1),
        store_id       TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        application_id INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS sessions (
        id               TEXT PRIMARY KEY,
        version          INTEGER NOT NULL,
        created_at       INTEGER NOT NULL,
        cwd              TEXT,
        parent_session   TEXT,
        seed_length      INTEGER,
        origin           TEXT,
        delegation_depth INTEGER,
        agent_preset     TEXT,
        incarnation      TEXT NOT NULL,
        revision         INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS events (
        session_id        TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        seq               INTEGER NOT NULL,
        type              TEXT NOT NULL,
        time              INTEGER NOT NULL,
        data              TEXT NOT NULL,
        source_event_seqs TEXT,
        surface_op        TEXT,
        ignorable         INTEGER,
        PRIMARY KEY (session_id, seq)
      ) STRICT
    `);

    db.prepare(
      "INSERT OR IGNORE INTO persistence_state (singleton, store_id, schema_version, application_id) VALUES (1, ?, ?, ?)",
    ).run(crypto.randomUUID(), SCHEMA_VERSION, SESSION_PERSISTENCE_SQLITE_APPLICATION_ID);

    const state = db
      .prepare("SELECT schema_version, application_id FROM persistence_state WHERE singleton = 1")
      .get() as { schema_version: number; application_id: number } | undefined;

    if (!state || state.schema_version !== SCHEMA_VERSION) {
      throw new Error(`session database schema version mismatch (expected ${SCHEMA_VERSION})`);
    }
    if (state.application_id !== SESSION_PERSISTENCE_SQLITE_APPLICATION_ID) {
      throw new Error(`session database application id mismatch (expected ${SESSION_PERSISTENCE_SQLITE_APPLICATION_ID})`);
    }
  });
  return db;
}

export function rowToMeta(row: SessionRow): SessionHeader {
  if (!Number.isSafeInteger(row.created_at) || row.created_at < 0) {
    throw new Error("stored session createdAt must be a non-negative safe integer");
  }
  return {
    version: row.version,
    id: row.id as SessionId,
    createdAt: row.created_at,
    ...(row.cwd !== null ? { cwd: row.cwd } : {}),
    ...(row.parent_session !== null ? { parentSession: row.parent_session as SessionId } : {}),
    ...(row.seed_length !== null ? { seedLength: row.seed_length } : {}),
    ...(row.origin !== null ? { origin: row.origin } : {}),
    ...(row.delegation_depth !== null ? { delegationDepth: row.delegation_depth } : {}),
    ...(row.agent_preset !== null ? { agentPreset: row.agent_preset } : {}),
  };
}

export function rowToEvent(row: EventRow): SessionEvent {
  const surfaceFields = {
    ...(row.source_event_seqs !== null ? { sourceEventSeqs: JSON.parse(row.source_event_seqs) as number[] } : {}),
    ...(row.surface_op !== null ? { surfaceOp: JSON.parse(row.surface_op) as SurfaceOp } : {}),
  };
  const ignorableField = row.ignorable === 1 ? { ignorable: true as const } : {};
  return {
    type: row.type as SessionEvent["type"],
    seq: row.seq,
    time: row.time,
    data: JSON.parse(row.data) as SessionEvent["data"],
    ...surfaceFields,
    ...ignorableField,
  } as SessionEvent;
}

export function scanRows(rows: readonly EventRow[], base = 0): { preserved: SessionEvent[]; tornFrom?: number } {
  interface Parsed {
    ok: boolean;
    event?: SessionEvent;
  }
  const parsed: Parsed[] = rows.map((row) => {
    try {
      return { ok: true, event: rowToEvent(row) };
    } catch {
      return { ok: false };
    }
  });

  let lastTurnEnd = -1;
  for (let i = parsed.length - 1; i >= 0; i--) {
    if (parsed[i]?.ok && rows[i]?.type === "turn/end") {
      lastTurnEnd = i;
      break;
    }
  }

  const preserved: SessionEvent[] = [];
  for (let i = 0; i < rows.length; i++) {
    const p = parsed[i];
    if (!p?.ok || p.event === undefined) {
      if (i <= lastTurnEnd) throw new Error(`corrupt session log: unparsable committed event at seq ${rows[i]?.seq}`);
      break;
    }
    if (p.event.seq !== base + i) {
      if (i <= lastTurnEnd) {
        throw new Error(`corrupt session log: seq gap in committed region (expected ${base + i}, got ${p.event.seq})`);
      }
      break;
    }
    preserved.push(p.event);
  }

  return preserved.length < rows.length ? { preserved, tornFrom: base + preserved.length } : { preserved };
}

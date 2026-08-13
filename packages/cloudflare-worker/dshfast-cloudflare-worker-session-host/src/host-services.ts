/**
 * Cloudflare Durable Object SQLite implementations of the upstream Host seams:
 * - `StorageBackend` (`sqlite` backend for `@deepseek-ai/dsh-storage-domain` & `@deepseek-ai/dsh-workspace`)
 * - `SettingsProvider` (`@deepseek-ai/dsh-settings`)
 * - `CredentialProvider` (`@deepseek-ai/dsh-credentials`)
 * - `AttachmentStore` (`@deepseek-ai/dsh-attachment`)
 * - `DirectoryPicker` (`@deepseek-ai/dsh-host-directory-picker`, `kind: 'browse'` over virtual `/workspace`)
 * - `SessionQueryEngine` (`@deepseek-ai/dsh-session-query`, `openAt: 'never'` parity)
 */
import type { Context } from "@deepseek-ai/cordis";
import {
  AttachmentError,
  AttachmentId,
  AttachmentStore,
  type ImageAttachmentLimits,
  type ImageAttachmentRef,
  type SaveImageAttachment,
  type StoredImageAttachment,
} from "@deepseek-ai/dsh-attachment";
import {
  CredentialProvider,
  type CredentialInfo,
  type CredentialRef,
  type ResolvedCredential,
} from "@deepseek-ai/dsh-credentials";
import {
  DirectoryPicker,
  DirectoryPickerError,
  type DirectoryEntry,
  type DirectoryListing,
  type DirectoryPickerCapability,
} from "@deepseek-ai/dsh-host-directory-picker";
import {
  SessionQueryEngine,
  SessionQueryError,
  type SessionEventSearchPage,
  type SessionEventSearchRequest,
  type SessionSearchHit,
  type SessionSearchPage,
  type SessionSearchRequest,
} from "@deepseek-ai/dsh-session-query";
import { SettingsProvider, type SettingsNamespace } from "@deepseek-ai/dsh-settings";
import {
  StorageError,
  storageBackendServiceKey,
  type KvFacet,
  type KvUnit,
  type KvUnitDescriptor,
  type StorageBackend,
} from "@deepseek-ai/dsh-storage";
import type { SqliteLike, SqliteStatement } from "./sqlite.ts";
import { normalizePosixPath, workerVfs } from "./vfs.ts";

const UNIT_NAME_RE = /^[a-z][a-z0-9_]{0,30}$/u;

function recordTableName(unit: string, table: string): string {
  return `u_${unit}_${table}`;
}

class DoKvUnit implements KvUnit {
  private readonly tables = new Map<string, { upsert: SqliteStatement; remove: SqliteStatement; selectAll: SqliteStatement }>();
  private readonly globalUpsert: SqliteStatement | undefined;
  private readonly globalSelect: SqliteStatement | undefined;
  private closed = false;

  constructor(
    db: SqliteLike,
    private readonly descriptor: KvUnitDescriptor,
    private readonly onClose: () => void,
  ) {
    for (const table of descriptor.tables) {
      const physical = recordTableName(descriptor.name, table);
      this.tables.set(table, {
        upsert: db.prepare(
          `INSERT INTO "${physical}" (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        ),
        remove: db.prepare(`DELETE FROM "${physical}" WHERE key = ?`),
        selectAll: db.prepare(`SELECT key, value FROM "${physical}"`),
      });
    }
    this.globalUpsert = descriptor.hasGlobal
      ? db.prepare("INSERT INTO unit_globals (unit, value) VALUES (?, ?) ON CONFLICT(unit) DO UPDATE SET value = excluded.value")
      : undefined;
    this.globalSelect = descriptor.hasGlobal
      ? db.prepare("SELECT value FROM unit_globals WHERE unit = ?")
      : undefined;
  }

  async loadAll(): Promise<{ tables: Record<string, Record<string, unknown>>; global: unknown }> {
    this.ensureOpen();
    const tables: Record<string, Record<string, unknown>> = {};
    for (const [name, stmts] of this.tables) {
      const records: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      for (const row of stmts.selectAll.all() as Array<{ key: string; value: string }>) {
        records[row.key] = JSON.parse(row.value);
      }
      tables[name] = records;
    }
    let global: unknown = null;
    if (this.globalSelect !== undefined) {
      const row = this.globalSelect.get(this.descriptor.name) as { value: string } | undefined;
      if (row !== undefined) global = JSON.parse(row.value);
    }
    return { tables, global };
  }

  async putRecord(table: string, key: string, value: unknown): Promise<void> {
    this.ensureOpen();
    const stmts = this.tables.get(table);
    if (!stmts) throw new Error(`kv unit '${this.descriptor.name}' declared no table '${table}'`);
    stmts.upsert.run(key, JSON.stringify(value));
  }

  async deleteRecord(table: string, key: string): Promise<void> {
    this.ensureOpen();
    const stmts = this.tables.get(table);
    if (!stmts) throw new Error(`kv unit '${this.descriptor.name}' declared no table '${table}'`);
    stmts.remove.run(key);
  }

  async setGlobal(value: unknown): Promise<void> {
    this.ensureOpen();
    if (!this.globalUpsert) throw new Error(`kv unit '${this.descriptor.name}' declared no global slot`);
    this.globalUpsert.run(this.descriptor.name, JSON.stringify(value));
  }

  async close(): Promise<void> {
    if (!this.closed) {
      this.closed = true;
      this.onClose();
    }
  }

  private ensureOpen(): void {
    if (this.closed) throw new StorageError("closed", `kv unit '${this.descriptor.name}' is closed`);
  }
}

export class DoSqliteStorageBackend implements StorageBackend {
  readonly kv: KvFacet = { open: (descriptor) => this.openUnit(descriptor) };
  private readonly units = new Map<string, Promise<DoKvUnit>>();

  async close(): Promise<void> {
    const active = [...this.units.values()];
    this.units.clear();
    await Promise.allSettled(active.map(async (u) => (await u).close()));
  }

  constructor(private readonly db: SqliteLike) {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS units (
        name    TEXT PRIMARY KEY,
        version INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS unit_globals (
        unit  TEXT PRIMARY KEY REFERENCES units(name) ON DELETE CASCADE,
        value TEXT NOT NULL
      ) STRICT
    `);
  }

  private async openUnit(descriptor: KvUnitDescriptor): Promise<KvUnit> {
    if (!UNIT_NAME_RE.test(descriptor.name)) {
      throw new Error(`kv unit name '${descriptor.name}' violates ${String(UNIT_NAME_RE)}`);
    }
    for (const table of descriptor.tables) {
      if (!UNIT_NAME_RE.test(table)) {
        throw new Error(`kv table name '${table}' violates ${String(UNIT_NAME_RE)}`);
      }
    }
    if (this.units.has(descriptor.name)) {
      throw new Error(`kv unit '${descriptor.name}' is already open`);
    }
    const pending = Promise.resolve().then(() => {
      const row = this.db.prepare("SELECT version FROM units WHERE name = ?").get(descriptor.name) as { version: number } | undefined;
      if (row === undefined) {
        this.db.prepare("INSERT INTO units (name, version) VALUES (?, ?)").run(descriptor.name, descriptor.version);
      } else if (row.version !== descriptor.version) {
        throw new StorageError("version-mismatch", `kv unit '${descriptor.name}' version mismatch`);
      }
      for (const table of descriptor.tables) {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS "${recordTableName(descriptor.name, table)}" (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
          ) STRICT
        `);
      }
      return new DoKvUnit(this.db, descriptor, () => {
        this.units.delete(descriptor.name);
      });
    });
    this.units.set(descriptor.name, pending);
    pending.catch(() => this.units.delete(descriptor.name));
    return pending;
  }
}

export function registerDoSqliteStorage(ctx: Context, db: SqliteLike): void {
  const backend = new DoSqliteStorageBackend(db);
  ctx.effect(() => ctx.storage.backend.register("sqlite", backend), "do-storage-sqlite.registerBackend");
  ctx.provide(storageBackendServiceKey("sqlite"), backend);
}

export class DoSettingsProvider extends SettingsProvider {
  override readonly writable = true;

  constructor(ctx: Context, private readonly db: SqliteLike) {
    super(ctx);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS dsh_worker_settings (
        ns      TEXT PRIMARY KEY,
        section TEXT NOT NULL
      ) STRICT
    `);
  }

  protected override async load(): Promise<Record<string, unknown>> {
    const rows = this.db.prepare("SELECT ns, section FROM dsh_worker_settings").all() as Array<{ ns: string; section: string }>;
    const doc: Record<string, unknown> = {};
    for (const row of rows) {
      try {
        doc[row.ns] = JSON.parse(row.section);
      } catch {}
    }
    return doc;
  }

  protected override async persist(ns: SettingsNamespace, section: Record<string, unknown>): Promise<void> {
    this.db
      .prepare("INSERT INTO dsh_worker_settings (ns, section) VALUES (?, ?) ON CONFLICT(ns) DO UPDATE SET section = excluded.section")
      .run(ns, JSON.stringify(section));
  }
}

export class DoCredentialProvider extends CredentialProvider {
  private envSource: Record<string, unknown>;

  constructor(ctx: Context, private readonly db: SqliteLike, initialEnv: Record<string, unknown>) {
    super(ctx);
    this.envSource = initialEnv;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS dsh_worker_credentials (
        ref   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      ) STRICT
    `);
  }

  updateEnv(nextEnv: Record<string, unknown>): void {
    this.envSource = nextEnv;
  }

  private envValue(ref: CredentialRef): string | undefined {
    const raw = this.envSource[ref];
    return typeof raw === "string" && raw.length > 0 ? raw : undefined;
  }

  override async resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined> {
    const fromEnv = this.envValue(ref);
    if (fromEnv !== undefined) return { value: fromEnv, source: "env" };
    const row = this.db.prepare("SELECT value FROM dsh_worker_credentials WHERE ref = ?").get(ref) as { value: string } | undefined;
    if (row !== undefined && row.value.length > 0) {
      return { value: row.value, source: "storage" };
    }
    return undefined;
  }

  override async describe(ref: CredentialRef): Promise<CredentialInfo> {
    const fromEnv = this.envValue(ref);
    if (fromEnv !== undefined) return { configured: true, source: "env", writable: false };
    const row = this.db.prepare("SELECT value FROM dsh_worker_credentials WHERE ref = ?").get(ref) as { value: string } | undefined;
    if (row !== undefined && row.value.length > 0) {
      return { configured: true, source: "storage", writable: true };
    }
    return { configured: false, writable: true };
  }

  override async set(ref: CredentialRef, value: string): Promise<void> {
    if (this.envValue(ref) !== undefined) {
      throw new Error(`credential "${ref}" is shadowed by Worker environment bindings`);
    }
    if (value.length === 0) {
      throw new Error(`credential "${ref}" value must be non-empty`);
    }
    this.db
      .prepare("INSERT INTO dsh_worker_credentials (ref, value) VALUES (?, ?) ON CONFLICT(ref) DO UPDATE SET value = excluded.value")
      .run(ref, value);
    this.notifyUpdated(ref);
  }

  override async unset(ref: CredentialRef): Promise<void> {
    if (this.envValue(ref) !== undefined) {
      throw new Error(`credential "${ref}" is shadowed by Worker environment bindings`);
    }
    this.db.prepare("DELETE FROM dsh_worker_credentials WHERE ref = ?").run(ref);
    this.notifyUpdated(ref);
  }
}

export class DoAttachmentStore extends AttachmentStore {
  override readonly imageLimits: ImageAttachmentLimits = {
    maxImageBytes: 10 * 1024 * 1024,
    maxImagesPerMessage: 8,
    maxMessageImageBytes: 20 * 1024 * 1024,
    maxImagePixels: 32_000_000,
    mediaTypes: ["image/png", "image/jpeg", "image/webp", "image/gif"],
  };

  constructor(ctx: Context, private readonly db: SqliteLike) {
    super(ctx);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS dsh_worker_attachments (
        id         TEXT PRIMARY KEY,
        media_type TEXT NOT NULL,
        bytes      INTEGER NOT NULL,
        width      INTEGER NOT NULL,
        height     INTEGER NOT NULL,
        name       TEXT,
        data       BLOB NOT NULL
      ) STRICT
    `);
  }

  override async validateImage(input: SaveImageAttachment): Promise<void> {
    if (!this.imageLimits.mediaTypes.includes(input.mediaType)) {
      throw new AttachmentError("UNSUPPORTED_MEDIA_TYPE", `unsupported media type: ${input.mediaType}`);
    }
    if (input.data.byteLength === 0 || input.data.byteLength > this.imageLimits.maxImageBytes) {
      throw new AttachmentError("IMAGE_TOO_LARGE", "image attachment exceeds byte limit");
    }
  }

  override async saveImage(input: SaveImageAttachment): Promise<ImageAttachmentRef> {
    await this.validateImage(input);
    const copy = new Uint8Array(input.data.byteLength);
    copy.set(input.data);
    const digest = await crypto.subtle.digest("SHA-256", copy);
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const attachmentId = AttachmentId(`sha256-${hex}`);
    const ref: ImageAttachmentRef = {
      attachmentId,
      mediaType: input.mediaType,
      bytes: input.data.byteLength,
      width: 1,
      height: 1,
      ...(input.name ? { name: input.name } : {}),
    };
    this.db
      .prepare(
        "INSERT OR IGNORE INTO dsh_worker_attachments (id, media_type, bytes, width, height, name, data) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(attachmentId, ref.mediaType, ref.bytes, ref.width, ref.height, ref.name ?? null, input.data);
    return ref;
  }

  override async readImage(ref: ImageAttachmentRef, signal?: AbortSignal): Promise<StoredImageAttachment> {
    signal?.throwIfAborted();
    const row = this.db
      .prepare("SELECT media_type, bytes, width, height, name, data FROM dsh_worker_attachments WHERE id = ?")
      .get(ref.attachmentId) as
      | { media_type: ImageAttachmentRef["mediaType"]; bytes: number; width: number; height: number; name: string | null; data: Uint8Array }
      | undefined;
    if (!row) throw new AttachmentError("ATTACHMENT_NOT_FOUND", `attachment not found: ${ref.attachmentId}`);
    return {
      ref: {
        attachmentId: ref.attachmentId,
        mediaType: row.media_type,
        bytes: row.bytes,
        width: row.width,
        height: row.height,
        ...(row.name !== null ? { name: row.name } : {}),
      },
      data: new Uint8Array(row.data),
    };
  }
}

export class WorkersDirectoryPicker extends DirectoryPicker {
  private readonly cap: DirectoryPickerCapability = {
    kind: "browse",
    list: async (targetPath?: string, signal?: AbortSignal): Promise<DirectoryListing> => {
      signal?.throwIfAborted();
      const target = targetPath === undefined ? "/workspace" : targetPath;
      if (!target.startsWith("/")) {
        throw new DirectoryPickerError("directory-unreadable", target, "path must be absolute");
      }
      const norm = normalizePosixPath(target);
      if (!workerVfs.hasDir(norm)) {
        throw new DirectoryPickerError("directory-unreadable", norm, `directory does not exist: ${norm}`);
      }
      const crumbs: DirectoryEntry[] = [{ name: "/", path: "/", hidden: false }];
      const segments = norm.split("/").filter(Boolean);
      let acc = "";
      for (const seg of segments) {
        acc += `/${seg}`;
        crumbs.push({ name: seg, path: acc, hidden: false });
      }
      const entries: DirectoryEntry[] = workerVfs
        .listChildren(norm)
        .filter((item) => item.isDirectory)
        .map((item) => ({
          name: item.name,
          path: item.path,
          hidden: item.name.startsWith("."),
        }));
      return {
        path: norm,
        home: "/workspace",
        crumbs,
        entries,
        truncated: false,
      };
    },
    createDirectory: async (parentPath: string, childName: string): Promise<string> => {
      if (!parentPath.startsWith("/")) {
        throw new DirectoryPickerError("directory-create-failed", parentPath, "parent path must be absolute");
      }
      if (!childName || childName === "." || childName === ".." || childName.includes("/") || childName.includes("\\")) {
        throw new DirectoryPickerError("directory-create-failed", parentPath, "invalid directory name");
      }
      const parentNorm = normalizePosixPath(parentPath);
      if (!workerVfs.hasDir(parentNorm)) {
        throw new DirectoryPickerError("directory-create-failed", parentNorm, "parent directory does not exist");
      }
      const created = normalizePosixPath(`${parentNorm}/${childName}`);
      if (workerVfs.hasDir(created) || workerVfs.hasFile(created)) {
        throw new DirectoryPickerError("directory-exists", created, "directory already exists");
      }
      workerVfs.mkdir(created, false);
      return created;
    },
  };

  override capability(): DirectoryPickerCapability {
    return this.cap;
  }
}

export class DisabledSearchSessionQuery extends SessionQueryEngine {
  override async searchSessions(_request: SessionSearchRequest): Promise<SessionSearchPage<SessionSearchHit>> {
    throw new SessionQueryError("session content search is disabled in this Workers configuration", "SESSION_QUERY_SEARCH_DISABLED");
  }

  override async searchEvents(_request: SessionEventSearchRequest): Promise<SessionEventSearchPage> {
    throw new SessionQueryError("session event search is disabled in this Workers configuration", "SESSION_QUERY_SEARCH_DISABLED");
  }
}

/**
 * Logical virtual POSIX directory & file store for Cloudflare Workers (`workerd`).
 *
 * Official Host packages (`@deepseek-ai/dsh-workspace`, `@deepseek-ai/dsh-host-apiproxy`,
 * `@deepseek-ai/dsh-anonymous-user-id`) perform POSIX directory canonicalization
 * (`realpath`, `stat`, `mkdir`) and anonymous telemetry ID persistence over `node:fs`.
 * On Cloudflare Workers there is no host local disk; this module backs those
 * operations with a clean virtual POSIX tree synchronized to Durable Object SQLite.
 */
import type { SqliteLike } from "./sqlite.ts";

export function normalizePosixPath(input: string): string {
  const raw = String(input || "/").replace(/\\/gu, "/");
  const isAbs = raw.startsWith("/");
  const parts = raw.split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return (isAbs ? "/" : "") + stack.join("/") || "/";
}

class VirtualPosixStore {
  private readonly dirs = new Set<string>(["/", "/workspace", "/home", "/home/dsh", "/tmp", "/bundle"]);
  private readonly files = new Map<string, Uint8Array>();
  private db: SqliteLike | undefined;

  attachDatabase(db: SqliteLike): void {
    this.db = db;
    db.exec(`
      CREATE TABLE IF NOT EXISTS dsh_worker_vfs_dirs (
        path TEXT PRIMARY KEY
      ) STRICT;
      CREATE TABLE IF NOT EXISTS dsh_worker_vfs_files (
        path TEXT PRIMARY KEY,
        data BLOB NOT NULL
      ) STRICT
    `);
    for (const seed of ["/", "/workspace", "/home", "/home/dsh", "/tmp", "/bundle"]) {
      db.prepare("INSERT OR IGNORE INTO dsh_worker_vfs_dirs (path) VALUES (?)").run(seed);
    }
    const storedDirs = db.prepare("SELECT path FROM dsh_worker_vfs_dirs").all() as Array<{ path: string }>;
    for (const row of storedDirs) this.dirs.add(row.path);
    const storedFiles = db.prepare("SELECT path, data FROM dsh_worker_vfs_files").all() as Array<{ path: string; data: Uint8Array }>;
    for (const row of storedFiles) this.files.set(row.path, new Uint8Array(row.data));
  }

  hasDir(p: string): boolean {
    return this.dirs.has(normalizePosixPath(p));
  }

  hasFile(p: string): boolean {
    return this.files.has(normalizePosixPath(p));
  }

  mkdir(p: string, recursive = false): void {
    const norm = normalizePosixPath(p);
    if (this.files.has(norm)) {
      const err = Object.assign(new Error(`EEXIST: file already exists, mkdir '${norm}'`), { code: "EEXIST" });
      throw err;
    }
    if (this.dirs.has(norm)) {
      if (!recursive) {
        const err = Object.assign(new Error(`EEXIST: directory already exists, mkdir '${norm}'`), { code: "EEXIST" });
        throw err;
      }
      return;
    }
    const segments = norm.split("/").filter(Boolean);
    let current = "";
    for (let i = 0; i < segments.length; i++) {
      current += `/${segments[i]}`;
      const isLast = i === segments.length - 1;
      if (!this.dirs.has(current)) {
        if (!isLast && !recursive) {
          throw Object.assign(new Error(`ENOENT: no such file or directory, mkdir '${norm}'`), { code: "ENOENT" });
        }
        this.dirs.add(current);
        this.db?.prepare("INSERT OR IGNORE INTO dsh_worker_vfs_dirs (path) VALUES (?)").run(current);
      }
    }
  }

  listChildren(dirPath: string): Array<{ name: string; path: string; isDirectory: boolean }> {
    const norm = normalizePosixPath(dirPath);
    if (!this.dirs.has(norm)) {
      throw Object.assign(new Error(`ENOENT: no such directory '${norm}'`), { code: "ENOENT" });
    }
    const prefix = norm === "/" ? "/" : `${norm}/`;
    const out: Array<{ name: string; path: string; isDirectory: boolean }> = [];
    for (const d of this.dirs) {
      if (d === norm || !d.startsWith(prefix)) continue;
      const rest = d.slice(prefix.length);
      if (!rest.includes("/")) out.push({ name: rest, path: d, isDirectory: true });
    }
    for (const f of this.files.keys()) {
      if (!f.startsWith(prefix)) continue;
      const rest = f.slice(prefix.length);
      if (!rest.includes("/")) out.push({ name: rest, path: f, isDirectory: false });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }

  readFile(p: string): Uint8Array {
    const norm = normalizePosixPath(p);
    const data = this.files.get(norm);
    if (!data) {
      throw Object.assign(new Error(`ENOENT: no such file '${norm}'`), { code: "ENOENT" });
    }
    return data;
  }

  writeFile(p: string, content: string | Uint8Array, flag?: string): void {
    const norm = normalizePosixPath(p);
    if (flag === "wx" && (this.files.has(norm) || this.dirs.has(norm))) {
      throw Object.assign(new Error(`EEXIST: file exists '${norm}'`), { code: "EEXIST" });
    }
    const idx = norm.lastIndexOf("/");
    const parent = idx <= 0 ? "/" : norm.slice(0, idx);
    this.mkdir(parent, true);
    const bytes = typeof content === "string" ? new TextEncoder().encode(content) : new Uint8Array(content);
    this.files.set(norm, bytes);
    this.db
      ?.prepare("INSERT INTO dsh_worker_vfs_files (path, data) VALUES (?, ?) ON CONFLICT(path) DO UPDATE SET data = excluded.data")
      .run(norm, bytes);
  }
}

export const workerVfs = new VirtualPosixStore();

function makeStat(isDir: boolean, size: number) {
  const now = new Date();
  return {
    isDirectory: () => isDir,
    isFile: () => !isDir,
    isSymbolicLink: () => false,
    size,
    mode: isDir ? 0o40700 : 0o100600,
    mtimeMs: now.getTime(),
    mtime: now,
    birthtimeNs: 0n,
    dev: 1n,
    ino: 1n,
  };
}

export function statSync(p: string) {
  const norm = normalizePosixPath(String(p));
  if (workerVfs.hasDir(norm)) return makeStat(true, 0);
  if (workerVfs.hasFile(norm)) return makeStat(false, workerVfs.readFile(norm).byteLength);
  throw Object.assign(new Error(`ENOENT: no such file or directory '${norm}'`), { code: "ENOENT" });
}

export function lstatSync(p: string) {
  return statSync(p);
}

export function existsSync(p: string): boolean {
  const norm = normalizePosixPath(String(p));
  return workerVfs.hasDir(norm) || workerVfs.hasFile(norm);
}

export function accessSync(p: string): void {
  statSync(p);
}

export function realpathSync(p: string): string {
  const norm = normalizePosixPath(String(p));
  statSync(norm);
  return norm;
}

export function mkdirSync(p: string, opts?: { recursive?: boolean }): void {
  workerVfs.mkdir(String(p), Boolean(opts?.recursive));
}

export function readFileSync(p: string, encoding?: string | { encoding?: string }): string | Uint8Array {
  const bytes = workerVfs.readFile(String(p));
  const enc = typeof encoding === "string" ? encoding : encoding?.encoding;
  return enc ? new TextDecoder().decode(bytes) : bytes;
}

export function writeFileSync(p: string, data: string | Uint8Array, opts?: { flag?: string }): void {
  workerVfs.writeFile(String(p), data, opts?.flag);
}

export function chmodSync(): void {}
export function unlinkSync(p: string): void {
  const norm = normalizePosixPath(String(p));
  if (!workerVfs.hasFile(norm)) {
    throw Object.assign(new Error(`ENOENT: no such file '${norm}'`), { code: "ENOENT" });
  }
}
export function rmSync(): void {}
export function readdirSync(p: string, opts?: { withFileTypes?: boolean }) {
  const items = workerVfs.listChildren(String(p));
  if (opts?.withFileTypes) {
    return items.map((item) => ({
      name: item.name,
      isDirectory: () => item.isDirectory,
      isFile: () => !item.isDirectory,
      isSymbolicLink: () => false,
    }));
  }
  return items.map((i) => i.name);
}
export function renameSync(from: string, to: string): void {
  const bytes = workerVfs.readFile(from);
  workerVfs.writeFile(to, bytes);
}

export const constants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1 };

export const promises = {
  async stat(p: string) {
    return statSync(p);
  },
  async lstat(p: string) {
    return statSync(p);
  },
  async realpath(p: string) {
    return realpathSync(p);
  },
  async mkdir(p: string, opts?: { recursive?: boolean }) {
    mkdirSync(p, opts);
  },
  async readFile(p: string, encoding?: string | { encoding?: string }) {
    return readFileSync(p, encoding);
  },
  async writeFile(p: string, data: string | Uint8Array, opts?: { flag?: string }) {
    writeFileSync(p, data, opts);
  },
  async chmod() {},
  async rename(from: string, to: string) {
    renameSync(from, to);
  },
  async readdir(p: string, opts?: { withFileTypes?: boolean }) {
    const items = workerVfs.listChildren(p);
    if (opts?.withFileTypes) {
      return items.map((item) => ({
        name: item.name,
        isDirectory: () => item.isDirectory,
        isFile: () => !item.isDirectory,
        isSymbolicLink: () => false,
      }));
    }
    return items.map((i) => i.name);
  },
  async open(p: string, flags?: string) {
    if (flags?.includes("w")) {
      workerVfs.writeFile(p, new Uint8Array(0), flags.includes("x") ? "wx" : undefined);
    }
    return {
      writeFile: async (data: string | Uint8Array) => workerVfs.writeFile(p, data),
      sync: async () => {},
      datasync: async () => {},
      chmod: async () => {},
      close: async () => {},
    };
  },
  async access(p: string) {
    accessSync(p);
  },
  async unlink(p: string) {
    unlinkSync(p);
  },
  async rm() {},
  async copyFile(src: string, dest: string) {
    const bytes = workerVfs.readFile(src);
    workerVfs.writeFile(dest, bytes);
  },
  async cp(src: string, dest: string) {
    const srcNorm = normalizePosixPath(src);
    const destNorm = normalizePosixPath(dest);
    if (workerVfs.hasFile(srcNorm)) {
      workerVfs.writeFile(destNorm, workerVfs.readFile(srcNorm));
      return;
    }
    if (!workerVfs.hasDir(srcNorm)) {
      throw Object.assign(new Error(`ENOENT: no such file or directory '${srcNorm}'`), { code: "ENOENT" });
    }
    workerVfs.mkdir(destNorm, true);
    for (const child of workerVfs.listChildren(srcNorm)) {
      await promises.cp(child.path, `${destNorm}/${child.name}`);
    }
  },
  async opendir(p: string) {
    const norm = normalizePosixPath(p);
    if (workerVfs.hasFile(norm)) {
      throw Object.assign(new Error(`ENOTDIR: not a directory '${norm}'`), { code: "ENOTDIR" });
    }
    if (!workerVfs.hasDir(norm)) {
      throw Object.assign(new Error(`ENOENT: no such file or directory '${norm}'`), { code: "ENOENT" });
    }
    const items = workerVfs.listChildren(norm);
    return {
      path: norm,
      close: async () => {},
      async *[Symbol.asyncIterator]() {
        for (const item of items) {
          yield {
            name: item.name,
            isDirectory: () => item.isDirectory,
            isFile: () => !item.isDirectory,
            isSymbolicLink: () => false,
          };
        }
      },
    };
  },
  constants,
};

export default {
  statSync,
  lstatSync,
  existsSync,
  accessSync,
  realpathSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  chmodSync,
  unlinkSync,
  rmSync,
  readdirSync,
  renameSync,
  constants,
  promises,
};

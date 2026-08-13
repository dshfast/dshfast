/** Verify that the pinned upstream submodules match dsh-source.lock.json and remain clean. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const lock = JSON.parse(readFileSync(join(repoRoot, "dsh-source.lock.json"), "utf8"));
const dshDir = join(repoRoot, lock.referencePath);
const paperDir = join(repoRoot, ".submodules/deepseek-harness-paper");

function git(cwd, args) {
  return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
}

const commit = git(dshDir, ["rev-parse", "HEAD"]);
const tree = git(dshDir, ["rev-parse", "HEAD^{tree}"]);
const status = git(dshDir, ["status", "--porcelain"]);
const paperStatus = git(paperDir, ["status", "--porcelain"]);

if (commit !== lock.commit) {
  throw new Error(`dsh-source: expected commit ${lock.commit}, found ${commit}`);
}
if (tree !== lock.tree) {
  throw new Error(`dsh-source: expected tree ${lock.tree}, found ${tree}`);
}
if (status !== "") {
  throw new Error(`dsh-source: .submodules/deepseek-harness is dirty:\n${status}`);
}
if (paperStatus !== "") {
  throw new Error(`dsh-source: .submodules/deepseek-harness-paper is dirty:\n${paperStatus}`);
}

const rootPkg = JSON.parse(readFileSync(join(dshDir, "package.json"), "utf8"));
if (rootPkg.version !== lock.version) {
  throw new Error(`dsh-source: expected upstream version ${lock.version}, found ${rootPkg.version}`);
}

console.log(`dsh-source: ${lock.referencePath} matches dsh-${lock.version} (${commit.slice(0, 8)}, clean)`);

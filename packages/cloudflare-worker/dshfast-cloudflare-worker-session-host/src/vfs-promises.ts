/**
 * `node:fs/promises` named-export shim backed by the Durable Object virtual POSIX store.
 */
import { constants, promises } from "./vfs.ts";

export const {
  stat,
  lstat,
  realpath,
  mkdir,
  readFile,
  writeFile,
  chmod,
  rename,
  readdir,
  open,
  opendir,
  access,
  unlink,
  rm,
  copyFile,
  cp,
} = promises;

export { constants };

export default promises;

import assert from "node:assert/strict";
import test from "node:test";
import { resolveRequestAuthority, resolveRequestOrigin } from "../src/request-origin.ts";

test("resolveRequestOrigin and resolveRequestAuthority preserve scheme and port", () => {
  const req = new Request("http://127.0.0.1:8787/api/host.describe", {
    headers: { host: "127.0.0.1:8787" },
  });
  assert.equal(resolveRequestOrigin(req), "http://127.0.0.1:8787");
  assert.equal(resolveRequestAuthority(req), "127.0.0.1:8787");
});

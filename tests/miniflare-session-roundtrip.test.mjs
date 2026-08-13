import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { startLocalWorker } from "../scripts/serve-local.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRequire = createRequire(path.join(__dirname, "../apps/web/package.json"));
const { unzipSync } = webRequire("fflate");

async function startMockDeepSeekServer() {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const bodyText = Buffer.concat(chunks).toString("utf8");
    let parsed = {};
    try {
      parsed = JSON.parse(bodyText);
    } catch {}
    requests.push({
      method: req.method,
      url: req.url,
      authorization: req.headers.authorization,
      body: parsed,
    });

    if (req.method === "POST" && req.url?.endsWith("/chat/completions")) {
      const messages = Array.isArray(parsed.messages) ? parsed.messages : [];
      const extractText = (m) =>
        typeof m?.content === "string"
          ? m.content
          : Array.isArray(m?.content)
            ? m.content.map((p) => p?.text ?? "").join("")
            : "";
      const lastUser =
        [...messages]
          .reverse()
          .find((m) => m?.role === "user" && !extractText(m).startsWith("Current runtime context.")) ??
        [...messages].reverse().find((m) => m?.role === "user");
      const userText = extractText(lastUser);

      const isTitleGen =
        messages.some((m) => typeof m?.content === "string" && m.content.toLowerCase().includes("title")) &&
        parsed.max_tokens &&
        parsed.max_tokens <= 128;

      const replyText = isTitleGen
        ? "Cloudflare Workers Session"
        : `DeepSeek Harness on Cloudflare Workers received: ${userText.trim() || "hello"}`;

      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const id = `chatcmpl-${Date.now()}`;
      const model = parsed.model || "deepseek-v4-flash";
      res.write(
        `data: ${JSON.stringify({
          id,
          object: "chat.completion.chunk",
          model,
          choices: [{ index: 0, delta: { role: "assistant", content: replyText }, finish_reason: null }],
        })}\n\n`,
      );
      res.write(
        `data: ${JSON.stringify({
          id,
          object: "chat.completion.chunk",
          model,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          usage: { prompt_tokens: 32, completion_tokens: 16, total_tokens: 48 },
        })}\n\n`,
      );
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "not found" } }));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return {
    baseURL: `http://127.0.0.1:${port}/v1`,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

async function callRpc(origin, endpoint, payload = {}) {
  const rpcId = `rpc-${crypto.randomUUID()}`;
  const res = await fetch(`${origin}/api/${endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "client-request",
      rpcId,
      method: endpoint,
      payload,
    }),
  });
  assert.equal(res.status, 200, `POST /api/${endpoint} expected HTTP 200, got ${res.status}`);
  const envelope = await res.json();
  assert.equal(envelope.type, "server-response");
  assert.equal(envelope.rpcId, rpcId);
  assert.equal(envelope.result?.ok, true, `RPC ${endpoint} failed: ${JSON.stringify(envelope.result)}`);
  return envelope.result.value;
}

function connectDownlink(origin, wsPath) {
  const wsUrl = `${origin.replace(/^http/u, "ws")}${wsPath}`;
  const ws = new WebSocket(wsUrl, {
    headers: { Origin: origin },
  });
  const frames = [];
  const waiters = [];
  ws.on("message", (data) => {
    const parsed = JSON.parse(String(data));
    frames.push(parsed);
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].pred(parsed)) {
        const w = waiters.splice(i, 1)[0];
        w.resolve(parsed);
      }
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  return {
    ws,
    frames,
    ready,
    waitFor(pred, timeoutMs = 10_000) {
      const existing = frames.find(pred);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`timed out waiting for WebSocket frame on ${wsPath}; seen=${frames.map((f) => f.method).join(",")}`));
        }, timeoutMs);
        waiters.push({
          pred,
          resolve: (frame) => {
            clearTimeout(timer);
            resolve(frame);
          },
        });
      });
    },
    close() {
      return new Promise((resolve) => {
        if (ws.readyState === WebSocket.CLOSED) return resolve();
        ws.once("close", () => resolve());
        ws.close();
      });
    },
  };
}

test("Cloudflare Worker serves official AppWebEntry boot graph, writable credentials/multi-provider settings, session ZIP export, and DO SQLite durability", async () => {
  const persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "dshfast-do-sqlite-"));
  const mockLlm = await startMockDeepSeekServer();

  let sessionId = "";
  const promptText = "Verify real Durable Object SQLite round-trip";
  const storedKey = "sk-stored-in-do-sqlite";

  try {
    // Boot WITHOUT any DEEPSEEK_API_KEY env binding to prove zero fake runtime credentials
    const first = await startLocalWorker({
      port: 0,
      persistDir,
      deepseekBaseUrl: mockLlm.baseURL,
    });

    let mux;
    let host;
    try {
      const origin = first.url.origin;

      // 1. Verify official index.html + window.__DSH_BOOT__ injection (zero custom HTML card)
      const htmlRes = await fetch(`${origin}/`);
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.ok(html.includes("window.__DSH_BOOT__="), "index.html must carry injected window.__DSH_BOOT__");
      assert.ok(!html.includes("Minimal Workers surface"), "hand-written replacement HTML shell is forbidden");
      const bootMatch = /window\.__DSH_BOOT__=(\{.*?\});<\/script>/u.exec(html);
      assert.ok(bootMatch, "window.__DSH_BOOT__ JSON payload must be parseable");
      const bootGraph = JSON.parse(bootMatch[1]);
      assert.equal(bootGraph.entries.length, 37, "all 37 official dsh.client web plugins must be composed");

      // 2. Verify cross-origin browser requests are rejected by the official trust fence
      const untrusted = await fetch(`${origin}/api/host.describe`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ type: "client-request", rpcId: "x", method: "host.describe", payload: {} }),
      });
      assert.equal(untrusted.status, 403);

      // 3. Connect WebSocket downlinks (/api/events.mux and /api/events.host)
      mux = connectDownlink(origin, "/api/events.mux");
      host = connectDownlink(origin, "/api/events.host");
      await Promise.all([mux.ready, host.ready]);

      // 4. Verify Host unary & Typert Remote endpoints (including default cwd === "/workspace")
      const hostDesc = await callRpc(origin, "host.describe", {});
      assert.equal(hostDesc.canOpenPath, false);
      assert.equal(hostDesc.cwd, "/workspace", "host.describe cwd must be /workspace, not workerd /bundle");

      const inventory = await callRpc(origin, "pluginInventory/list", { args: {} });
      assert.ok(Array.isArray(inventory.entries) && inventory.entries.length >= 35);
      assert.ok(inventory.entries.every((e) => e.fiberPhase === "active"));

      const settingsDesc = await callRpc(origin, "settings.describe", {});
      const settingsNs = (settingsDesc.namespaces ?? []).map((n) => n.ns);
      for (const expectedNs of [
        "ui-onboarding",
        "locale",
        "ui-theme",
        "ui-conversation",
        "llm-deepseek",
        "llm-pi-ai",
        "web-search-deepseek",
      ]) {
        assert.ok(settingsNs.includes(expectedNs), `expected settings namespace "${expectedNs}" in ${JSON.stringify(settingsNs)}`);
      }

      // 5. Verify multi-provider catalog (llm-deepseek + llm-pi-ai) & writable DO SQLite credential storage
      const providersDesc = await callRpc(origin, "llm.providers", {});
      const providerItems = providersDesc.providers ?? [];
      assert.ok(
        Array.isArray(providerItems) &&
          providerItems.some((p) => p.provider === "deepseek-official") &&
          providerItems.some((p) => p.provider === "openai" && p.settingsNs === "llm-pi-ai") &&
          providerItems.length >= 20,
        `llm.providers must expose deepseek-official and llm-pi-ai built-in catalog, got ${providerItems.length}`,
      );

      const initialCreds = await callRpc(origin, "credentials.describe", { refs: ["DEEPSEEK_API_KEY"] });
      assert.deepEqual(initialCreds.credentials?.DEEPSEEK_API_KEY, {
        configured: false,
        writable: true,
      });

      await callRpc(origin, "credentials.set", { ref: "DEEPSEEK_API_KEY", value: storedKey });
      const savedCreds = await callRpc(origin, "credentials.describe", { refs: ["DEEPSEEK_API_KEY"] });
      assert.deepEqual(savedCreds.credentials?.DEEPSEEK_API_KEY, {
        configured: true,
        source: "storage",
        writable: true,
      });

      await callRpc(origin, "settings.mutate", {
        ns: "llm-pi-ai",
        ops: [
          {
            op: "set",
            path: ["providers", "custom-openai"],
            value: {
              displayName: "Custom OpenAI Gateway",
              api: "openai-completions",
              baseURL: mockLlm.baseURL,
              apiKeyEnv: "DEEPSEEK_API_KEY",
              models: [{ id: "custom-worker-model", name: "Custom Worker Model" }],
            },
          },
        ],
      });

      const workspaces = await callRpc(origin, "workspace.list", {});
      assert.ok(Array.isArray(workspaces.items) && workspaces.items.some((w) => w.path === "/workspace"));

      const models = await callRpc(origin, "llm.models", {});
      assert.ok(Array.isArray(models.groups) && models.groups.some((g) => g.id === "deepseek-official"));
      assert.ok(models.groups.some((g) => g.id === "custom-openai"), "custom llm-pi-ai provider must register live");

      // 6. Create a session with default cwd and run a full AgentLoop turn using the DO-SQLite credential
      const created = await callRpc(origin, "session.create", {});
      sessionId = created.sessionId;
      assert.ok(typeof sessionId === "string" && sessionId.length > 0);
      assert.equal(created.cwd ?? "/workspace", "/workspace");

      const commands = await callRpc(origin, "commands/list", { args: { agentId: sessionId } });
      const commandItems = Array.isArray(commands) ? commands : commands?.commands;
      for (const expectedCmd of ["goal", "compact", "export", "feedback"]) {
        assert.ok(
          Array.isArray(commandItems) && commandItems.some((c) => c.name === expectedCmd),
          `expected slash command /${expectedCmd}`,
        );
      }

      const turnEndPromise = mux.waitFor(
        (frame) =>
          frame.method === "session/event" &&
          frame.payload?.sessionId === sessionId &&
          frame.payload?.event?.type === "turn/end",
      );

      await callRpc(origin, "session.prompt", {
        sessionId,
        mode: "queue",
        content: [{ type: "text", text: promptText }],
      });

      await turnEndPromise;
      assert.ok(
        mockLlm.requests.some((r) => r.authorization === `Bearer ${storedKey}`),
        "LLM adapter must authenticate with the credential stored in Durable Object SQLite",
      );

      const history = await callRpc(origin, "session.history", { sessionId });
      assert.ok(Array.isArray(history.events) && history.events.length >= 4);
      const assistantEntry = history.events.find((e) => e.event?.type === "assistant/message");
      assert.ok(assistantEntry, "history must include persisted assistant/message");
      const assistantBlocks = assistantEntry.event.data?.message?.content ?? assistantEntry.event.data?.content ?? [];
      const assistantText = assistantBlocks.map((b) => b.text ?? "").join("");
      assert.ok(assistantText.includes(promptText));

      // 7. Verify Session Log ZIP export endpoint (GET /api/session.export?sessionId=...&includeDescendants=true)
      const exportRes = await fetch(
        `${origin}/api/session.export?sessionId=${encodeURIComponent(sessionId)}&includeDescendants=true`,
      );
      assert.equal(exportRes.status, 200, "session.export must return HTTP 200");
      assert.equal(exportRes.headers.get("content-type"), "application/zip");
      assert.match(exportRes.headers.get("content-disposition") ?? "", /dsh-session-.*\.zip/u);
      const zipBytes = new Uint8Array(await exportRes.arrayBuffer());
      const unzipped = unzipSync(zipBytes);
      assert.ok(unzipped["session.jsonl"], "ZIP archive must contain session.jsonl");
      const jsonlLines = new TextDecoder().decode(unzipped["session.jsonl"]).trim().split("\n");
      assert.ok(jsonlLines.length >= 2, "session.jsonl must contain header + event lines");
      const exportedHeader = JSON.parse(jsonlLines[0]);
      assert.equal(exportedHeader.type, "session");
      assert.equal(exportedHeader.id, sessionId);
      assert.equal(exportedHeader.cwd, "/workspace");
    } finally {
      mux?.ws.terminate();
      host?.ws.terminate();
      await first.mf.dispose();
    }

    // 8. Restart a brand-new Miniflare instance over the same DO SQLite directory and verify full durability
    const second = await startLocalWorker({
      port: 0,
      persistDir,
      deepseekBaseUrl: mockLlm.baseURL,
    });

    try {
      const origin2 = second.url.origin;

      const restoredCreds = await callRpc(origin2, "credentials.describe", { refs: ["DEEPSEEK_API_KEY"] });
      assert.deepEqual(
        restoredCreds.credentials?.DEEPSEEK_API_KEY,
        { configured: true, source: "storage", writable: true },
        "DO SQLite credentials must survive cold Durable Object restart",
      );

      const restoredModels = await callRpc(origin2, "llm.models", {});
      assert.ok(
        restoredModels.groups.some((g) => g.id === "custom-openai"),
        "DO SQLite settings (llm-pi-ai custom provider) must load on cold Durable Object startup",
      );

      const listed = await callRpc(origin2, "session.list", {});
      assert.ok(
        Array.isArray(listed.items) && listed.items.some((s) => (s.sessionId ?? s.id) === sessionId),
        "session must survive Durable Object restart",
      );

      const restoredHistory = await callRpc(origin2, "session.history", { sessionId });
      const assistantEntry = restoredHistory.events.find((e) => e.event?.type === "assistant/message");
      assert.ok(assistantEntry, "persisted assistant/message must survive Durable Object SQLite restart");

      const exportRes2 = await fetch(`${origin2}/api/session.export?sessionId=${encodeURIComponent(sessionId)}`);
      assert.equal(exportRes2.status, 200, "cold session.export after DO restart must return HTTP 200");
    } finally {
      await second.mf.dispose();
    }
  } finally {
    await mockLlm.close();
    fs.rmSync(persistDir, { recursive: true, force: true });
  }
});

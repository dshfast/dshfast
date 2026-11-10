# @dshfast/client-locale-url

[中文](README.zh.md) | English

Synchronizes the official locale runtime with the URL prefix: Chinese is `/zh`, the other six languages use their bare id (`/ja`, `/es`, `/fr`, `/de`, `/pt`, `/ru`), English is unprefixed.

## Behavior

- **Boot**: a canonical prefix (`/zh/...`, `/ja/...`) selects that language; a bare address does not force English — it keeps the language preference saved by the official runtime and mirrors that preference into the prefix.
- **Language switch**: only the prefix changes; path, query and hash are preserved.
- **`/en/*`**: the server 301s to the bare path (this plugin never joins prefixes itself; it uses the shared module).
- **Regional alias**: the Worker redirects existing `/zh-CN` links to the canonical Chinese address.
- Prefix rules come only from `@dshfast/locale-path`; `check:locale-path` rejects a second hand-written copy here.

## Reuse decision

The official locale plugin owns the runtime, dictionaries, settings row and Host preference but has no address strategy (a language switch does not update the URL). This plugin composes the official locale service and adds only prefix synchronization — no fork, no replacement. See `dshfast.reuse` in `package.json`.

# Subscribe to site news by email.

[中文](README.zh.md) | English

Independent client plugin `client:newsletter`, grouped under `dshfast:newsletter` through the official `plugins.bundle.config` slot. This package owns its response validation, fields and actions; browser support supplies only same-origin request lifetime and unchanged official control rendering. Adds no settings section and does not modify DeepSeek Platform account behavior. The server independently authorizes all private reads and writes. Missing configuration and denied access remain explicit. Supports all eight official languages. No purchased template or official source is copied.

The public form requires consent and a Turnstile challenge. The confirmation link opens a dialog; the recipient confirms before the D1 membership becomes active. Verified account holders can check their status and unsubscribe when new signups are paused.

The plugin registers its own public bundle configuration through the lifetime-scoped `publicPluginConfigurations` compatibility service. Guests can inspect status; account and administrator actions retain panel and server authorization. Unloading removes the registration and never exposes private row configuration.

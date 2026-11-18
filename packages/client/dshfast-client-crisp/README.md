# Open support chat when configured.

[中文](README.zh.md) | English

Independent client plugin `client:crisp`, grouped under `dshfast:crisp` through the official `plugins.bundle.config` slot. This package owns its response validation, fields and actions; browser support supplies only same-origin request lifetime and unchanged official control rendering. Adds no settings section and does not modify DeepSeek Platform account behavior. The server independently authorizes all private reads and writes. Missing configuration and denied access remain explicit. Supports all eight official languages. No purchased template or official source is copied.

Clicking Open support opens the configured Crisp chatbox on its own origin in a separate tab. Only the public website ID is included in the URL. The link suppresses the referrer and access to the original window. The button is disabled when support is unavailable.

The plugin registers its own public bundle configuration through the lifetime-scoped `publicPluginConfigurations` compatibility service. Guests can inspect status; account and administrator actions retain panel and server authorization. Unloading removes the registration and never exposes private row configuration.

# AGENTS.md

[中文](AGENTS.zh.md) | English

This product depends on DshFast through a pinned Git submodule. Read `dsh.project.json` for the current base path and product namespace, then `dsh.apps.json` to identify the target application. At initialization the base path is `__BASE_PATH__` and the namespace is `__PRODUCT_NAMESPACE__`.

Before implementing, configuring, validating, updating or deploying a feature:

1. Initialize any missing submodules with `git submodule update --init --recursive`.
2. Read the [pinned base AGENTS.md](__BASE_PATH__/AGENTS.md), including its [downstream product rules](__BASE_PATH__/AGENTS.md#downstream-products). If the base has moved, resolve its path from `dsh.project.json.base`.
3. Apply those rules here. They govern plugin composition, official-first reuse, official UI fidelity, the Workers-native runtime, costs, source ownership and runtime boundaries.

The pinned base AGENTS.md defines the shared procedures. Read it again after every base update. Follow its [multi-application rules](__BASE_PATH__/AGENTS.md#multi-application) for application selection, output isolation and verification. Keep product-specific requirements here. Write owned documentation and code comments in English and maintain Chinese companion documents.

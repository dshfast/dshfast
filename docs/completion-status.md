# Release scope and verification

[中文](completion-status.zh.md) | English

This document describes the implementation before the rename. Package names and source paths use the current spelling. Deployment IDs, test results and hashes refer to the builds checked at the time.

This version composes custom Client, Worker and Think plugins. The application profile and pack metadata identify the selected entries. Provider readiness and feature switches depend on the deployment. Run `pnpm check`, `pnpm build:all` and the relevant browser acceptance suites before release. Each result belongs to the actual run and build it covers.

[Official differences](official-differences.md)

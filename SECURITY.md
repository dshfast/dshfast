# DshFast security policy

[简体中文](docs/SECURITY.zh.md) | [繁體中文](docs/SECURITY.zh-Hant.md) | English

## Report a vulnerability privately

**Keep vulnerability details out of public issues, pull requests and discussions.**

1. Open the [DshFast security page](https://github.com/dshfast/dshfast/security). If **Report a vulnerability** is available, use that private form.
2. If the button is missing, [ask for a private contact](https://github.com/dshfast/dshfast/issues/new?title=Security%20contact%20request&body=How%20can%20I%20reach%20the%20DshFast%20maintainers%20privately%20about%20a%20security%20concern%3F) with only a short message such as “How can I reach the DshFast maintainers privately about a security concern?” Wait for a maintainer to confirm a private channel before sending details.

## What to include in the private report

- The affected DshFast commit, plugin or feature, and the deployment environment. Include the DeepSeek Harness version if relevant.
- The expected and observed behavior, who could be affected, and the impact.
- Minimal steps to reproduce the issue with synthetic data in an environment you control. Redact credentials, tokens, cookies and personal data from all evidence.

## Scope and versions

Report problems in DshFast or its integration with DeepSeek Harness. If you use an older revision, include its commit and whether you have also observed the issue on `main`. You can report an issue without upgrading a live deployment.

For an incident confined to one deployed product, contact its operator privately. For ordinary bugs, see [Contributing](CONTRIBUTING.md).

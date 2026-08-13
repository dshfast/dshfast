# Contributing to DshFast

[简体中文](docs/CONTRIBUTING.zh.md) | [繁體中文](docs/CONTRIBUTING.zh-Hant.md) | English

For a suspected vulnerability, follow the [security policy](SECURITY.md) before sharing any details publicly.

## Report a bug or propose a change

Search [existing issues](https://github.com/dshfast/dshfast/issues) first. For a bug, include the DshFast commit, your environment, the smallest example that shows the problem, and what you expected to happen. For a feature, describe the user need and how someone could tell the change works.

## Work on the code

Use the Node.js and pnpm versions specified in [package.json](package.json). Run these commands from the repository root.

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm check
pnpm --dir apps/web build
```

## Open a pull request

- Keep the change focused. Explain why it helps, link the relevant issue if one exists, and state what you tested and what you could not test.
- For UI changes, include before-and-after screenshots with sample data. Remove credentials, personal data and local configuration.
- When editing a translated document, update the matching editions and check the language links in the rendered pages.
- Submit only work you have the right to contribute. Review the [licensing terms](LICENSE.md) and preserve third-party notices.

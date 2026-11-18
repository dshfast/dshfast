# AGENTS.md

DshFast-owned code is available under AGPL-3.0-only or the DshFast Commercial License. Check the [licensing terms](LICENSE.md) and preserve upstream package licenses and notices.

## Product and scope

Use `DeepSeek Harness` for the full name and `dsh` for the short form in commit messages, documentation, templates and localized UI. Preserve the spelling of technical identifiers and upstream source references.

DshFast is an open-source boilerplate for building AI and SaaS applications on DeepSeek Harness. Its scope includes AI, authentication, payments, databases, storage, transactional and subscription email, blogs, dashboards and SEO. Deliver these capabilities through dsh plugins on Cloudflare Workers. In documentation and in the UI, distinguish features implemented and verified from planned and unavailable features.

Use Cloudflare Workers and Cloudflare Think with Workers-native persistence and storage. The entire application must run on Workers. Do not introduce Cloudflare Containers, VMs or other container-based runtimes, including as a fallback for an upstream feature. Account for the cost of requests, storage, background work and inference. Prefer on-demand, usage-based services over always-on infrastructure.

Prefer Cloudflare-native services. Before adding another provider or expanding the user data an existing provider receives, disclose the recipient, purpose, trigger, data fields, cost and available Cloudflare alternative, and obtain the project owner’s approval. Document external downloads used by builds and acceptance separately from deployed traffic.

Pin the official DeepSeek Harness release in `.submodules/deepseek-harness`. Keep that checkout read-only. Use a release tag rather than tracking the upstream development branch. Make product changes in the owned `apps/` and `packages/` directories.

## Everything is a plugin

Deliver application features by composing official and product-owned dsh plugins. Add the plugin and its composition entry together. Application entry points only start the composition. Downstream repositories follow the [downstream product rules](#downstream-products). This document is the authoritative source for initialization, plugin development, configuration, verification, updates and rollback. Link here from READMEs and older guides.

## Official UI and interaction fidelity

Match the official DeepSeek Harness Web UI and UX with **100% fidelity**. This includes layout, both sidebars, conversations and trajectories, the composer, model, reasoning and permission controls, settings, panels, loading, empty and error states, localization and interactions. Use the official UI, plugins and slots wherever they exist.

- Keep unsupported official controls visible and disabled with a localized explanation. Do not simulate unavailable functionality.
- Compatibility adapters and forks may adapt Host services and data only. Preserve the official visual and interaction contracts. A custom fallback requires evidence that the official implementation and its forkable components cannot be used. Record that decision in `dshfast.reuse` or `dshfast.forkOf`.
- Track deviations in composition or package reuse metadata. Keep disabled states reviewable. Obtain explicit user approval for intentional visual or behavioral differences.
- Compare actual rendered surfaces and interactions with the official UI during acceptance.

## Official reuse protocol

Apply this protocol to every capability before choosing an implementation.

1. Read official source directly from the initialized, pinned `.submodules/deepseek-harness`. Never modify it or copy official code from another checkout, npm or a website.
2. Find the official package. Prefer activating its plugin unchanged through a composition entry and providing its declared Host services through an adapter.
3. A compatibility adapter is a minimal, owned implementation of services requested via `inject`, or an adapter for declared slots and configuration. Identify it as such in metadata and keep product behavior out of it.
4. Import only declared package `exports`. Prefer stable entries such as `.`, `/client`, `/remote` and locale JSON. If a required component or type is available only through an exported `./src/*`, record the dependency and review it at each upstream upgrade.
5. When an official plugin cannot mount and its exported components are insufficient, fork the package at the pinned commit. Record the upstream package, path, commit and license in `dshfast.forkOf`. Adapt only Host interfaces and retain source attribution.
6. Implement an owned plugin only after ruling out direct reuse and a fork of an official export. Record the candidates and reasons in `dshfast.reuse`.
7. Record the decision in every client, Worker and agent package. Verify its `origin` and active plugin instance (fiber) in acceptance. Run `pnpm check:reuse` to verify exports. Review all forks and source-entry imports whenever the upstream pin changes.

## Documentation language

Use English as the primary language for owned documentation. Keep one English edition of each root document in the DshFast repository. Maintain its Chinese README in `docs/README.zh.md` alongside the English `README.md` and keep their language links in sync. Maintain Chinese editions of documentation in subdirectories and downstream product templates alongside their English editions. Use the `.zh.md` suffix for Chinese documents and list 中文 before English in language links. Write owned code, test and script comments in English. Preserve original identifiers, commands, localized UI strings, third-party notices and upstream source. The shared rules are maintained here.

## Source, composition and runtime boundaries

`pnpm dsh:init` initializes the official source. `pnpm dsh:verify` verifies its HEAD, source tree and clean worktree against `dsh-source.lock.json`. Resolve official packages directly from the pinned submodule. Do not copy generated source overlays into the repository.

- Client plugins live in `packages/client/*`. Each declares `dsh.client`, `dshfast.client`, a `/client` export and a `Config` validation schema. Generate the Vite virtual module `virtual:dsh-composition` from this metadata and the selected app's `composition.profile.json` (default `apps/web/composition.profile.json`).
- Workers plugins live in `packages/cloudflare-worker/*`, named `@dshfast/cloudflare-worker-*`. `scripts/composition/generate-worker-composition.mjs` generates the ignored manifest from `dshfast.worker`. The Worker entry starts that composition and dispatches requests through it.
- `packages/boot/plugin-loader-static` supplies the shared static loader, its `entries`, `modules` and plugin inventory.
- Browser-only boot or transport support lives in `packages/boot/*` with `dshfast.boot.kind: "browser-support"`. These packages have no composition entry or independent product behavior. Apply client import boundaries and strict client type checks. Worker, Think and platform-neutral packages may not import them.
- Think plugins live in `packages/cloudflare-think/dshfast-cloudflare-think-*`, named `@dshfast/cloudflare-think-*`. `scripts/composition/generate-agent-composition.mjs` generates an ignored manifest from `dshfast.agent`. Each app's `src/agent/index.ts` starts that manifest.

Keep app entries minimal. `packs/` groups the composition selected by metadata and profiles and declares which capabilities an account owner can manage. Production membership comes from composition. Run `pnpm check:packs` to check every group's entries, fields and order. Missing coverage or drift blocks release.

Include every official package declaring `dsh.client` in the generated inventory. Mark inactive official items `disabled: true`. They remain visible without executing code. Include a bundled module resolver only for an adapted and enabled plugin. A fork declares `dshfast.forkOf` and `dshfast.client.replaces`. Retain and disable the original entry.

Use `cloudflare:worker:*` and `cloudflare:think:*` IDs for Cloudflare plugins. Platform-neutral clients use `@dshfast/client-*` and `client:*`. `apps/web` is the default Web entry. Run `pnpm check:boundaries` to enforce runtime-specific IDs and imports. Client packages may not import Worker, Think, Node or Workers modules. Worker and Think packages may not import React, browser or client packages.

### Plugin names

Use `@dshfast/<component>` for base packages and `dshfast:<pack>` for required base catalog groups. Optional groups use their package names. Give each product pack its own qualified ID, such as `my-product:workbench-layout`. Keep the upstream `@deepseek-ai/*` package names and declared runtime entry IDs.

Use `@dshfast/*` in product imports and peer dependencies. Declare component metadata in the `dshfast` package manifest field. The default submodule path is `.submodules/dshfast`. Inspect component names and active fibers in `window.__DSHFAST_PLUGINS__`. Use the same component names in catalog selectors and in requests to the plugin control and inventory APIs.

<a id="multi-application"></a>

## Multiple applications and platforms

One repository can declare several Web apps that share plugins. Registration, build and dependency synchronization are build support and do not count as runtime plugins. The supported platform is `web`, using the official Web plugin contract. Native mobile apps, desktop installers and cross-platform login require separately designed Host, authentication and transport contracts. A manifest and app icons alone do not provide offline use or push notifications. The reuse and UI fidelity rules apply to each new platform.

- Register apps at the root in `dsh.apps.json`, for example `{"version":1,"default":"web","apps":[{"id":"web","path":"apps/web","platform":"web"}]}`. Older repositories without this file use the default Web app. IDs and directories must be unique. Reject unsupported platforms and absolute, traversing or symlinked paths that escape the repository's own `apps/` directory or enter dependency source.
- Each app owns its entry points, client profile, dependencies and deployment settings. Profiles cannot modify shared metadata. Downstream apps inherit the pinned default client composition and add only their own client plugins. Generate Worker and Think inventories from shared metadata.
- Use the selected app for composition, assets, strict types, builds and deployment. Never fall back to another app's profile, configuration or old output. Run batch checks and builds with an explicit per-app context in separate processes.
- The base default `apps/web` retains its output paths. Downstream default Web output goes to `.artifacts/dsh`. Other apps use `.artifacts/dsh/applications/<id>` for generated composition, assets and types. Build output and local Cloudflare state belong in each app directory. Do not commit generated files, write them into dependencies or fall back to dependency build artifacts.
- Explicitly list apps and dependency-isolation packages in `pnpm-workspace.yaml`. Preserve each app's direct dependencies and product extensions and each server SDK's peer environment. Avoid broad workspace globs and source copying.
- Give each deployment its own Worker, D1, R2, site origin and secrets. Sharing plugin code does not share accounts, files or databases. Shared accounts and cross-app services need independently verified permissions. Do not broaden CORS, remove authentication or share secrets to implement them.

### Add or run a Web app

Run these commands from the base or an initialized product root.

```sh
# Create apps/admin, its entry points, configuration and new local secrets.
# Optional creation arguments: --worker-name NAME and --auth-base-url URL.
pnpm dsh:app --id admin
pnpm install
pnpm dsh:prepare --app admin
pnpm dsh:check --all
pnpm build:all
```

The generator refuses to overwrite directories. It updates the app registry, workspace and applicable dependency contract. Review the lockfile and commit app entries, public configuration and registration. Ignore `.dev.vars` and `deployment.local.json`. Creation provisions no cloud resources, grants no acceptance status and leaves registration, paid inference and external services disabled.

`pnpm dsh:run <command>` supports `prepare`, `check`, `build`, `dev` and `deploy`. Select an app with `--app <id>`, then `DSH_APP` or the registered default. A conflicting `appRoot` is an error. `--all` is available only for prepare, check and build. Never combine it with an explicit app, `DSH_DEPLOYMENT_CONFIG` or shared deployment identity overrides.

```sh
pnpm dsh:run build --app admin
pnpm dsh:run dev --app admin
pnpm build --app admin
```

Configure the selected app's actual development URL in its own `.dev.vars`. Before deployment, verify that app's real UI and interactions and declare its own `verify:release` in `package.json`. A missing release gate must fail. Deploy one app at a time with `pnpm dsh:run deploy --app <id>`, only on the user's request and with independent resources, a real site origin and Worker Secrets.

Existing products do not receive new root scripts automatically. Run `node <base>/scripts/project/add-app.mjs --id admin` or `node <base>/scripts/project/run.mjs <command> --app admin` from the product root if necessary. Resolve `<base>` from `dsh.project.json.base`. Review new scripts before adding them. Do not rerun initialization.

For every default Web app Staging deployment, verify the exact released Cloudflare version in a browser. Reuse the test account's two existing workspaces and empty sessions. Switch in both directions, verify addresses and session ownership, refresh, then sign out and back in within the same tab and verify the full return location. Propagate failure through the deployment command.

`pnpm acceptance:multiapp` temporarily creates a second app in a source snapshot and verifies isolated profiles and output, strict types, Workers builds, real browser plugin state and anonymous private API denial. It uses the installed dependencies read-only. Evidence goes in `.artifacts/multiapp-acceptance`; the temporary app is removed. Report clean installations and remote deployment acceptance separately.

<a id="public-content-and-analytics"></a>

## Public content, indexing and monetization

- The base serves the public homepage at `/` and the guest-accessible workbench at `/app`, with the same locale prefixes on both. Use these routes in downstream products. Only published documents are eligible for sitemap inclusion, search metadata and public page views. The workbench is always unlisted and uses `noindex, nofollow`. Keep the complete dependency, version and license inventory as a private build artifact. Include applicable notices in distributed browser assets. Each product provides and styles its own introduction, guides, legal or pricing pages through its plugins. Register actual paths, access, locales, publication and indexing eligibility with the public page registry.
- Verify anonymous direct access, body content, locale links and indexing. The base provides localized home pages. Return real 404s for unregistered pages and unavailable translations.
- Indexing is opt-in. Require explicit `indexing: { environment: "production", enabled: true }` and the site's real HTTPS `authBaseUrl`. Use that origin for canonical URLs and the sitemap. Administrators cannot specify a conflicting domain. Development, preview and Staging serve browsable, noindex HTML, an empty sitemap and no sitemap declaration in robots.txt. Login remains crawlable with noindex. Use authorization for private data.
- Plan declarations, display prices and feature mappings come from deployment `saas` configuration. Show plans in the workbench Waffo Pancake panel. Grant entitlements and record purchases only for verified, server-confirmed payments. `saas.entitlementOperations` protects explicitly mapped operations. Preserve free behavior for unmapped operations and recheck the entitlement on the server before a protected action.
- For public page views, the administrator enables analytics and supplies a GA4 measurement ID. Use Google's browser tag only for registered, published pages on the declared HTTPS origin, independently of indexing. Production uses the saved measurement ID. Staging requires its own measurement ID and explicit administrator opt-in via `analytics.google.stagingEnabled` in that deployment. Count each eligible visit once across direct loads and navigation. Exclude development, preview, login and private routes. Send only the public canonical location and public page title. Exclude account and session identifiers, prompts, query strings, fragments and private referrers. Ordinary page views require no Measurement Protocol secret. Verify these boundaries with a real browser, including a fresh load after disabling analytics. Honor browser privacy signals and explicit analytics opt-outs before loading the Google tag. Supply a fresh client ID per eligible view and disable advertising signals.
- Conversion tracking defaults to off. `analytics.conversions.mode` supports `off`, first-party `aggregate` and optional `google`. Only server-side Google conversions require `GOOGLE_ANALYTICS_API_SECRET`, explicit current user consent, a configured service and approved campaign labels. Deduplicate registration, activation and payment events from successful actions. The same private-data restrictions apply. Aggregates do not establish unique visitors, cross-device attribution or a full GA4 report.

<a id="downstream-products"></a>

## Downstream products

Build directly in a licensed copy or pin the base in a separate product repository as a Git submodule. Use the latter to receive updates. A GitHub template setting does not manage dependency upgrades. Product-owned plugins follow the same rules as the base. Read this file at the version the product actually pins. The product's own AGENTS file records its base path, namespace and product-specific requirements and links here.

Unless explicitly marked otherwise, paths and commands in this section are relative to the outer product. The default base path is `.submodules/dshfast`; use `dsh.project.json.base` for an existing product. Official source is nested at `<base>/.submodules/deepseek-harness`.

<a id="ownership-and-plugin-composition"></a>

### Ownership and plugin composition

```text
my-product/
├── .submodules/dshfast/               # Pinned, read-only base
│   └── .submodules/deepseek-harness/   # Official dsh release selected by the base
├── apps/web/                          # Default app entry, profile and configuration
├── apps/<id>/                         # Additional registered Web apps
├── packages/client/                   # Product UI plugins
├── packages/cloudflare-worker/        # Product service plugins
├── packages/cloudflare-think/         # Product agent plugins
├── packages/build/                    # Product-installed build dependencies
├── packs/                             # Product capability groups
├── dsh.project.json                   # Base path and product namespace
├── dsh.apps.json                      # App registry and default
├── dsh.dependencies.json              # Inherited dependency contract
└── .artifacts/dsh/                    # Generated composition, types and assets
```

- The outer gitlink pins the base commit. Its lockfile and nested gitlink pin the official dsh release. Keep both source checkouts clean. Never recursively follow moving branches with `git submodule update --remote`.
- Keep product code, installed dependencies, settings, secrets, caches, generated files and cloud resources in the outer product. Make shared fixes in a separate DshFast checkout, publish the fixed version, then update the product pointer. Keep application entry points limited to composition.
- Example `dsh.project.json`: `{"version":1,"base":".submodules/dshfast","namespace":"my-product"}`. Use a distinct namespace. Shared libraries and build support are not runtime plugins.

| Runtime | Package name | Composition ID |
| --- | --- | --- |
| Client | `@my-product/client-*` | `client:my-product:*` |
| Worker | `@my-product/cloudflare-worker-*` | `cloudflare:worker:my-product:*` |
| Think | `@my-product/cloudflare-think-*` | `cloudflare:think:my-product:*` |

- Apply the official reuse protocol at the pin. Retain applicable `dsh.client`, `dshfast.client/worker/agent`, `Config`, exports, reuse and fork metadata. Use official components, slots and themes. Verify rendered interactions, metadata and active fibers.
- The downstream composition contract is additive. Each app profile inherits the default base composition and declares only product-owned client entries. Never override base identifiers, re-enable unavailable official plugins or redeclare base or official entries. Replacements require a separate design and acceptance.
- When upgrading a product that forwarded `/app` to `/`, remove that Worker route entry, its pack membership and its dependency. The base now serves both entries directly. Keep product-owned hero titles, artwork and layout in the official `conversation.hero.frame` slot. Use `workbenchLocale(location.pathname)` from `@dshfast/locale-path` to limit that presentation to the localized workbench. Verify the homepage, workbench and a private deep link after changing the composition.
- Product plugins can supply catalog text through exported `./locale/<language>.json` resources with `meta.title` and `meta.description`. Provide English fallback text and translations for the product languages. For custom artwork, export `./package.json` and declare a package-relative `icon` (SVG, PNG, JPEG or WebP, up to 256 KiB). A localized component without artwork uses the base brand mark. A single-component product pack displays that component’s title, description, icon and package name. Multi-component packs retain their group identity and each component can supply its own display metadata.
- Product packs use `<namespace>:<name>`, reference only product plugins and may depend on base packs. Manage them via the deployment with `toggleable: "none"`. Preserve base grouping and account-owner permission boundaries. Account-scoped management requires separate validation.
- Declare product dependencies in the selected app's `package.json`. Keep `@cloudflare/think`, `agents` and `@cloudflare/computer` isolated in `packages/build/product-server-dependencies`. Extending this set requires build and type-resolution support. Do not add base source packages to the product pnpm workspace or bypass synchronization by manually editing inherited dependencies.
- Compose new resource bindings in product Cloudflare configuration using `createDshCloudflareConfig`. Put behavior in Worker or Think plugins.
- Resolve generated imports exclusively from the product's `.artifacts/dsh`. Never edit or commit generated files. Reject duplicate package names or IDs, cross-runtime imports, direct access across package boundaries, changes to base groups and output paths that escape through symlinks.

<a id="initialize-or-clone-a-product"></a>

### Initialize or clone a product

Select a base version that provides `scripts/project/init.mjs`. Older GitHub template commits do not acquire it automatically. To initialize a new product, run the following commands.

```sh
mkdir my-product
cd my-product
git init
git submodule add https://github.com/dshfast/dshfast.git .submodules/dshfast
# To pin a reviewed DshFast commit, check out its full SHA and stage the gitlink.
# git -C .submodules/dshfast checkout <base-commit-sha>
# git add .submodules/dshfast
git submodule update --init --recursive
# Select Node according to engines.node in the pinned base's package.json.
node .submodules/dshfast/scripts/project/init.mjs --namespace my-product
pnpm dsh:init
pnpm install
pnpm build
```

Use the generated product's `packageManager` for pnpm. Commit reviewed product sources, gitlink, dependency manifests and `pnpm-lock.yaml`. Keep local configuration and secrets out of Git. Initialization requires clean dependency sources, refuses to overwrite files and generates fresh local secrets. Registration, paid inference and external services start disabled. Initialization does not provision cloud resources or copy Staging users, administrators, resource IDs or credentials. Fetch missing official release tags exactly as locked.

For an existing checkout, retain its committed lockfile and satisfy the pinned runtime requirements before running the shared commands.

```sh
git submodule update --init --recursive
pnpm dsh:init
pnpm install --frozen-lockfile
pnpm build --all
```

Never reinitialize an existing product.

<a id="configuration-local-development-and-deployment"></a>

### Configuration, local development and deployment

- Use the selected app's committed `deployment.example.json` (default `apps/web/deployment.example.json`) as its configuration baseline. Copy the whole example when creating ignored `deployment.local.json`: the local file replaces the example in full. Builds and CI may use the example when local settings are absent. An explicit `DSH_DEPLOYMENT_CONFIG` must exist. Assign independent Worker, D1 and R2 identifiers to each product.
- Use the product example for local deployment settings and `<base>/apps/web/.dev.vars.example` as the field reference for app-local `.dev.vars`. Generate fresh secrets per deployment. Keep both local files out of Git.
- Set `AUTH_BASE_URL` in the app's `.dev.vars` to the actual local development address, initially `http://localhost:5173`. Restart after changing the host or port. Only this development origin may override deployment text bindings through that file. Production builds and deployments ignore it. Set feature flags through deployment configuration without implicitly enabling registration or paid inference.
- `pnpm dev` prepares local D1 under the selected app's `.cloudflare/state/v3`. It applies base authentication migrations, base plugin schemas and product plugin schemas in that order. Repeated starts preserve data. Use local Miniflare, without remote database access or state resets.
- Development uses the earlier of the production compatibility date and the installed workerd's supported date and reports adjustments. Override locally with `DSH_LOCAL_COMPATIBILITY_DATE=YYYY-MM-DD pnpm dev`. Production ignores this variable. Downstream development defaults to local bindings. Configure external services and models explicitly.
- Deploy with `pnpm deploy` only on user request after configuring a real HTTPS origin, a D1 UUID, independent resources and production Worker Secrets. Initialize target D1 in the same authentication, base, product order. Only repeatable table/index creation and supported column additions apply automatically. Unsupported migrations must fail. A base upgrade alone does not authorize deployment, destructive migrations or permission changes.

<a id="validation"></a>

### Validation

Add product regressions to the product root's `test:plugins`. In multi-app projects run `pnpm dsh:check --all` and `pnpm build --all`. `dsh:check` covers runtime boundaries in both layers, declared exports, reuse provenance, pack coverage, official UI coverage, strict types and the product tests when defined. Builds also check deployable Worker modules. Compare the rendered official interface and its interactions.

After installation, generation and builds, verify both dependency sources remain clean. Report the checks actually run and distinguish local workflow simulations from GitHub Actions results. Keep the two product READMEs synchronized and link here for shared procedures.

<a id="manual-updates"></a>

### Manual updates

Start with clean product, base and official worktrees.

```sh
pnpm dsh:update --ref <base-commit-sha>
# Explicitly select the latest base main if desired.
pnpm dsh:update --ref main
```

The updater resolves a concrete commit, initializes its nested sources, synchronizes inherited dependencies for all apps and the product lockfile, then builds and tests all apps. Preserve product dependencies, code, deployment IDs and local configuration. Fail on a conflicting edit to inherited dependencies. Review and commit a successful update. Do not automatically merge or deploy.

If the candidate changes the required Node or pnpm version, prepare first.

```sh
pnpm dsh:update --ref <base-commit-sha> --prepare-only
# Select Node for the candidate and pnpm from the updated packageManager.
pnpm install --no-frozen-lockfile
pnpm build --all
```

A prepared checkout still requires validation. A later install/build failure falls outside the updater's automatic rollback transaction.

Base-owned pnpm patches live under `<base>/patches/`. Use the pinned official ExcelJS and FortuneSheet patches in `<base>/.submodules/deepseek-harness/patches/`. Initialize both submodule levels before installing. Initialization and updates translate both patch locations to product-relative paths.

- If an older updater prepared the candidate but left base-relative patch paths, run `node <base>/scripts/project/dependencies.mjs --migrate-prepared-patches` from the product before installing and building. Older scheduled workflows also need this migration before refreshing the lockfile.
- If an older updater rejected nested official patches and rolled back, check out the reviewed candidate outside the product. From the clean product run `node <candidate-checkout>/scripts/project/update.mjs --ref <same-candidate-sha> --prepare-only`, then install, validate and review.

<a id="scheduled-updates"></a>

### Scheduled updates

Initialization generates two workflows owned by the product. GitHub Actions can clone the public DshFast repository over HTTPS without a deploy key. For a private fork, configure a read-only deploy key on that fork and store its private key in the product repository's `DSHFAST_BASE_DEPLOY_KEY` Actions secret. The product's own GitHub token handles its PRs and verification dispatches. Keep access keys out of the source and submodule URL.

- `verify.yml` performs a frozen install, builds and tests every registered app and checks both dependency worktrees on default-branch pushes, pull requests and manual dispatch. It skips feature-branch pushes to avoid running the PR build twice.
- `update-dshfast.yml` checks Mondays at **03:23 UTC / 11:23 Asia/Shanghai** and accepts a commit SHA or branch on manual dispatch. Skip installation when the pin is unchanged. For a new candidate, use its required Node and pnpm versions, prepare a review branch and lockfile, open a PR and explicitly dispatch verification.
- On retry, check the pin on an existing review branch. Create missing PRs and dispatch missing or failed verification. Reuse a running or successful verification for the same commit only if explicitly dispatched. Never force-push a review branch or reopen a closed or merged PR.
- Allow Actions to create PRs in the product and configure branch rules for current checks and review. A PR created with `GITHUB_TOKEN` requires explicit verification dispatch. Never auto-merge or deploy.

Products own their schedules and may change the interval or retain only manual dispatch. Updating the base gitlink does not overwrite existing workflows, AGENTS files or READMEs. Keep the product AGENTS file linked to the pinned rules and review template changes before adopting new automation.

<a id="failure-recovery-and-rollback"></a>

### Failure recovery and rollback

On verification failure, the updater restores the previous gitlink, all affected app dependency manifests and the lockfile. If installation ran, reinstall with `pnpm install --frozen-lockfile`. If automatic recovery cannot safely restore a path, inspect the reported paths and worktree. Preserve unrelated edits and path protections.

For a deliberate rollback or failed prepared update, restore the last verified base gitlink, `dsh.dependencies.json`, all app dependency manifests, `pnpm-workspace.yaml` and `pnpm-lock.yaml`, then run the following commands and review and commit the rollback.

```sh
pnpm dsh:init
pnpm install --frozen-lockfile
pnpm build --all
```

Database migrations and business data have independent lifecycles. Reverting code does not undo a migration. Never delete or reset data as an implicit part of an upgrade or rollback.

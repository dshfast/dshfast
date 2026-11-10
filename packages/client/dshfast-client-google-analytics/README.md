# Google Analytics and conversion consent

[中文](README.zh.md) | English

The Google Analytics settings manage two independent capabilities. To count visits on the production site, enter a GA4 measurement ID and enable public page views. For Staging, use its own property’s measurement ID and also enable the Staging switch in the same editor. The paired Worker renders a first-party navigation observer into public documents, including downstream pages rendered without the workbench. For each visit to a registered, published page in an available language, the browser loads the official Google tag in a dedicated same-origin measurement document with an empty referrer. Only the public canonical URL and registered title describe the visit. Navigation to a private workspace, session or login page produces no view. Search parameters and fragments are discarded.

The observer honors Global Privacy Control, Do Not Track, the measurement ID’s Google opt-out flag and a queued Google consent decision denying analytics storage. Each eligible view receives a new random client ID. The page-view tag disables advertising signals and never grants analytics consent on the visitor’s behalf.

Administrators set `analytics.conversions.mode` to `off`, `aggregate` or `google` in the unified site document. Aggregate mode keeps only first-party daily counts. Google mode does not imply user consent: an unchanged official Switch in Settings → General requires an explicit grant before this tab's registration, checkout and verified payment actions can be sent by trusted server hooks. The switch stays visible, disabled and localized when unavailable. Consent lives only in plugin memory and resets on revocation, refresh or disposal. This conversion consent setting writes no cookie, localStorage or sessionStorage and creates no persistent visitor identity. The first completed AI turn is counted locally without inheriting browser consent.

`conversionConsentSnapshot()` and `conversionConsentHeaders()` are the account/payment adapter contract. After consent, one `utm_campaign` value is retained only when it matches the administrator's `analytics.conversions.campaigns` allowlist. Full URLs, other query parameters and referrers are never stored. The payment plugin snapshots explicit consent at checkout for the trusted payment webhook; browsers cannot submit a purchase. Raw account and order IDs never reach Google.

The pinned official Desktop analytics plugin requires an authenticated Host with account and session context. This web plugin reuses the official General slot, Switch and field styles. Its reuse decision and exported upstream interfaces are documented in `package.json`.

Run `node --test packages/client/dshfast-client-google-analytics/tests/*.test.mjs` for navigation and consent regressions. The release browser suite also verifies the actual Google tag in Chromium and inspects outbound requests without delivering test events to Google.

import assert from "node:assert/strict";
import {
  BASE_LOCALE, LOCALE_IDS, canonicalizeLocalePath, documentLanguageFor, hreflangFor, isLocaleId, isLocalePrefix, localeForPathSegment,
  localizePath, prefixFor, splitLocalePath, WORKBENCH_PATH, workbenchLocale,
} from "../src/index.ts";

assert.deepEqual([...LOCALE_IDS], ["zh", "en", "ja", "es", "fr", "de", "pt", "ru"]);
assert.equal(BASE_LOCALE, "en");
assert.equal(isLocaleId("zh"), true);
assert.equal(isLocaleId("zh-CN"), false, "a regional document tag is not a separate dictionary");
assert.equal(isLocaleId("en"), true, "en is a known id even though it is the unprefixed base");

// All seven non-English paths use their locale id.
assert.deepEqual(prefixFor("zh"), "/zh");
for (const locale of LOCALE_IDS.filter(id => id !== "zh" && id !== "en")) assert.equal(prefixFor(locale), `/${locale}`);
assert.equal(prefixFor("en"), "");
assert.equal(localeForPathSegment("zh"), "zh");
assert.equal(localeForPathSegment("ja"), "ja");
assert.equal(localeForPathSegment("zh-CN"), undefined, "the regional alias must first be canonicalized");
assert.equal(localeForPathSegment("en"), "en");
assert.equal(localeForPathSegment("xx"), undefined);

assert.equal(WORKBENCH_PATH, "/app");
for (const locale of LOCALE_IDS) {
  const path = localizePath(WORKBENCH_PATH, locale);
  assert.equal(workbenchLocale(path), locale);
  assert.equal(workbenchLocale(localizePath("/", locale)), null);
  assert.equal(workbenchLocale(path + "/session/1"), null);
  assert.equal(workbenchLocale(path + "/workspace/w1"), null);
  assert.equal(workbenchLocale(path + "/"), null, "only the canonical address selects workbench presentation");
}
for (const path of ["/en/app", "/unknown/app", "/application", "/ZH-CN/app", "/app/anything"]) assert.equal(workbenchLocale(path), null, path);

// The seven path forms from the task card. Functions take pathname only, so the
// URL-level forms (with query/hash) are exercised through `new URL` below.
const cases: Array<[string, { locale: string; path: string; prefixed: boolean; needsLocaleRedirect: boolean; canonicalPath: string }]> = [
  ["/", { locale: "en", path: "/", prefixed: false, needsLocaleRedirect: false, canonicalPath: "/" }],
  ["/zh", { locale: "zh", path: "/", prefixed: true, needsLocaleRedirect: false, canonicalPath: "/zh" }],
  ["/zh/", { locale: "zh", path: "/", prefixed: true, needsLocaleRedirect: false, canonicalPath: "/zh" }],
  ["/en/x", { locale: "en", path: "/x", prefixed: true, needsLocaleRedirect: true, canonicalPath: "/x" }],
  ["/xx", { locale: "en", path: "/xx", prefixed: false, needsLocaleRedirect: false, canonicalPath: "/xx" }],
  ["/zh/app/session/abc", { locale: "zh", path: "/app/session/abc", prefixed: true, needsLocaleRedirect: false, canonicalPath: "/zh/app/session/abc" }],
];
for (const [input, expected] of cases) assert.deepEqual(splitLocalePath(input), expected, `split ${input}`);

// A pathname contract, not a URL: query/hash would be silently dropped, so they throw.
for (const input of ["/zh?a=1", "/zh/app/session/abc#top", "/?x=1"]) {
  assert.throws(() => splitLocalePath(input), TypeError, `query/hash rejected: ${input}`);
}

// Prefix resolves only at the outermost segment.
assert.deepEqual(splitLocalePath("/app/session/zh/abc"), { locale: "en", path: "/app/session/zh/abc", prefixed: false, needsLocaleRedirect: false, canonicalPath: "/app/session/zh/abc" });
assert.deepEqual(splitLocalePath("/zh/app/workspace/w1"), { locale: "zh", path: "/app/workspace/w1", prefixed: true, needsLocaleRedirect: false, canonicalPath: "/zh/app/workspace/w1" });

// A case variant is not a prefix until it is canonicalized.
for (const variant of ["/ZH-CN/x", "/Zh-cn", "/zh-cn/x", "/Zh/x", "/JA/x", "/EN/x"]) {
  assert.equal(splitLocalePath(variant).prefixed, false, `case variant stays inert: ${variant}`);
}
assert.equal(canonicalizeLocalePath("/zh-CN"), "/zh");
assert.equal(canonicalizeLocalePath("/Zh/x"), "/zh/x");
assert.equal(canonicalizeLocalePath("/ZH-CN/x"), "/zh/x");
assert.equal(canonicalizeLocalePath("/Zh-cn"), "/zh");
assert.equal(canonicalizeLocalePath("/zh-cn/x"), "/zh/x");
assert.equal(canonicalizeLocalePath("/JA/x"), "/ja/x");
assert.equal(canonicalizeLocalePath("/EN/x"), "/x", "a case variant of the base spelling collapses to the bare path");
assert.equal(canonicalizeLocalePath("/EN"), "/");
for (const canonical of ["/zh/x", "/zh", "/ja/x", "/x", "/", "/app/session/zh/x", "/zh-extra/x"]) {
  assert.equal(canonicalizeLocalePath(canonical), canonical, `already canonical or inert: ${canonical}`);
}

// Assets, API and metadata endpoints never participate in prefix parsing.
for (const path of ["/api/session-host", "/assets/index.js", "/plugins/events", "/sitemap.xml", "/robots.txt"]) {
  assert.deepEqual(splitLocalePath(path), { locale: "en", path, prefixed: false, needsLocaleRedirect: false, canonicalPath: path }, path);
}
// …and the exclusion respects segment boundaries: a longer name is not excluded.
for (const path of ["/plugins/eventsfoo", "/sitemap.xmlfoo", "/assetsfoo", "/apifoo"]) {
  assert.deepEqual(splitLocalePath(path), { locale: "en", path, prefixed: false, needsLocaleRedirect: false, canonicalPath: path }, path);
}
assert.equal(splitLocalePath("/plugins/events/retry").locale, "en");
assert.equal(splitLocalePath("/api/zh/session").locale, "en");

// The initial document and search alternates both use the active locale id.
assert.equal(documentLanguageFor("zh"), "zh");
assert.equal(hreflangFor("zh"), "zh");
for (const locale of LOCALE_IDS.filter(id => id !== "zh")) assert.equal(hreflangFor(locale), locale, locale);

// Prefix helpers agree with each other and with localization.
for (const locale of LOCALE_IDS) {
  const prefix = prefixFor(locale);
  assert.equal(localizePath("/", locale), locale === "en" ? "/" : prefix);
  assert.equal(localizePath("/app/session/abc", locale), `${prefix}/app/session/abc`);
  if (locale === "en") {
    assert.equal(splitLocalePath(localizePath("/app/session/abc", locale)).locale, "en");
    continue;
  }
  const roundTrip = splitLocalePath(localizePath("/app/session/abc", locale));
  assert.equal(roundTrip.locale, locale, `round-trip ${locale}`);
  assert.equal(roundTrip.path, "/app/session/abc");
  assert.equal(roundTrip.canonicalPath, localizePath("/app/session/abc", locale), `canonicalPath ${locale}`);
}
assert.equal(localizePath("relative/path", "ja"), "/ja/relative/path");
assert.equal(localizePath("/app/session/abc", "zh"), "/zh/app/session/abc");
assert.equal(isLocalePrefix("zh"), true);
assert.equal(isLocalePrefix("zh-CN"), false);
assert.equal(isLocalePrefix("ja"), true);
assert.equal(isLocalePrefix("en"), true, "the explicit base spelling parses before its 301");
assert.equal(isLocalePrefix(undefined), false);

// URL-level forms: pathname excludes query/hash, and the round-trip preserves
// them while canonicalizing the trailing slash.
for (const raw of ["https://app.test/zh?a=1#b", "https://app.test/zh/?a=1", "https://app.test/app/session/zh?a=1"]) {
  const url = new URL(raw);
  const split = splitLocalePath(url.pathname);
  const expected = raw.replace(/^https:\/\/app\.test/u, "").replace(/^\/zh\/(?=[?#]|$)/u, "/zh");
  assert.equal(localizePath(split.path, split.locale) + url.search + url.hash, expected, raw);
}
console.log("locale path: /zh canonical prefix, bare-id siblings, canonicalPath, case-canonicalizing 301, BCP-47 hreflang and round-trips passed");

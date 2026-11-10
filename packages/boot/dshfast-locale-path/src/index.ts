/**
 * Single source of truth for public URL language prefixes.
 *
 * Non-English routes use their official locale id. English is unprefixed.
 * The regional Chinese spelling is a redirect alias for existing links.
 * Search alternates, served documents and the active client use the published locale id.
 *
 * Production code must not hand-write either the path prefix or the language
 * tag; the `check:locale-path` guard fails on a second copy.
 */

/** Official DSH locale ids, in dictionary order. */
export const LOCALE_IDS = ["zh", "en", "ja", "es", "fr", "de", "pt", "ru"] as const;
export type LocaleId = typeof LOCALE_IDS[number];

/** The unprefixed locale. */
export const BASE_LOCALE: LocaleId = "en";

/** Guest-accessible, unlisted entry to the official workbench. */
export const WORKBENCH_PATH = "/app";

/** Path prefix per locale: English has no prefix. */
export const LOCALE_PREFIXES: Readonly<Record<LocaleId, string>> = Object.freeze({
  zh: "/zh", en: "", ja: "/ja", es: "/es", fr: "/fr", de: "/de", pt: "/pt", ru: "/ru",
});

const LOCALE_SET = new Set<string>(LOCALE_IDS);

/**
 * Path shapes that never carry a language prefix: directory roots match only
 * `root` or `root/…` (so `/plugins/eventsfoo` is not excluded by accident), and
 * metadata endpoints match exactly.
 */
const UNPREFIXED_DIRECTORIES = ["/assets", "/api", "/plugins/events"] as const;
const UNPREFIXED_EXACT = ["/sitemap.xml", "/robots.txt"] as const;

const isUnprefixedPath = (raw: string): boolean =>
  UNPREFIXED_DIRECTORIES.some(root => raw === root || raw.startsWith(`${root}/`))
  || UNPREFIXED_EXACT.some(root => raw === root);

/** Narrow an arbitrary string to a known official locale id. */
export function isLocaleId(value: unknown): value is LocaleId {
  return typeof value === "string" && LOCALE_SET.has(value);
}

/** Path prefix for a locale (English is the empty string). */
export function prefixFor(locale: LocaleId): string {
  return LOCALE_PREFIXES[locale];
}

/** Search alternates identify the published language without a regional target. */
export function hreflangFor(locale: LocaleId): string {
  return locale;
}

/** Use the same language id for the served document and the active client. */
export function documentLanguageFor(locale: LocaleId): string {
  return locale;
}

/** Resolve a canonical language segment, including explicit English. */
export function localeForPathSegment(segment: string | undefined): LocaleId | undefined {
  return isLocaleId(segment) ? segment : undefined;
}

/** Whether a raw first segment is a canonical locale id. */
export function isLocalePrefix(segment: string | undefined): boolean {
  return localeForPathSegment(segment) !== undefined;
}

export interface LocalePath {
  /** Locale selected by the outermost prefix; base locale when there is none. */
  readonly locale: LocaleId;
  /** Path with the locale prefix removed (always starts with "/"). */
  readonly path: string;
  /** Whether a known locale prefix was present. */
  readonly prefixed: boolean;
  /** True for `/en/*`: callers should 301 to {@link canonicalPath}. */
  readonly needsLocaleRedirect: boolean;
  /**
   * The resolved address in canonical spelling, including the locale prefix
   * (`/zh/app/session/1`, bare for English). Callers build 301 targets from this
   * value instead of joining prefix and path themselves.
   */
  readonly canonicalPath: string;
}

/** Split `/[segment][rest]` from a normalized pathname. */
function splitSegment(raw: string): { segment: string; rest: string } | undefined {
  const match = /^\/([^/]+)(.*)$/u.exec(raw);
  return match === null ? undefined : { segment: match[1], rest: match[2] };
}

/**
 * Split an outermost locale prefix from a pathname. Prefixes only resolve at the
 * outermost segment, so `/zh/app/session/:id` is localized and `/app/session/zh/:id`
 * is not. Only the canonical segment spelling resolves; a case variant must be
 * canonicalized first ({@link canonicalizeLocalePath}) and 301'd by the caller.
 *
 * Takes a pathname only (`url.pathname`): passing a full URL would silently drop
 * its query and hash, so that is a programming error, not an accepted input.
 */
export function splitLocalePath(pathname: string): LocalePath {
  if (pathname.includes("?") || pathname.includes("#")) {
    throw new TypeError("splitLocalePath() takes a pathname only (no query or hash); pass url.pathname");
  }
  const raw = pathname === "" ? "/" : pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (isUnprefixedPath(raw)) {
    return { locale: BASE_LOCALE, path: raw, prefixed: false, needsLocaleRedirect: false, canonicalPath: raw };
  }
  const parts = splitSegment(raw);
  const locale = parts === undefined ? undefined : localeForPathSegment(parts.segment);
  if (parts === undefined || locale === undefined) {
    return { locale: BASE_LOCALE, path: raw, prefixed: false, needsLocaleRedirect: false, canonicalPath: raw };
  }
  const rest = parts.rest === "" || parts.rest === "/" ? "/" : parts.rest;
  const path = rest.startsWith("/") ? rest : `/${rest}`;
  const canonicalPath = localizePath(path, locale);
  // `/en/...` is the explicit base-locale spelling: 301 to the bare path.
  return {
    locale, path, prefixed: true, canonicalPath,
    needsLocaleRedirect: locale === BASE_LOCALE,
  };
}

/**
 * Canonical pathname for a case variant or the regional Chinese alias.
 *
 * `/ZH-CN/x` → `/zh/x`, `/Ja/x` → `/ja/x`, `/EN/x` → `/x`. A pathname that
 * already uses a canonical segment, has no locale segment, or is outside the
 * prefix surface is returned unchanged. Callers 301 when the value differs,
 * preserving the query string.
 */
export function canonicalizeLocalePath(pathname: string): string {
  const raw = pathname === "" ? "/" : pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (raw === WORKBENCH_PATH + "/") return WORKBENCH_PATH;
  if (isUnprefixedPath(raw)) return raw;
  const parts = splitSegment(raw);
  if (parts === undefined) return raw;
  const segment = parts.segment.toLowerCase();
  const locale = localeForPathSegment(segment === "zh-cn" ? "zh" : segment);
  if (locale !== undefined && parts.rest === WORKBENCH_PATH + "/") return localizePath(WORKBENCH_PATH, locale);
  if (locale === undefined || locale === parts.segment) return raw;
  const rest = parts.rest === "" || parts.rest === "/" ? "/" : parts.rest;
  return localizePath(rest.startsWith("/") ? rest : `/${rest}`, locale);
}

/** Match only the canonical workbench entry, never its private workspace or session children. */
export function workbenchLocale(pathname: string): LocaleId | null {
  const { path, locale, canonicalPath } = splitLocalePath(pathname);
  return path === WORKBENCH_PATH && pathname === canonicalPath ? locale : null;
}

/** Add the locale prefix to an absolute path (`localizePath("/", "zh")` → `/zh`). */
export function localizePath(path: string, locale: LocaleId): string {
  const normalized = path === "" ? "/" : path.startsWith("/") ? path : `/${path}`;
  const prefix = LOCALE_PREFIXES[locale];
  if (prefix === "") return normalized;
  if (normalized === "/") return prefix;
  return `${prefix}${normalized}`;
}

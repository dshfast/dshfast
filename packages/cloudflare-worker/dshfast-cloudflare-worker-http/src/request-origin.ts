/** Normalize the public request origin seen by a Cloudflare Worker. */
export function resolveRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export function resolveRequestAuthority(request: Request): string {
  const hostHeader = request.headers.get("host")?.trim();
  if (hostHeader && hostHeader.length > 0) return hostHeader;
  return new URL(request.url).host;
}

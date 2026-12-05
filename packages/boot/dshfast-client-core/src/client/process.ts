interface BrowserProcess {
  env?: Record<string, unknown>;
  pid?: number;
  execArgv?: string[];
  versions?: Record<string, string>;
}

/** Supply the inert Host fields the official Loader probes, plus the logical
 * web directory-picker backend advertisement consumed by directory-picker-auto. */
export function ensureBrowserProcess(scope: {
  process?: BrowserProcess;
  __DSH_DIRECTORY_PICKER_BACKEND__?: { readonly kind: string };
}): void {
  const current = scope.process;
  scope.process = {
    ...current,
    env: current?.env ?? {},
    pid: current?.pid ?? 0,
    execArgv: current?.execArgv ?? [],
    versions: { ...current?.versions, node: current?.versions?.node ?? "0.0.0" },
  };
  scope.__DSH_DIRECTORY_PICKER_BACKEND__ ??= { kind: "browse" };
}

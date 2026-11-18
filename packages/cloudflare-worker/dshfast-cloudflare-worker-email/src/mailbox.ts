const ADDRESS = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/u;
export function isEmailAddress(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && ADDRESS.test(value)
    && !value.includes("..") && !value.startsWith(".") && !value.split("@")[0]!.endsWith(".");
}
export function senderMailbox(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 320 || /[\u0000-\u001f\u007f]/u.test(value)) return undefined;
  if (isEmailAddress(value)) return value;
  const named = /^([^<>"\\,;]+) <([^<>]+)>$/u.exec(value);
  return named && named[1]!.trim() && isEmailAddress(named[2]) ? named[2] : undefined;
}

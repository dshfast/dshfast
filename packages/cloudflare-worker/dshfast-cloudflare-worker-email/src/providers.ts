import type { EmailConfig, EmailMessage } from "./types.ts";

export type ProviderOutcome = "accepted" | "unknown";

/** A message ID proves acceptance. An ambiguous attempt must not be sent again. */
export async function sendProvider(config: EmailConfig, message: EmailMessage): Promise<ProviderOutcome> {
  try {
    const named = /^(.+) <([^<>]+)>$/u.exec(message.from);
    const from = named ? { name: named[1]!.trim(), email: named[2]! } : message.from;
    const result = await config.sender.send({ ...message, from });
    return typeof result?.messageId === "string" && result.messageId.trim() !== "" ? "accepted" : "unknown";
  } catch {
    return "unknown";
  }
}

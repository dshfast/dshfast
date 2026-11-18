/** Deployment-specific feedback availability for the official account menu. */
const unavailable: Record<string, string> = {
  en: "Support is unavailable on this site.",
  zh: "此站点暂时无法接收反馈。",
  ja: "このサイトでは現在サポートを利用できません。",
  es: "El soporte no está disponible en este sitio.",
  fr: "L’assistance est indisponible sur ce site.",
  de: "Der Support ist auf dieser Website nicht verfügbar.",
  ru: "Поддержка на этом сайте недоступна.",
  pt: "O suporte não está disponível neste site.",
}

export function supportUnavailable(locale: string): string {
  return unavailable[locale.split('-')[0]!] ?? unavailable.en!
}

export async function contactAvailable(signal: AbortSignal): Promise<boolean> {
  const response = await fetch('/api/saas/contact/status', { credentials: 'same-origin', redirect: 'error', signal })
  if (!response.ok) return false
  const status: unknown = await response.json()
  return typeof status === 'object' && status !== null
    && 'enabled' in status && status.enabled === true && 'ready' in status && status.ready === true
}

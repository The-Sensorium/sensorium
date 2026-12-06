const webUrl = process.env.EXPO_PUBLIC_WEB_URL as string | undefined

export function captchaChallengeUrl(): string | null {
  const base = (webUrl ?? '').trim().replace(/\/+$/, '')
  if (!base) return null
  try {
    const parsed = new URL(base)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return `${parsed.origin}/auth/mobile-challenge`
  } catch {
    return null
  }
}

export function captchaBypassAllowed(): boolean {
  return __DEV__
}

export function parseChallengeToken(data: string): string | null {
  try {
    const message = JSON.parse(data) as { type?: unknown; token?: unknown }
    if (
      message.type === 'turnstile-token' &&
      typeof message.token === 'string' &&
      message.token
    ) {
      return message.token
    }
  } catch {
    // Ignore non-JSON messages from the page.
  }
  return null
}

export function isAllowedChallengeNavigation(url: string, allowedOrigin: string): boolean {
  try {
    return new URL(url).origin === allowedOrigin
  } catch {
    return false
  }
}

export function isSafeExternalUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

/** react-native-webview checks originWhitelist before onShouldStartLoadWithRequest
 * and hands any URL that misses it to Linking.openURL, so custom schemes such
 * as sensorium:// or intent:// would open another app without reaching
 * challengeLoadDecision. Its default also rejects the about:srcdoc frame
 * Turnstile renders on iOS. Matching everything sends every request to
 * challengeLoadDecision, which decides each load. */
export const CHALLENGE_ORIGIN_WHITELIST = ['*']

export type ChallengeLoadDecision = 'load' | 'open-external' | 'block'

const FRAME_PROTOCOLS = new Set(['http:', 'https:', 'about:'])

function isLoadableFrameUrl(url: string): boolean {
  try {
    return FRAME_PROTOCOLS.has(new URL(url).protocol)
  } catch {
    return false
  }
}

/** Decides a WebView load request in the challenge sheet. On iOS,
 * react-native-webview also routes iframe loads through
 * onShouldStartLoadWithRequest (isTopFrame false), and Turnstile renders in a
 * challenges.cloudflare.com iframe, so only top-level navigations are pinned
 * to the challenge origin. Frames inside the challenge page load web and
 * about: pages only. */
export function challengeLoadDecision(
  request: { url: string; isTopFrame?: boolean },
  allowedOrigin: string | null,
): ChallengeLoadDecision {
  if (!allowedOrigin) return 'block'
  if (request.isTopFrame === false) return isLoadableFrameUrl(request.url) ? 'load' : 'block'
  if (isAllowedChallengeNavigation(request.url, allowedOrigin)) return 'load'
  return isSafeExternalUrl(request.url) ? 'open-external' : 'block'
}

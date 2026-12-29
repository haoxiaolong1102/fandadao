export const official = 'https://heliuai.com/fandadao/'
export const nativeLocal =
  location.hostname === 'appassets.androidplatform.net' || location.protocol === 'fdd-app:'
export const deviceOnly = nativeLocal || new URLSearchParams(location.search).get('offline') === '1'
export const currentRoot = new URL('./', location.href).href
export const localLink = currentRoot + '?offline=1'
export const cloudOnly = location.hostname === 'heliuai.com' || location.pathname.startsWith('/fandadao/')
const invitationKey = 'fdd.invite'
export function invitationCode() {
  if (deviceOnly) return null
  const linkCode =
    new URLSearchParams(location.hash.slice(1)).get('join') ||
    new URLSearchParams(location.search).get('join')
  if (linkCode || !cloudOnly) return linkCode
  try {
    const saved = JSON.parse(sessionStorage.getItem(invitationKey) ?? 'null')
    if (saved && saved.expires > Date.now() && /^[a-zA-Z0-9_-]{24}$/.test(saved.code))
      return saved.code as string
  } catch {
    /* Users can disable session storage. */
  }
  return null
}
export function forgetInvitation() {
  try {
    sessionStorage.removeItem(invitationKey)
  } catch {
    /* storage disabled */
  }
}
export function signIn(invite?: string | null) {
  if (invite && /^[a-zA-Z0-9_-]{24}$/.test(invite)) {
    try {
      sessionStorage.setItem(
        invitationKey,
        JSON.stringify({ code: invite, expires: Date.now() + 30 * 60_000 }),
      )
    } catch {
      return '/join?next=' + encodeURIComponent('/fandadao/?join=' + invite)
    }
  }
  return '/join?next=' + encodeURIComponent('/fandadao/')
}
export const appleMobile =
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone

export function registerOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext || nativeLocal)
    return
  void navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {})
}
interface InstallRequest extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let pending: InstallRequest | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  pending = e as InstallRequest
  e.preventDefault()
})
export function promptAvailable() {
  return !!pending
}
export async function install() {
  const request = pending
  if (!request) return
  pending = undefined
  await request.prompt()
  return (await request.userChoice).outcome
}

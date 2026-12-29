import { interpretFix, type PositionSample } from '../shared/fix'
import { nativeLocal } from './platform'
type NativePosition = {
  postMessage: (message: { task: 'locate' }) => Promise<PositionSample & { error?: number }>
}
declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        position?: NativePosition
        openOnline?: { postMessage: (data: string) => Promise<boolean> }
      }
    }
  }
}
function issue(code: number) {
  return new Error(
    code === 1
      ? nativeLocal || window.webkit?.messageHandlers?.position
        ? '未获得定位权限。可在系统设置中为饭搭岛开启定位，或手动选点。'
        : '未获得定位权限。可在浏览器的网站设置中允许定位，或手动选点。'
      : code === 3
        ? '定位超时，请到开阔处重试或手动选点。'
        : '定位暂时不可用，请检查系统定位开关或手动选点。',
  )
}
// No background permission or polling. The UI must discard replies after a manual choice.
export async function positionFor(city: string) {
  const native =
    ((nativeLocal && location.protocol === 'fdd-app:') || location.hostname === '127.0.0.1') &&
    window.webkit?.messageHandlers?.position
  if (!native && !window.isSecureContext)
    throw Error('手机定位需要 HTTPS 连接。可以搜索附近地标，或直接在图上选点。')
  if (!native && !navigator.geolocation) throw Error('当前浏览器不支持定位，请手动选点。')
  let timer = 0
  try {
    const point = await new Promise<PositionSample>((resolve, reject) => {
      // The OS permission sheet can stay open while the person reads it.
      // Let the platform time out its location attempt after permission is resolved.
      // This longer watchdog is only for a stalled WebView or bridge.
      timer = window.setTimeout(() => reject(issue(3)), 150000)
      if (native) {
        void native.postMessage({ task: 'locate' }).then(
          (sample) => (sample.error ? reject(issue(sample.error)) : resolve(sample)),
          () => reject(issue(2)),
        )
        return
      }
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const { longitude, latitude, accuracy } = p.coords
          resolve({ longitude, latitude, accuracy, time: p.timestamp })
        },
        (e) => reject(issue(e.code)),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
      )
    })
    return interpretFix(city, point)
  } catch (e) {
    if (e instanceof DOMException) throw issue(e.name === 'NotAllowedError' ? 1 : 2)
    throw e
  } finally {
    window.clearTimeout(timer)
  }
}

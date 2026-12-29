import { money, type Preferences } from '../../shared/domain'

type Details = Pick<Preferences, 'city' | 'date' | 'time' | 'title' | 'low' | 'high'> & {
  venue?: string
  access: string
}

async function image(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

// Draw the same QR as the dialog, at a full number of pixels per module.
function sharpCode(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const modules = svg.viewBox.baseVal.width
  const size = Math.max(1, Math.floor(306 / modules)) * modules
  clone.setAttribute('width', String(size))
  clone.setAttribute('height', String(size))
  return image(
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone)),
  )
}

export async function makeInviteCard(details: Details, qr: SVGSVGElement) {
  const [logo, scene, code] = await Promise.all([
    image('./brand/logo.svg'),
    image('./images/daonight.webp'),
    sharpCode(qr),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')!
  const ink = '#0b0e14'
  const lime = '#dcfa75'
  const white = '#f6f8fb'
  const muted = '#bcc7db'
  const family = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
  const type = (weight: number, size: number) => {
    ctx.font = weight + ' ' + size + 'px ' + family
  }
  const label = (s: string, x: number, y: number, fill = white, align: CanvasTextAlign = 'left') => {
    ctx.fillStyle = fill
    ctx.textAlign = align
    ctx.fillText(s, x, y)
  }
  const fit = (s: string, width: number, weight: number, size: number, min = 28) => {
    type(weight, size)
    while (size > min && ctx.measureText(s).width > width) type(weight, --size)
  }
  const lines = (value: string, width: number) => {
    const strings: string[] = []
    let row = ''
    for (const char of value) {
      if (row && ctx.measureText(row + char).width > width) {
        strings.push(row)
        row = ''
      }
      row += char
    }
    strings.push(row)
    return strings
  }

  ctx.fillStyle = ink
  ctx.fillRect(0, 0, 1080, 1350)
  const sceneHeight = 590
  const sceneWidth = Math.round((scene.naturalWidth * sceneHeight) / scene.naturalHeight)
  ctx.drawImage(scene, 1080 - sceneWidth, 111, sceneWidth, sceneHeight)
  const fade = ctx.createLinearGradient(0, 111, 0, 701)
  fade.addColorStop(0, ink)
  fade.addColorStop(0.23, '#0b0e1400')
  fade.addColorStop(0.72, '#0b0e1400')
  fade.addColorStop(1, ink)
  ctx.fillStyle = fade
  ctx.fillRect(0, 111, 1080, 591)
  ctx.drawImage(logo, 64, 48, 274, 90)
  type(600, 36)
  label('饭 局 邀 请', 1016, 105, lime, 'right')

  // The printed date is absolute so a saved card still makes sense tomorrow.
  const [, month, day] = details.date.split('-')
  const weekday = '日一二三四五六'[new Date(details.date + 'T12:00:00Z').getUTCDay()]
  const when = Number(month) + ' 月 ' + Number(day) + ' 日  周' + weekday + '  ' + details.time
  const budget = (details.low || details.high ? '人均 ' : '') + money(details.low, details.high)
  const sub = [details.city, when, budget].join('   ·   ')
  let size = 88
  type(750, size)
  if (ctx.measureText(details.title).width > 955) {
    size = 66
    type(750, size)
    while (size > 48 && lines(details.title, 955).length > 2) type(750, --size)
  }
  const rows = lines(details.title, 955)
  rows.forEach((s, i) => label(s, 540, rows.length === 1 ? 765 : 714 + i * (size + 8), white, 'center'))
  fit(sub, 954, 500, 38)
  label(sub, 540, 858, muted, 'center')
  ctx.fillStyle = '#374254'
  ctx.fillRect(64, 913, 952, 2)
  type(700, 56)
  label('扫码加入饭局', 64, 1045, lime)
  if (details.venue) {
    const venue = Array.from(details.venue)
    const name = venue.length > 26 ? venue.slice(0, 25).join('') + '…' : details.venue
    type(600, 36)
    lines(name, 540)
      .slice(0, 2)
      .forEach((s, i) => label(s, 64, 1120 + i * 56))
  } else {
    type(500, 37)
    label('选好出发点，和朋友一起', 64, 1120)
    label('投票决定去哪儿吃。', 64, 1178)
  }
  type(500, 30)
  label(details.access, 64, 1265, muted)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(666, 955, 350, 350, 26)
  ctx.fill()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(code, Math.round(841 - code.width / 2), Math.round(1130 - code.height / 2))
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('图片生成失败'))), 'image/png'),
  )
  return new File([png], '饭搭岛-' + details.date + '-饭局邀请.png', { type: 'image/png' })
}

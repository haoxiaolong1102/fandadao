// NSIS uses 24-bit bottom-up DIBs. Render the product's existing wordmark and art
// at two times the dialog size so the same asset works on high-DPI displays.
import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync } from 'node:fs'
const image = readFileSync('platform/art/river.png').toString('base64')
const logo = readFileSync('platform/art/wordmark.svg', 'utf8').replace(
  'width="292" height="96"',
  'x="26" y="41" width="132" height="43.4"',
)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="368" height="672" viewBox="0 0 184 336">
<defs>
<linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
<stop offset=".29" stop-color="#0a0f1b"/><stop offset=".47" stop-color="#0a0f1b" stop-opacity=".02"/>
<stop offset=".85" stop-color="#0a0f1b" stop-opacity="0"/><stop offset="1" stop-color="#0a0f1b"/>
</linearGradient>
</defs>
<rect width="184" height="336" fill="#0a0f1b"/>
<image x="-397" y="104" width="654" height="218" xlink:href="data:image/png;base64,${image}"/>
<rect width="184" height="336" fill="url(#fade)"/>
${logo}
<g fill="#bcaafb"><path d="M20 115h3v-3h2v3h3v2h-3v3h-2v-3h-3z"/><path d="M100 19h2v2h-2zM142 108h2v2h-2zM61 131h2v2h-2z"/></g>
<path fill="#dcfa75" d="M159 24h2v2h-2zM61 101h2v2h-2zM119 126h2v2h-2z"/>
</svg>`
const rendered = new Resvg(svg, { font: { loadSystemFonts: false } }).render()
const { width, height, pixels } = rendered,
  stride = (width * 3 + 3) & ~3
const output = Buffer.alloc(54 + height * stride)
output.write('BM')
for (const [at, v] of [
  [2, output.length],
  [10, 54],
  [14, 40],
  [18, width],
  [22, height],
  [34, height * stride],
])
  output.writeUInt32LE(v, at)
output.writeUInt16LE(1, 26)
output.writeUInt16LE(24, 28)
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    const at = 4 * (y * width + x),
      rgb = 54 + (height - 1 - y) * stride + x * 3
    output[rgb] = pixels[at + 2]
    output[rgb + 1] = pixels[at + 1]
    output[rgb + 2] = pixels[at]
  }
writeFileSync(process.argv[2], output)
if (process.argv[3]) writeFileSync(process.argv[3], rendered.asPng())

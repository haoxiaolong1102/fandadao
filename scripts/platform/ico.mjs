import { readFileSync, writeFileSync } from 'node:fs'
const sizes = [16, 32, 48, 64, 128, 256]
const images = sizes.map((n) => readFileSync('platform/art/icons/I13-' + n + '.png'))
const header = Buffer.alloc(6 + 16 * sizes.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let cursor = header.length
for (const [index, png] of images.entries()) {
  const n = sizes[index],
    p = 6 + 16 * index
  if (png.readUInt32BE(16) !== n || png.readUInt32BE(20) !== n) throw Error('invalid PNG icon: ' + n)
  header.writeUInt8(n % 256, p)
  header.writeUInt8(n % 256, p + 1)
  header.writeUInt16LE(1, p + 4)
  header.writeUInt16LE(32, p + 6)
  header.writeUInt32LE(png.length, p + 8)
  header.writeUInt32LE(cursor, p + 12)
  cursor += png.length
}
writeFileSync(process.argv[2], Buffer.concat([header, ...images]))

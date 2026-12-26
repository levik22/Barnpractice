import fs from 'node:fs'
import clip from 'polygon-clipping'
const root = process.argv[2] || '/private/tmp/barnaul-vector'
fs.mkdirSync(root, { recursive: true })
const boundary = JSON.parse(fs.readFileSync(new URL('./boundary.json', import.meta.url)))[0]
if (boundary.osm_id !== 1550512) throw Error('Expected Barnaul city boundary')
const outline = boundary.geojson.coordinates[0].map(([lon, lat]) => [
  Math.round((((lon + 180) / 360) * 16384 - 12004) * 1458),
  Math.round(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 8192 - 5310) * 1458),
])
const tiles = []
const xs = outline.map((p) => p[0]),
  ys = outline.map((p) => p[1])
const bounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
for (let i = Math.floor(bounds[0] / 1458); i <= Math.floor(bounds[2] / 1458); i++) {
  for (let j = Math.floor(bounds[1] / 1458); j <= Math.floor(bounds[3] / 1458); j++) {
    const x = i * 1458,
      y = j * 1458
    if (
      clip.intersection(
        [outline],
        [
          [
            [x, y],
            [x + 1458, y],
            [x + 1458, y + 1458],
            [x, y + 1458],
            [x, y],
          ],
        ],
      ).length
    )
      tiles.push([i, j])
  }
}
console.log(tiles.length, bounds)
fs.writeFileSync(root + '/extent.json', JSON.stringify({ tiles, bounds, outline }))
fs.writeFileSync(
  root + '/requests.txt',
  tiles.map(([i, j]) => [12004 + i, 5310 + j].join(' ')).join('\n') + '\n',
)

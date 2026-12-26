import fs from 'node:fs'
import { features } from './tiles.mjs'
import clip from 'polygon-clipping'
const root = process.argv[2] || '/private/tmp/barnaul-vector'
const { tiles, bounds, outline } = JSON.parse(fs.readFileSync(root + '/extent.json'))
const span = 1458
const data = new Map(),
  streets = new Map()
function inside(ring, x, y) {
  let flag = false
  for (let k = 0, last = ring.length - 1; k < ring.length; last = k++) {
    const [u, v] = ring[k],
      [a, b] = ring[last]
    if (v > y !== b > y && x < ((a - u) * (y - v)) / (b - v) + u) flag = !flag
  }
  return flag
}
for (const [i, j] of tiles) {
  const x = i * span,
    z = j * span
  const box = [
    [x, z],
    [x + span, z],
    [x + span, z + span],
    [x, z + span],
    [x, z],
  ]
  const limit = clip.intersection([outline], [box]).map((poly) => poly[0])
  data.set(i + ',' + j, { i, j, x, z, limit, b: [], g: [], r: [] })
}
for (const [k, p, rings, id, i, j, type] of features()) {
  const tile = data.get(i + ',' + j)
  const { x, z, limit } = tile
  const c = p.class
  if (k === 'transportation_name' && p.name && p.name.length < 52) {
    let a = streets.get(p.name) || []
    for (const path of rings) {
      for (let n = 1; n < path.length; n++) {
        const [u, v] = path[n - 1],
          [s, t] = path[n]
        const len = Math.hypot(s - u, t - v),
          X = Math.round((s + u) / 2),
          Z = Math.round((t + v) / 2)
        if (
          len < 18 ||
          X < x ||
          X >= x + span ||
          Z < z ||
          Z >= z + span ||
          !limit.some((r) => inside(r, X, Z))
        )
          continue
        a.push([X, Z, Math.round(Math.atan2(t - v, s - u) * 100) / 100, Math.round(len)])
      }
    }
    if (a.length) streets.set(p.name, a)
  }
  if (
    k === 'transportation' &&
    type === 2 &&
    p.brunnel !== 'tunnel' &&
    [
      'primary',
      'secondary',
      'trunk',
      'tertiary',
      'minor',
      'residential',
      'service',
      'track',
      'path',
      'rail',
      'transit',
    ].includes(c)
  ) {
    for (const path of rings) tile.r.push([c, path, p.brunnel === 'bridge' ? 1 : 0])
  }
  if (k === 'building') {
    for (const a of rings) {
      const area = a.slice(1).reduce((sum, [u, v], m) => sum + u * a[m][1] - v * a[m][0], 0)
      if (area >= -12) continue
      const spills = a.some(([u, v]) => u < x || u > x + span || v < z || v > z + span)
      let pieces = [a]
      if (spills) {
        try {
          pieces = clip
            .intersection(
              [a],
              limit.map((r) => [r]),
            )
            .map((v) => v[0].map(([u, v]) => [Math.round(u), Math.round(v)]))
        } catch {
          continue
        }
      } else if (!limit.some((r) => inside(r, ...a[0]))) continue
      for (const line of pieces)
        if (line.length >= 4) tile.b.push([Math.round(p.render_height || 6), line.slice(0, -1)])
    }
  } else if (type === 3 && ['landcover', 'landuse', 'water'].includes(k)) {
    const kind = k === 'water' ? 'water' : c
    if (
      [
        'grass',
        'wood',
        'garden',
        'forest',
        'park',
        'cemetery',
        'industrial',
        'residential',
        'railway',
        'pitch',
        'playground',
        'stadium',
        'commercial',
        'retail',
        'garages',
        'sand',
        'wetland',
        'water',
        'farmland',
        'school',
        'university',
        'hospital',
      ].includes(kind)
    )
      tile.g.push([kind, rings])
  }
}
const labels = []
for (const [name, positions] of [...streets.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ru'))) {
  const good = []
  for (const [x, y, a, len] of positions.sort((p, q) => q[3] - p[3])) {
    if (good.some(([i, j]) => Math.hypot(x - i, y - j) < 600)) continue
    good.push([x, y, a, len])
  }
  labels.push([name, good])
}
const entries = [...data.values()]
fs.writeFileSync(root + '/features.json', JSON.stringify(entries))
fs.mkdirSync('public/city', { recursive: true })
fs.writeFileSync(
  'public/city/index.json',
  JSON.stringify({ tiles, bounds, outline, labels, blocks: entries.map((e) => e.b) }),
)
console.log(
  'Tiles',
  tiles.length,
  'buildings',
  entries.flatMap((t) => t.b).length,
  'streets',
  labels.length,
)

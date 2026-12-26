import fs from 'node:fs'
import clip from 'polygon-clipping'
import { places } from '../src/places.ts'
const file = 'public/city/index.json'
const city = JSON.parse(fs.readFileSync(file))
const special = new Set(places.flatMap((p) => p.keys.map((k) => k.replace('-', ''))))
const corrections = {}
let covered = 0,
  partial = 0
for (const [tile, rows] of city.blocks.entries()) {
  const shapes = rows
    .map(([h, r], i) => {
      const x = r.map((p) => p[0]),
        z = r.map((p) => p[1])
      return {
        i,
        h,
        r,
        custom: special.has(tile + '.' + i),
        l: Math.min(...x),
        t: Math.min(...z),
        a: Math.max(...x),
        b: Math.max(...z),
      }
    })
    .sort((a, b) => a.l - b.l)
  for (let i = 0; i < shapes.length; i++) {
    const p = shapes[i]
    for (let n = i + 1; n < shapes.length && shapes[n].l < p.a; n++) {
      const q = shapes[n]
      if (q.t >= p.b || q.b <= p.t || (p.custom && q.custom)) continue
      const [low, high] = q.custom || (!p.custom && q.h >= p.h) ? [p, q] : [q, p]
      const key = tile + '.' + low.i
      const outline = corrections[key] || [[low.r]]
      if (!outline.length || !clip.intersection(outline, [high.r]).length) continue
      corrections[key] = clip.difference(outline, [high.r])
    }
  }
}
for (const [k, polygons] of Object.entries(corrections)) {
  const parts = polygons
    .map((p) =>
      p
        .map((r) =>
          r
            .slice(0, -1)
            .map((pair) => pair.map((v) => Math.round(v * 1000) / 1000))
            .filter(([x, z], i, a) => x !== a[(i + 1) % a.length][0] || z !== a[(i + 1) % a.length][1]),
        )
        .filter((r) => r.length >= 3),
    )
    .filter((p) => p.length)
  if (parts.length) partial++
  else covered++
  corrections[k] = parts
}
fs.writeFileSync(file, JSON.stringify({ ...city, corrections }))
console.log({ covered, partial })

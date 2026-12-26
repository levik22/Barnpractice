import { Grid } from '../src/traffic.ts'
import fs from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { features } from './tiles.mjs'
import { places } from '../src/places.ts'
const root = process.argv[2] || '/private/tmp/barnaul-vector'
const base = JSON.parse(fs.readFileSync(root + '/features.json'))
const span = 1458,
  round = (n) => Math.round(n * 10) / 10
function convert({ lat, lon }) {
  return [
    round((((lon + 180) / 360) * 16384 - 12004) * span),
    round(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 8192 - 5310) * span),
  ]
}
const input = 'scripts/fixtures.json'
if (process.argv.includes('--refresh')) {
  const { elements } = JSON.parse(fs.readFileSync(root + '/parking-osm.json'))
  const data = { lots: [], seats: [], signals: [], poles: [] }
  for (const a of elements) {
    const tags = a.tags
    if (
      a.type === 'way' &&
      tags.amenity === 'parking' &&
      !['underground', 'multi-storey', 'rooftop'].includes(tags.parking) &&
      a.geometry.length >= 4
    )
      data.lots.push(a.geometry.map(convert))
    if (a.type !== 'node') continue
    if (tags.highway === 'traffic_signals') data.signals.push(convert(a))
    if (tags.amenity === 'bench') data.seats.push(convert(a))
    if (tags.highway === 'street_lamp') data.poles.push(convert(a))
  }
  fs.writeFileSync(input, JSON.stringify(data))
}
const { lots, seats, signals, poles } = JSON.parse(fs.readFileSync(input))
const ways = new Map(),
  parking = new Set()
const widths = {
  primary: 13,
  trunk: 14,
  secondary: 11,
  tertiary: 10,
  minor: 7,
  residential: 7,
  service: 4,
  rail: 3,
  transit: 3,
  path: 1.75,
  track: 3,
}
for (const [k, p, r, id, i, j, t] of features()) {
  if (k === 'poi' && p.subclass === 'parking') parking.add(r[0][0].join(','))
  if (k !== 'transportation' || t !== 2 || !(widths[p.class] >= 7) || p.brunnel === 'tunnel') continue
  const key = i + ',' + j
  if (!ways.has(key)) ways.set(key, [])
  for (let line of r) ways.get(key).push([line, widths[p.class], !!p.oneway, p.brunnel === 'bridge'])
}
const centers = [...parking].map((s) => s.split(',').map(Number))
const malls = places.filter((p) => p.mall)
const totals = { parked: 0, marked: 0, benches: 0, lights: 0, signals: 0, routes: 0 }
const ctx = createCanvas(span, span).getContext('2d')
function inside([x, z], r) {
  let yes = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[j],
      [c, d] = r[i]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes
  }
  return yes
}
const dist = ([a, b], [x, z]) => Math.hypot(a - x, b - z)
const occupied = new Grid()
const obstacles = new Map()
function close(x, z, min, reserve = false) {
  const key = (a, b) => a * 10000 + b
  const i = Math.floor(x / 16),
    j = Math.floor(z / 16)
  if (!reserve) {
    for (let u = i - 1; u <= i + 1; u++)
      for (let v = j - 1; v <= j + 1; v++)
        for (const [a, b, r] of obstacles.get(key(u, v)) || [])
          if ((a - x) ** 2 + (b - z) ** 2 < Math.max(r, min) ** 2) return true
  } else {
    const k = key(i, j)
    if (!obstacles.has(k)) obstacles.set(k, [])
    obstacles.get(k).push([x, z, min])
  }
  return false
}
function line(r, w, c, fill = false) {
  if (!r.length) return
  ctx.beginPath()
  ctx.moveTo(...r[0])
  for (let i = 1; i < r.length; i++) ctx.lineTo(...r[i])
  ctx.fillStyle = ctx.strokeStyle = c
  if (fill) ctx.fill()
  if (w) {
    ctx.lineWidth = w
    ctx.stroke()
  }
}
const drawings = new Map()
for (const t of base) {
  const file = 'public/city/' + t.i + '_' + t.j + '.json'
  const current = JSON.parse(fs.readFileSync(file))
  drawings.set(t.i + ',' + t.j, {
    file,
    current,
    street: { parked: [], benches: [], lights: [], signals: [], lanes: [] },
  })
}
for (const { x, z, i, j, g, b, r, limit } of base) {
  const key = i + ',' + j
  const { file, current, street } = drawings.get(key)
  const { parked, benches, lights, signals: heads, lanes } = street
  if (!ways.has(key) && !b.length) continue
  let seed = (i + 27) * 3541 + (j + 12) * 17
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const within = ([u, v], m = 0) => u >= x + m && v >= z + m && u < x + span - m && v < z + span - m
  const nearby = signals.filter((p) => within(p, -25))
  const stops = centers.filter((p) => within(p, -45))
  const shops = malls.filter((p) => within(p.pos, -330))
  const busy = ([a, b]) =>
    shops.some((p) => (a - p.pos[0]) ** 2 + (b - p.pos[1]) ** 2 < Math.max(58, p.span * 0.68) ** 2)
  ctx.resetTransform()
  ctx.fillStyle = '#ff0000'
  ctx.fillRect(0, 0, span, span)
  ctx.translate(-x, -z)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const shape of limit) line(shape, 0, '#000000', true)
  // Blue marks proximity to a residential or commercial frontage.
  for (const [h, ring] of b) if (h >= 8) line(ring, 68, '#0000ff', true)
  for (const [kind, rings] of g)
    if (
      [
        'water',
        'wood',
        'park',
        'grass',
        'garden',
        'pitch',
        'playground',
        'cemetery',
        'wetland',
        'railway',
      ].includes(kind)
    )
      for (const ring of rings) line(ring, 0.5, kind === 'water' ? '#ff0000' : '#008000', true)
  for (const [, ring] of b) line(ring, 1.9, '#ff0000', true)
  for (const [kind, pts] of r) line(pts, widths[kind] + 0.6, '#ff0000')
  for (const [u, v, s] of current.trees) {
    ctx.fillStyle = '#ff0000'
    ctx.beginPath()
    ctx.arc(u, v, Math.min(2, s / 20), 0, Math.PI * 2)
    ctx.fill()
  }
  const mask = ctx.getImageData(0, 0, span, span).data
  const at = (u, v) => 4 * (Math.floor(u - x) + span * Math.floor(v - z))
  const clear = (u, v) => within([u, v], 1) && mask[at(u, v)] < 90
  const angle = (a) => Math.round(a * 1000) / 1000
  function fixture(list, u, v, a, gap, extra = []) {
    if (!clear(u, v) || close(u, v, gap)) return false
    list.push([round(u), round(v), angle(a), ...extra])
    close(u, v, gap, true)
    return true
  }
  for (const [u, v] of seats) if (within([u, v])) fixture(benches, u, v, 0, 2.4)
  for (const [u, v] of poles) if (within([u, v])) fixture(lights, u, v, 0, 10)
  // Traffic is divided into directed lanes. Signal stop lines use the same phase as the physical heads.
  for (const [pts, w, oneway, bridge] of ways.get(key) || []) {
    const points = pts.filter((p, k) => !k || dist(p, pts[k - 1]) > 1)
    if (points.length < 2) continue
    for (const direction of oneway ? (w >= 10 ? [1, 2] : [1]) : [1, -1]) {
      const line = direction > 0 ? points : points.slice().reverse()
      const segments = [],
        red = []
      let length = 0
      for (let n = 1; n < line.length; n++) {
        const [a, b] = line[n - 1],
          [u, v] = line[n],
          L = Math.hypot(u - a, v - b)
        if (L < 1) continue
        const c = (u - a) / L,
          s = (v - b) / L
        const offset = (direction === 2 ? -1 : 1) * Math.min(2.6, w * 0.263)
        const start = [round(a - s * offset), round(b + c * offset)]
        const end = [round(u - s * offset), round(v + c * offset)]
        if (!segments.length) segments.push(start)
        else {
          const prev = segments.at(-2)
          length += dist(prev, start) - dist(prev, segments.at(-1))
          segments[segments.length - 1] = start
        }
        segments.push(end)
        if (!bridge) {
          const phase = Math.cos(2 * (Math.atan2(s, c) + 0.33)) > 0 ? 0 : 1
          for (const [sx, sz] of nearby) {
            const along = (sx - a) * c + (sz - b) * s
            if (along < -3 || along > L + 3 || Math.abs((sx - a) * s - (sz - b) * c) > w * 0.5 + 3)
              continue
            const station = length + along - 8
            if (!red.some(([t]) => Math.abs(t - station) < 18)) red.push([round(station), phase])
            if (direction === 2) continue
            for (const delta of [4, 7, 10, 14, 18]) {
              if (
                fixture(
                  heads,
                  sx - c * delta - s * (w * 0.5 + 1.6),
                  sz - s * delta + c * (w * 0.5 + 1.6),
                  Math.atan2(-s, -c),
                  5,
                  [phase],
                )
              )
                break
            }
          }
          if (direction === 1 && L > 14) {
            for (let d = 11; d < L - 2; d += 33) {
              const side = oneway || d % 2 === 0 ? 1 : -1
              for (const diff of [0, 2.5, -2.5, 5]) {
                const v = side * (w * 0.5 + 1.45)
                if (
                  fixture(
                    lights,
                    a + c * (d + diff) - s * v,
                    b + s * (d + diff) + c * v,
                    Math.atan2(-c * side, s * side),
                    12,
                  )
                )
                  break
              }
            }
          }
        }
        length += dist(start, end)
      }
      if (
        (length >= 47 && segments.some((p) => within(p, -23) && limit.some((q) => inside(p, q)))) ||
        (length >= 100 &&
          limit.some((q) =>
            inside([(line[0][0] + line.at(-1)[0]) / 2, (line[0][1] + line.at(-1)[1]) / 2], q),
          ))
      ) {
        lanes.push([segments, red.filter(([d]) => d > 3 && d < length - 2), w >= 10 ? 11 : 8])
      }
    }
  }
  // The lot polygon, drive aisles, footpaths, trees and buildings are checked independently.

  function slot(u, v, theta, marked, ring, access = 0) {
    if (!within([u, v], 3.4) || !clear(u, v) || close(u, v, 3.04)) return false
    const idx = at(u, v)
    if (mask[idx + 1] > 90 && !marked) return false
    const c = Math.cos(theta),
      s = Math.sin(theta)
    for (const t of [-2.48, -1.25, 0, 1.25, 2.48])
      for (const w of [-1.12, 0, 1.12]) {
        const a = u + c * t - s * w,
          b = v + s * t + c * w
        if (!clear(a, b) || (ring && !inside([a, b], ring))) return false
        if (!marked && mask[at(a, b) + 1] > 90) return false
      }
    const heading = angle(theta + (rand() < 0.48 ? Math.PI : 0))
    const pose = { x: round(u), z: round(v), c: Math.cos(heading), s: Math.sin(heading), y: 0 }
    if (occupied.busy(pose, null)) return false
    occupied.insert(pose)
    parked.push([
      pose.x,
      pose.z,
      heading,
      Math.floor(rand() * 16),
      access ? access * (Math.abs(heading - theta) > 1 ? -1 : 1) : 0,
    ])
    close(u, v, 3.04, true)
    if (marked) totals.marked++
    return true
  }
  // Use the access aisle for alignment before filling unserved spaces on the lot grid.
  const localLots = lots.filter((r) => r.some((p) => within(p, -180)))
  for (const [kind, pts, bridge] of r) {
    if (bridge || !['path', 'service', 'minor'].includes(kind)) continue
    for (let n = 1; n < pts.length; n++) {
      const [u, v] = pts[n - 1],
        [a, b] = pts[n],
        L = Math.hypot(a - u, b - v)
      if (L < 10) continue
      const c = (a - u) / L,
        s = (b - v) / L,
        theta = Math.atan2(s, c)
      if (kind === 'path') {
        for (let d = 7; d < L - 3; d += 25 + rand() * 18) {
          if (rand() > 0.4) continue
          const sign = rand() > 0.5 ? 1 : -1
          fixture(
            benches,
            u + c * d - s * 2.35 * sign,
            v + s * d + c * 2.35 * sign,
            theta - (sign * Math.PI) / 2,
            6,
          )
        }
        continue
      }
      for (const side of [-1, 1]) {
        for (let d = 4; d < L - 3; d += 3.5) {
          const o = (kind === 'minor' ? 7.3 : 5.8) * side
          const X = u + c * d - s * o,
            Z = v + s * d + c * o
          if (!within([X, Z], 3.5)) continue
          const lot = localLots.find((q) => inside([X, Z], q))
          const full =
            !!lot || busy([X, Z]) || stops.some(([A, B]) => (X - A) ** 2 + (Z - B) ** 2 < 30 ** 2)
          if (!full && (!mask[at(X, Z) + 2] || kind === 'minor' || rand() > 0.29)) continue
          if (rand() > (full ? 0.82 : 0.81)) continue
          slot(X, Z, theta + Math.PI / 2, !!lot, lot, -side)
        }
      }
    }
  }
  for (const ring of localLots) {
    if (!ring.some((p) => within(p, -16))) continue
    let L = 0,
      a = 0
    for (let k = 1; k < ring.length; k++) {
      const d = dist(ring[k], ring[k - 1])
      if (d > L) {
        L = d
        a = Math.atan2(ring[k][1] - ring[k - 1][1], ring[k][0] - ring[k - 1][0])
      }
    }
    const c = Math.cos(a),
      s = Math.sin(a)
    const X = ring.map(([u, v]) => u * c + v * s),
      Z = ring.map(([u, v]) => -u * s + v * c)
    const U = Math.min(...X),
      V = Math.min(...Z),
      W = Math.max(...X) - U,
      D = Math.max(...Z) - V
    const parallel = D < 5.2
    const pitch = parallel ? 6.6 : 3.38
    const rows = parallel
      ? [D / 2]
      : D < 10
        ? [D / 2]
        : Array.from({ length: Math.ceil(D / 17) }, (_, n) => [n * 17 + 2.9, n * 17 + 14.1]).flat()
    for (const row of rows)
      for (let t = pitch / 2; t < W; t += pitch) {
        if (row > D || rand() > 0.8) continue
        const u = (U + t) * c - (V + row) * s,
          v = (V + row) * c + (U + t) * s
        slot(u, v, parallel ? a : a + Math.PI / 2, true, ring)
      }
  }
  for (const k of ['parked', 'lights', 'benches', 'signals']) totals[k] += street[k].length
  totals.routes += lanes.length
  if (!Object.values(street).some((a) => a.length) && !current.street) continue
  fs.writeFileSync(file, JSON.stringify({ ...current, street }))
}
console.log(totals)

import fs from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
const root = process.argv[2] || '/private/tmp/barnaul-vector'
const tiles = JSON.parse(fs.readFileSync(root + '/features.json'))
const span = 1458,
  size = 2048
const atlas = createCanvas(3456, 4416),
  base = atlas.getContext('2d')
const overview = createCanvas(864, 1104),
  mini = overview.getContext('2d')
const c = createCanvas(size, size),
  ctx = c.getContext('2d')
const shadow = createCanvas(size, size),
  sh = shadow.getContext('2d')
const palette = {
  farmland: '#adc06e',
  residential: '#a4b686',
  industrial: '#b3ad9c',
  railway: '#928879',
  garages: '#afa89a',
  retail: '#bcb9ac',
  commercial: '#bcb9ac',
  school: '#a2b48a',
  hospital: '#adbca0',
  university: '#b5b79e',
  cemetery: '#6a925d',
  grass: '#8db557',
  forest: '#417a51',
  wood: '#538648',
  garden: '#7fa350',
  park: '#83ae58',
  wetland: '#77a07c',
  pitch: '#67a76a',
  playground: '#dbae78',
  stadium: '#6da367',
  sand: '#e3cf9b',
  water: '#4794af',
}
const widths = {
  primary: 13,
  trunk: 14,
  secondary: 11,
  tertiary: 10,
  minor: 7,
  residential: 7,
  service: 4,
  track: 3,
  path: 1.75,
  transit: 3,
  rail: 3,
}
function path(ctx, a, dx = 0, dz = 0) {
  ctx.moveTo(a[0][0] + dx, a[0][1] + dz)
  for (let m = 1; m < a.length; m++) ctx.lineTo(a[m][0] + dx, a[m][1] + dz)
}
const spanPx = size / span
const places = []
const backdrop = '#8eb16d'
for (const [n, { i, j, x, z, limit, b, g, r }] of tiles.entries()) {
  let seed = 127 + n * 1883
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (const pen of [sh, ctx]) {
    pen.resetTransform()
    pen.clearRect(0, 0, size, size)
    pen.setTransform(spanPx, 0, 0, spanPx, -x * spanPx, -z * spanPx)
  }
  ctx.save()
  ctx.beginPath()
  for (const a of limit) {
    path(ctx, a)
    ctx.closePath()
  }
  ctx.clip()
  ctx.fillStyle = backdrop
  ctx.fillRect(x, z, span, span)
  const order = Object.keys(palette)
  g.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
  for (const [kind, rings] of g) {
    ctx.fillStyle = palette[kind]
    ctx.beginPath()
    for (const a of rings) {
      path(ctx, a)
      ctx.closePath()
    }
    ctx.fill('evenodd')
    if (kind === 'water') {
      ctx.strokeStyle = '#80b7ad'
      ctx.lineWidth = 4
      ctx.stroke()
    }
    if (kind === 'pitch') {
      ctx.strokeStyle = '#d2e4be'
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  const routes = [],
    avenues = []
  r.sort((a, b) => a[2] - b[2] || widths[a[0]] - widths[b[0]])
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const bridge of [0, 1])
    for (const pass of [0, 1, 2, 3]) {
      for (const [kind, line, level] of r) {
        const w = widths[kind]
        if (level !== bridge || (pass === 3 && w < 7 && kind !== 'rail')) continue
        ctx.beginPath()
        path(ctx, line)
        ctx.lineWidth = [w + (w >= 7 ? 7 : 2), w + (w >= 7 ? 4 : 1), w, kind === 'rail' ? 2.4 : 0.52][
          pass
        ]
        ctx.strokeStyle =
          pass === 0
            ? bridge
              ? '#445762'
              : '#8c997b'
            : pass === 1
              ? '#cec9b6'
              : pass === 2
                ? kind === 'rail'
                  ? '#524a42'
                  : kind === 'track'
                    ? '#b59d7c'
                    : kind === 'path'
                      ? '#d7cbb0'
                      : w < 7
                        ? '#888884'
                        : '#555961'
                : '#e9e3ce'
        if (pass === 3) ctx.setLineDash(kind === 'rail' ? [1, 2] : [4, 5])
        ctx.stroke()
        if (pass === 3) ctx.setLineDash([])
        if (pass !== 3 || w < 7) continue
        for (let m = 1; m < line.length; m++) {
          const [u, v] = line[m - 1],
            [a, d] = line[m],
            len = Math.hypot(a - u, d - v)
          if (len < 18) continue
          const l = (a - u) / len,
            t = (d - v) / len
          if (len > 68) routes.push([u, v, a, d])
          for (const dir of [-1, 1]) {
            const dx = -t * dir,
              dy = l * dir,
              k = w * 0.5 - 0.65
            if (w > 7) {
              ctx.beginPath()
              path(
                ctx,
                [
                  [u, v],
                  [a, d],
                ],
                dx * k,
                dy * k,
              )
              ctx.lineWidth = 0.48
              ctx.strokeStyle = '#e2e0d5'
              ctx.stroke()
            }
            if (level) continue
            for (let q = 6 + rand() * 5; q < len - 4; q += 9 + rand() * 9)
              if (rand() > 0.16) avenues.push([u + l * q + dx * (k + 6), v + t * q + dy * (k + 6)])
          }
        }
      }
    }
  for (const [, line] of b) {
    ctx.beginPath()
    path(ctx, line)
    ctx.closePath()
    ctx.strokeStyle = '#c9c4b8'
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.fillStyle = '#85867c'
    ctx.fill()
  }
  const pixels = ctx.getImageData(0, 0, size, size).data
  const trees = []
  function grow(u, v, road = false) {
    if (u < x || u >= x + span || v < z || v >= z + span) return
    const idx = 4 * (Math.floor((v - z) * spanPx) * size + Math.floor((u - x) * spanPx))
    const red = pixels[idx],
      green = pixels[idx + 1],
      blue = pixels[idx + 2]
    if (green <= red + 5 || blue >= green || !pixels[idx + 3]) return
    const wood = red < 119
    if (!road && rand() > (wood ? 0.89 : red === 141 ? 0.28 : red === 164 ? 0.155 : 0.035)) return
    const radius = road ? 2.45 + rand() * 2.2 : wood ? 4 + rand() * 3 : 2.6 + rand() * 3
    trees.push([Math.round(u), Math.round(v), Math.round(radius * 10), wood && rand() > 0.42 ? 1 : 0])
  }
  for (const p of avenues) grow(...p, true)
  for (let u = x; u < x + span; u += 10)
    for (let v = z; v < z + span; v += 10) grow(u + rand() * 10, v + rand() * 10)
  // The same sunlight direction is used for the rendered facades and the projected shadows.
  sh.fillStyle = '#122235'
  sh.strokeStyle = '#192532'
  for (const [height, line] of b) {
    const h = Math.min(height, 110) * 1.12,
      dx = h * 0.78,
      dz = h * 0.32
    sh.beginPath()
    path(sh, line, dx, dz)
    sh.closePath()
    sh.fill()
    for (let m = 0; m < line.length; m++) {
      const p = line[m],
        q = line[(m + 1) % line.length]
      sh.beginPath()
      path(sh, [p, q, [q[0] + dx, q[1] + dz], [p[0] + dx, p[1] + dz]])
      sh.fill()
    }
    ctx.beginPath()
    path(ctx, line)
    ctx.closePath()
    ctx.strokeStyle = '#28302935'
    ctx.lineWidth = 4
    ctx.stroke()
  }
  for (const [u, v, s] of trees) {
    const rad = s / 10
    sh.beginPath()
    sh.ellipse(u + rad * 1.35, v + rad * 0.58, rad * 1.68, rad, 0.4, 0, Math.PI * 2)
    sh.fill()
  }
  ctx.save()
  ctx.resetTransform()
  ctx.globalAlpha = 0.44
  ctx.filter = 'blur(1.7px)'
  ctx.drawImage(shadow, 0, 0)
  ctx.restore()
  ctx.restore()
  const id = i + '_' + j
  const location = [(i + 11) * 192, (j + 10) * 192]
  base.drawImage(c, ...location, 192, 192)
  mini.drawImage(c, location[0] / 4, location[1] / 4, 48, 48)
  const quality = b.length > 250 ? 84 : 72
  if (b.length < 100) {
    const sm = createCanvas(1024, 1024)
    sm.getContext('2d').drawImage(c, 0, 0, 1024, 1024)
    fs.writeFileSync('public/city/' + id + '.webp', sm.toBuffer('image/webp', quality))
  } else fs.writeFileSync('public/city/' + id + '.webp', c.toBuffer('image/webp', quality))
  fs.writeFileSync('public/city/' + id + '.json', JSON.stringify({ trees, routes }))
  if (n % 20 === 0) console.log(n, id, b.length, trees.length)
}
fs.writeFileSync('public/city/base.webp', atlas.toBuffer('image/webp', 87))
fs.writeFileSync('public/city/mini.webp', overview.toBuffer('image/webp', 88))

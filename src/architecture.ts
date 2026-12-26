import { bridgeAngle, bridgeLength, deck } from './crossing.ts'
import * as T from 'three'
import { places, type Place } from './places.ts'
import type { City, Point } from './scenery.ts'

const tau = 2 * Math.PI,
  cream = 0xffeed4,
  bronze = 0x5a4d39,
  slate = 0x526372,
  stone = 0xd4c8b9,
  gold = 0xe6b34c,
  blue = 0x437da2
const labels = ['clock', ...new Set(places.map((p) => p.sign).filter(Boolean))]
const rows = Math.ceil(labels.length / 4)
export function makeSigns() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = rows * 112
  const ctx = canvas.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, name] of labels.entries()) {
    ctx.save()
    ctx.translate((i % 4) * 512 + 256, Math.floor(i / 4) * 112 + 56)
    if (i === 0) {
      ctx.scale(4.57, 1)
      ctx.fillStyle = '#ffefc9'
      ctx.beginPath()
      ctx.arc(0, 0, 54, 0, tau)
      ctx.fill()
      ctx.strokeStyle = '#403221'
      ctx.lineWidth = 4
      ctx.stroke()
      for (let j = 0; j < 12; j++) {
        ctx.rotate(tau / 12)
        ctx.fillStyle = '#453629'
        ctx.fillRect(-2, -49, 4, 10)
      }
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(-21, -14)
      ctx.lineTo(0, 0)
      ctx.lineTo(28, -21)
      ctx.stroke()
    } else {
      ctx.fillStyle = 'white'
      ctx.font = '900 96px Arial, sans-serif'
      ctx.scale(485 / ctx.measureText(name).width, 1.22)
      ctx.fillText(name, 0, 3)
    }
    ctx.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 4
  return texture
}

type Color = number
type V = [number, number, number]
type MeshData = { pos: number[]; paint: number[]; uv: number[]; face: number[]; indices: number[] }
const byTile = new Map<number, Place[]>()
export const replaced = new Set<string>()
for (const place of places) {
  const id = Number(place.keys[0].split('.')[0])
  byTile.set(id, [...(byTile.get(id) || []), place])
  for (const key of place.keys) replaced.add(key.replace('-', ''))
}

// Local frames use +z as the outward normal of a facade. The triangles share the city's wall shader.
export function architecture(tile: number, city: City, data: MeshData) {
  const { pos, paint, uv, face, indices } = data
  function vert(v: V, c: Color, s: number, t: number, u = 0, w = 0) {
    pos.push(...v)
    paint.push(((c >> 16) / 255) * s, (((c >> 8) & 255) / 255) * s, ((c & 255) / 255) * s)
    uv.push(u, w)
    face.push(t)
  }
  function quad(a: V, b: V, c: V, d: V, color: number, light: number, type = -1, u = 1, v = 1) {
    const n = pos.length / 3
    vert(a, color, light, type)
    vert(b, color, light, type, u)
    vert(c, color, light, type, 0, v)
    vert(d, color, light, type, u, v)
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
  }
  function cap(r: Point[], h: number, c: number) {
    const n = pos.length / 3
    const tris = T.ShapeUtils.triangulateShape(
      r.map((p) => new T.Vector2(...p)),
      [],
    )
    for (const [x, z] of r) vert([x, h, z], c, 1, 0, x, z)
    for (const [i, j, k] of tris) indices.push(n + i, n + j, n + k)
  }
  function walls(r: Point[], lo: number, hi: number, c: number, type = -1, floors = 1, spacing = 3.4) {
    for (let i = 0; i < r.length; i++) {
      const [x, z] = r[i],
        [a, b] = r[(i + 1) % r.length],
        dx = a - x,
        dz = b - z,
        L = Math.hypot(dx, dz)
      if (!L) continue
      const shade = 0.81 + (0.29 * (-dz * 0.91 + dx * 0.41)) / L
      const ox = hi - lo < 1.6 ? (dz / L) * 0.045 : 0,
        oz = hi - lo < 1.6 ? (-dx / L) * 0.045 : 0
      quad(
        [x + ox, lo, z + oz],
        [a + ox, lo, b + oz],
        [x + ox, hi, z + oz],
        [a + ox, hi, b + oz],
        c,
        shade,
        type,
        Math.max(1, Math.round(L / spacing)),
        floors,
      )
    }
  }
  function frame(x: number, z: number, angle = 0) {
    const a = Math.cos(angle),
      b = Math.sin(angle)
    const pt = (u: number, v: number): Point => [x + a * u - b * v, z + a * v + b * u]
    const at = (u: number, y: number, v: number): V => [x + a * u - b * v, y, z + a * v + b * u]
    function box(
      u: number,
      v: number,
      lo: number,
      hi: number,
      w: number,
      d: number,
      c: number,
      t = -1,
      levels = 1,
    ) {
      const ring = [
        pt(u - w / 2, v - d / 2),
        pt(u + w / 2, v - d / 2),
        pt(u + w / 2, v + d / 2),
        pt(u - w / 2, v + d / 2),
      ]
      walls(ring, lo, hi, c, t, levels)
      cap(ring, hi, c)
    }
    function panel(
      u: number,
      v: number,
      y: number,
      w: number,
      h: number,
      c: number,
      t = -1,
      cols = 1,
      floors = 1,
    ) {
      quad(
        at(u - w / 2, y, v),
        at(u + w / 2, y, v),
        at(u - w / 2, y + h, v),
        at(u + w / 2, y + h, v),
        c,
        0.87 + 0.2 * (b * 0.91 - a * 0.41),
        t,
        cols,
        floors,
      )
    }
    function sign(str: string, u: number, v: number, y: number, w: number, h: number, col = 0xffffff) {
      const id = labels.indexOf(str)
      if (id < 0) return
      const n = pos.length / 3
      for (const j of [0, 1])
        for (const i of [0, 1]) {
          vert(
            at(u + (i - 0.5) * w, y + j * h, v),
            col,
            1,
            -2,
            ((id % 4) + 0.015 + i * 0.97) / 4,
            1 - (Math.floor(id / 4) + 0.985 - j * 0.97) / rows,
          )
        }
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    }
    function roof(
      w: number,
      d: number,
      y: number,
      rise: number,
      c: number,
      ridge = Math.max(0, (w - d) / 2),
    ) {
      const r = [at(-w / 2, y, -d / 2), at(w / 2, y, -d / 2), at(w / 2, y, d / 2), at(-w / 2, y, d / 2)]
      const p = at(-ridge, y + rise, 0),
        q = at(ridge, y + rise, 0)
      quad(r[0], r[1], p, q, c, 1.08, -5)
      quad(r[3], r[2], p, q, c, 0.83, -5)
      quad(r[0], r[3], p, p, c, 1.12, -5)
      quad(r[1], r[2], q, q, c, 0.67, -5)
    }
    return { pt, box, panel, sign, roof }
  }
  function lathe(x: number, z: number, profile: Point[], c: number, segments = 16, t = -1) {
    const v = (angle: number, [y, r]: Point): V => [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r]
    for (let j = 1; j < profile.length; j++) {
      const p = profile[j - 1],
        q = profile[j]
      for (let i = 0; i < segments; i++) {
        const a = (tau * i) / segments,
          b = (tau * (i + 1)) / segments
        const light = 0.84 - 0.29 * Math.cos((a + b) * 0.5 - 0.39) + 0.13 * Math.sign(p[1] - q[1])
        quad(v(a, p), v(b, p), v(a, q), v(b, q), c, light, t)
      }
    }
  }
  function post(x: number, z: number, lo: number, hi: number, r: number, c: number) {
    lathe(
      x,
      z,
      [
        [lo, r],
        [hi, r],
        [hi, 0],
      ],
      c,
      10,
    )
  }
  function clockHouse(r: Point[]) {
    const t = frame(747.5, 294.5, -0.57)
    walls(r, 0, 4.55, 0xd39869, 3, 1, 4.15)
    walls(r, 4.55, 16.3, 0xf5c38b, 3, 3, 3.55)
    for (const h of [1, 4.5, 5.1, 14.7, 15.9]) walls(r, h, h + 0.27, cream)
    cap(r, 16.3, slate)
    for (const [x, z, w, d, a] of [
      [747, 329, 72, 14.9, 1.002],
      [749, 294, 49, 14, -0.57],
      [773, 348, 39, 13.8, -0.57],
      [769, 284, 14, 14, 0],
    ]) {
      const wing = frame(x, z, a)
      wing.box(0, 0, 15.86, 16.5, w, d, cream)
      wing.roof(w + 0.5, d + 0.5, 16.5, 3.35, 0x697772)
    }
    for (const [x, z, w, a] of [
      [742, 290, 47, 2.565],
      [742, 333, 70, 1.002],
    ]) {
      const f = frame(x, z, a)
      for (let i = 0; i <= Math.round(w / 7); i++) {
        const u = (i / Math.round(w / 7) - 0.5) * w
        f.box(u, -0.03, 4.7, 15.75, 0.65, 0.76, cream)
        if (i > 0 && i < Math.round(w / 7)) {
          f.box(u - 2, 0.45, 8.2, 8.48, 3, 1.35, cream)
          f.panel(u - 2, 1.14, 8.48, 3, 0.75, bronze, -3, 6)
        }
      }
    }
    t.box(0, 0, 16, 19.5, 12.7, 13, 0xe6a367)
    t.box(0, 0, 19.35, 19.94, 13.8, 14, cream)
    t.box(0, 0, 19.94, 26.8, 10.6, 10.6, 0xf1b671)
    for (let i = 0; i < 4; i++) {
      const f = frame(747.5, 294.5, -0.57 + (i * tau) / 4)
      for (const u of [-4.94, -4.06, 4.06, 4.94]) {
        f.box(u, 5.34, 19.93, 26.25, 0.45, 0.47, cream)
        f.box(u, 5.34, 25.9, 26.3, 0.77, 0.71, cream)
      }
      f.sign('clock', 0, 5.35, 20.56, 5.2, 5.2)
      for (let j = -4; j <= 4; j++) f.box(j * 1.35, 6.6, 19.92, 20.68, 0.22, 0.24, cream)
      f.box(0, 6.6, 20.64, 20.84, 12.8, 0.26, cream)
    }
    for (const [w, y, c] of [
      [11.2, 26.3, cream],
      [11.7, 26.74, cream],
      [12, 27.18, slate],
    ])
      t.box(0, 0, y, y + 0.44, w, w, c)
    t.roof(12.1, 12.1, 27.62, 3.6, 0x62756d)
    lathe(
      747.5,
      294.5,
      [
        [30, 1.65],
        [31.5, 1.2],
        [32.6, 0.89],
        [44.3, 0.16],
        [44.6, 0.36],
        [44.95, 0.15],
        [46, 0],
      ],
      0xdab472,
      16,
      -4,
    )
    t.box(0.76, 0, 44.92, 45.21, 2.85, 0.13, bronze)
    t.box(1.65, 0, 44.6, 45.54, 1, 0.16, bronze)
    const front = frame(742, 290, 2.565)
    front.box(0, 0.15, 4.4, 5.98, 21, 1.1, 0x975337)
    front.sign('ГАСТРОНОМ', 0, 0.75, 4.4, 18, 1.58, cream)
  }
  function crown() {
    const x = 916,
      z = 90.5,
      theta = 0.803
    const f = frame(x, z, theta)
    f.box(0, 0, 68.8, 72.7, 35, 19, cream, 4)
    for (let i = 0; i < 4; i++) {
      const s = frame(x, z, theta + (i * tau) / 4),
        w = i % 2 ? 18 : 34,
        d = i % 2 ? 17 : 9
      for (let k = -w / 2 + 1; k < w / 2; k += 4) {
        s.box(k, d, 63, 73.2, 0.72, 1.14, cream)
      }
      s.box(0, d, 72.9, 73.6, w + 1, 1.43, cream)
    }
    f.box(0, 0, 73.6, 74.4, 35, 19, 0x907b69)
    f.box(0, 0, 74.4, 75, 31, 16, cream)
    f.box(0, 0, 75, 76, 15, 14, stone)
    for (let i = 0; i < 4; i++) {
      const s = frame(x, z, theta + (i * tau) / 4)
      for (let u = -5; u <= 5; u += 2.5) s.box(u, 5, 76, 81.4, 0.91, 1, cream)
    }
    post(x, z, 76, 81.5, 4.85, slate)
    f.box(0, 0, 81.4, 82.1, 12.2, 12.2, cream)
    lathe(
      x,
      z,
      [
        [82.1, 5.55],
        [83, 4.75],
        [83.3, 4.75],
        [84.3, 3.15],
        [85.1, 2.5],
        [101.8, 0.11],
        [102, 0],
      ],
      0xa6a7a5,
      24,
      -4,
    )
  }
  function onion(x: number, z: number, y: number, r: number, c: number) {
    post(x, z, y, y + r * 1.28, r * 0.66, cream)
    lathe(
      x,
      z,
      [
        [y + r * 0.28, r * 0.68],
        [y + r * 1.03, r * 0.68],
      ],
      0x586579,
      12,
    )
    for (let j = 0; j < 12; j++)
      post(
        x + 0.68 * r * Math.cos((tau * j) / 12),
        z + 0.68 * r * Math.sin((tau * j) / 12),
        y,
        y + r * 1.25,
        r * 0.092,
        cream,
      )
    lathe(
      x,
      z,
      [
        [y + r * 1.13, 0],
        [y + r * 1.2, r * 0.78],
        [y + r * 1.58, r],
        [y + r * 1.96, r * 0.96],
        [y + r * 2.39, r * 0.67],
        [y + r * 2.86, r * 0.17],
        [y + r * 3.1, r * 0.07],
      ],
      c,
      20,
      -4,
    )
    const top = y + r * 3.04
    post(x, z, top, top + r * 0.87, 0.102, gold)
    frame(x, z).box(0, 0, top + r * 0.52, top + r * 0.52 + 0.15, r * 0.64, 0.17, gold)
  }
  function shrine(p: Place, r: Point[]) {
    const [x, z] = p.pos,
      y = p.height
    const pok = x === 973,
      nev = x === -4607,
      round = p.kind === 'rotunda',
      mosque = p.kind === 'mosque'
    const color = pok ? 0x345384 : nev ? 0xeeae31 : round ? 0x627788 : 0xe1b54a
    walls(r, 0, y, p.color, 3, 2, 3.1)
    for (const l of [1, y * 0.51, y - 1, y - 0.45]) walls(r, l, l + 0.26, cream)
    cap(r, y, slate)
    if (mosque) {
      lathe(
        x,
        z,
        [
          [y, 6],
          [y + 2, 5.7],
          [y + 4, 4.5],
          [y + 6, 0],
        ],
        0x2d8368,
      )
      for (const u of [-7, 7])
        lathe(
          x + u,
          z,
          [
            [0, 1],
            [17, 1],
            [17, 1.6],
            [18, 1.6],
            [18, 0.81],
            [21, 0.81],
            [21, 1],
            [26, 0],
          ],
          0x70ac9b,
        )
      return
    }
    const cx = x + (pok ? 4 : nev ? 5 : 3)
    if (round) {
      post(x, z, y, y + 4, 8, cream)
      lathe(
        x,
        z,
        [
          [y + 4, 9],
          [y + 6, 8.3],
          [y + 8, 6.5],
          [y + 9, 4],
          [y + 9.5, 0],
        ],
        color,
        24,
      )
      onion(x, z, y + 9.5, 1.6, gold)
      return
    }
    onion(cx, z, y, pok ? 6.6 : nev ? 5.3 : 4.15, color)
    if (pok || nev || x === 2463)
      for (const u of [-1, 1])
        for (const v of [-1, 1]) onion(cx + u * 6.2, z + v * 6.9, y, nev ? 2.45 : 1.9, color)
    const bx = x - (nev ? 17 : pok ? 12 : 10),
      bz = z - (nev ? 3 : 2)
    const f = frame(bx, bz)
    f.box(0, 0, y - 0.1, y + 5.1, 6.6, 6.6, p.color, 3)
    f.box(0, 0, y + 5.1, y + 5.8, 7.3, 7.3, cream)
    for (const u of [-2.4, 2.4])
      for (const v of [-2.4, 2.4]) post(bx + u, bz + v, y + 5.8, y + 10, 0.57, cream)
    f.box(0, 0, y + 10, y + 10.5, 6.9, 6.9, cream)
    f.roof(7, 7, y + 10.5, 5, slate)
    onion(bx, bz, y + 14, 1.45, color)
  }
  function monument(p: Place) {
    const [x, z] = p.pos,
      f = frame(x, z, -p.angle)
    if (p.kind === 'bridge') {
      const deckFrame = frame(2608, 3581, bridgeAngle)
      const point = (u: number, v: number, h = 0): V => {
        const [x, z] = deckFrame.pt(u, v)
        return [x, deck(u) + h, z]
      }
      for (let j = 0; j < 120; j++) {
        const a = (j * bridgeLength) / 120,
          b = ((j + 1) * bridgeLength) / 120
        quad(point(a, -13.75), point(b, -13.75), point(a, 13.75), point(b, 13.75), 0x535963, 1, -7)
        for (const v of [-13.7, 13.7, 0]) {
          quad(
            point(a, v, -2.36),
            point(b, v, -2.36),
            point(a, v, 0.7),
            point(b, v, 0.7),
            0x969da4,
            0.9,
          )
          quad(
            point(a, v - 0.34, 0.7),
            point(b, v - 0.34, 0.7),
            point(a, v + 0.34, 0.7),
            point(b, v + 0.34, 0.7),
            0xdfd7bd,
            1,
          )
          if (v !== 0) {
            quad(
              point(a, v, -2.22),
              point(b, v, -2.22),
              point(a, v, -1.67),
              point(b, v, -1.67),
              0x7196ac,
              1,
              -4,
            )
            const lane = v * 0.48
            quad(
              point(a, lane, 0.03),
              point(a + 4, lane, 0.03),
              point(a, lane + 0.19, 0.03),
              point(a + 4, lane + 0.19, 0.03),
              cream,
              1,
            )
            for (const line of [v * 0.89, v * 0.1])
              quad(
                point(a, line, 0.03),
                point(b, line, 0.03),
                point(a, line + 0.19, 0.03),
                point(b, line + 0.19, 0.03),
                cream,
                1,
              )
          }
        }
        if (j % 4 === 0) {
          const [u, v] = deckFrame.pt(a, 0)
          post(u, v, deck(a), deck(a) + 8, 0.16, 0x546272)
          deckFrame.box(a, 0, deck(a) + 7.8, deck(a) + 8.15, 0.42, 6.7, 0x657277)
          for (const z of [-3.2, 3.2])
            deckFrame.box(a, z, deck(a) + 7.58, deck(a) + 8.1, 0.68, 1.21, cream, -4)
        }
        if (j % 10 === 5) {
          deckFrame.box(a, 0, -0.8, 1.7, 9, 27, 0x747775)
          for (const z of [-9, 0, 9]) {
            const [x, v] = deckFrame.pt(a, z)
            post(x, v, 0.45, deck(a) - 1.9, 2.4, 0xb6b7b2)
          }
          deckFrame.box(a, 0, deck(a) - 3.8, deck(a) - 1.28, 5.7, 26, 0x9ca6a8)
        }
      }
      return
    }
    if (p.kind === 'sign') {
      // Cut-out lettering on short individual supports.
      for (let j = -3; j <= 3; j++) {
        f.box(j * 8.15, 0, 0, 7, 0.28, 0.52, slate)
        f.box(j * 8.15, 0, 0, 0.4, 2.4, 1.9, stone)
      }
      for (let j = 0; j < 5; j++)
        f.sign('БАРНАУЛ', 0, j * 0.18, 1, 59, 8, j === 4 ? 0xffffff : 0x9ca5ac)
      return
    }
    if (p.kind === 'victory') {
      post(x, z, 0.1, 0.4, 12, stone)
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5
        frame(x + 2 * Math.cos(a), z + 2 * Math.sin(a), a).box(0, 0, 0.4, 24, 3.8, 1.5, 0xbdb6a9)
      }
      f.box(0, 9, 0.4, 1.1, 6, 3, slate)
      lathe(
        x,
        z,
        [
          [0.45, 3],
          [2, 2],
          [4, 0],
        ],
        bronze,
      )
      return
    }
    if (p.height === 6) {
      post(x, z, 0, 0.3, 5, 0xb69b86)
      post(x, z, 0.3, 5.6, 0.65, 0xac6c50)
      lathe(
        x,
        z,
        [
          [5.6, 1],
          [6, 1],
          [6.05, 0],
        ],
        gold,
      )
      return
    }
    for (let i = 0; i < 4; i++)
      f.box(0, 0, i * 0.36, i * 0.36 + 0.38, 6 - i * 0.65, 6 - i * 0.65, stone)
    f.box(0, 0, 1.45, 3.45, 3.1, 3.1, 0x897566)
    f.box(0, 0, 3.45, 3.9, 3.7, 3.7, stone)
    for (let j = 0; j < 12; j++) {
      const h = 3.9 + 0.78 * j,
        r = (1.68 - j * 0.062) * 0.71
      lathe(
        x,
        z,
        [
          [h, r],
          [h + 0.735, r - 0.038],
          [h + 0.78, r - 0.05],
        ],
        j % 2 ? 0xa9a19c : 0xb8aba3,
        4,
      )
    }
    lathe(
      x,
      z,
      [
        [13.26, 0.66],
        [14, 0],
      ],
      stone,
      4,
    )
  }
  function edge(r: Point[], angle: number) {
    return r
      .map(([x, z], i) => {
        const [u, v] = r[(i + 1) % r.length],
          l = Math.hypot(u - x, v - z)
        const theta = Math.atan2(z - v, x - u),
          dot = Math.cos(theta + angle)
        return {
          f: frame((x + u) / 2, (z + v) / 2, theta),
          l,
          score: Math.sqrt(l) * (0.99 + dot) ** 2,
          theta,
        }
      })
      .sort((a, b) => b.score - a.score)[0]
  }
  function mall(p: Place, r: Point[], main: boolean) {
    const h = p.height,
      c = p.color,
      id = p.sign
    const galaxy = id === 'Galaxy',
      arena = id === 'АРЕНА',
      spring = id === 'ВЕСНА',
      wave = id === 'ВОЛНА',
      euro = id === 'ЕВРОПА',
      pioneer = id === 'ПИОНЕР',
      fire = id === 'ОГНИ'
    const wall = galaxy
      ? 0x989d9a
      : arena
        ? 0xb3b6b8
        : wave
          ? 0xc0ccd3
          : spring
            ? 0xecefdb
            : fire
              ? 0xd4cdc3
              : 0xd9d3c8
    const y = Math.min(5, h * 0.45)
    walls(r, 0, 0.54, slate)
    walls(r, 0.54, y, blue, -3, 2, 2.1)
    walls(r, y, h, wall, -6, 1, 2.5)
    walls(r, y, y + 0.55, c)
    walls(r, h - 1.24, h - 0.27, c)
    walls(r, h - 0.27, h, cream)
    cap(r, h, 0x969da0)
    const { f, l } = edge(r, p.angle)
    for (let j = 0; j < r.length; j++) {
      const [a, b] = r[j],
        [u, v] = r[(j + 1) % r.length]
      const len = Math.hypot(a - u, b - v)
      if (len < 9) continue
      const wing = frame((a + u) / 2, (b + v) / 2, Math.atan2(b - v, a - u))
      for (let k = 4; k < len - 2; k += 8) wing.box(k - len / 2, 0.08, 0, y + 0.1, 0.51, 0.54, wall)
      if (len > 32) {
        for (let k = 10; k < len - 7; k += 18) {
          const x = k - len / 2
          if (inside(r, wing.pt(x, -6))) {
            wing.box(x, -6, h, h + 1.6, 5.4, 3.4, 0xbcc0bc)
            wing.box(x, -6, h + 1.6, h + 1.72, 4.7, 2.7, 0x65727c)
          }
          if (galaxy || arena || pioneer)
            wing.panel(x, 0.06, y + 0.5, 16, h - y - 1.8, k % 4 === 0 ? c : 0x78838a, -6, 7)
        }
      }
    }
    if (!main || l < 4) return
    if (pioneer || arena || euro || galaxy || wave) {
      for (const u of [-0.32, -0.17, 0, 0.17, 0.32]) {
        const center = f.pt(u * l, -20)
        if (inside(r, center)) {
          f.box(u * l, -20, h, h + 1.1, 10, 6, 0xc0c7ca)
          f.box(u * l, -20, h + 1.1, h + 1.5, 9.25, 5.2, 0x71899a, -3, 2)
        }
      }
    }
    const entry = Math.min(l * 0.75, Math.max(11, Math.min(l * 0.44, h * 2.35)))
    if (arena || fire || euro || spring || wave) {
      const palette = spring
        ? [0x76a936, 0xbecf47, 0xf3873a, 0xffdb51]
        : fire
          ? [0xee8828, 0xf3b12c, 0xbc392f]
          : wave
            ? [0x204376, 0x367db2, 0x79add1, 0xe9eff0]
            : [c, 0xdedbc8, 0xa5442c, slate]
      const n = Math.floor(l / 3)
      for (let j = 0; j < n; j++) {
        const hh = (h - y - 1.3) * (wave ? 0.6 + 0.39 * Math.sin(j / 6) : 0.95)
        f.panel(
          -l / 2 + ((j + 0.5) * l) / n,
          0.14,
          y,
          l / n + 0.01,
          hh,
          palette[Math.floor(j / (spring ? 1 : 3)) % palette.length],
        )
      }
    }
    const front = galaxy ? 0x384553 : pioneer ? 0x364554 : c
    f.box(0, 0.52, 0, h + 1.3, entry, 1.8, front)
    f.panel(0, 1.45, 0.36, entry * 0.83, h * 0.7, blue, -3, Math.floor(entry / 2), Math.round(h / 3.2))
    f.box(0, 2.42, 3.58, 4.01, entry * 0.75, 4.9, slate)
    for (const u of [-0.31, 0.31]) f.box(u * entry, 4.14, 0, 3.62, 0.45, 0.45, stone)
    f.panel(0, 1.49, 0.1, entry * 0.4, 3.48, slate, -3, 5, 1)
    if (galaxy) {
      const rim: Point[] = []
      for (let j = 0; j <= 32; j++) {
        const a = (j * Math.PI) / 32
        rim.push(f.pt(33 * Math.cos(a), 15 * Math.sin(a) - 0.3))
      }
      walls(rim, 0, h + 1.6, blue, -3, 8, 2.4)
      cap(rim, h + 1.6, slate)
      for (let j = 0; j < 7; j++) walls(rim, 1 + j * 3, 1.3 + j * 3, cream)
      f.box(0, 14.8, h - 6, h + 1, 36, 2, front)
      f.sign(id, 0, 15.92, h - 5, 30, 5.6)
      for (let j = 0; j < 6; j++)
        f.box(0, 1.2, 5 + j * 2.8, 5.25 + j * 2.8, entry + 9 - j, 1.52, 0xd3cfc6)
      for (const u of [-1, 1]) f.box(u * entry * 0.49, 1.1, 0, h + 1.65, 2.3, 2, 0xc94739)
    }
    if (pioneer || arena) {
      for (const u of [-1, 1])
        for (let n = 0; n < 3; n++)
          f.box(u * (entry * 0.43 + n * 1.1), 1.6, 0, h + 2 - n * 0.5, 0.86, 1.2, n === 1 ? cream : c)
    }
    const signWidth = Math.min(entry * 0.9, Math.max(6, id.length * 3.7))
    f.box(0, 1.8, h * 0.7, h + 0.94, entry * 0.94, 0.65, front)
    f.sign(
      id,
      0,
      2.2,
      h * 0.75,
      signWidth,
      Math.min(h * 0.25, (signWidth * 1.45) / Math.max(1, id.length)),
    )
  }
  function inside(r: Point[], [x, z]: Point) {
    let flag = false
    for (let j = 0; j < r.length; j++) {
      const [a, b] = r[j],
        [u, v] = r[(j + 1) % r.length]
      if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) flag = !flag
    }
    return flag
  }
  function capital(r: Point[], index: number) {
    const h = [70, 57, 57, 42, 3.35][index],
      plinth = index === 4
    walls(r, 0, Math.min(h, 5), 0x897164, plinth ? -1 : 4)
    cap(r, h, plinth ? 0xb9b4a9 : 0x776b64)
    if (plinth) return
    const levels = [19, 15, 15, 11][index]
    walls(r, 5, h, 0xf1dfc5, 4, levels, 3.4)
    for (const y of [5, 8, h - 7, h - 1.65, h - 0.6]) walls(r, y, y + 0.45, cream)
    for (let i = 0; i < r.length; i++) {
      const [x, z] = r[i],
        [u, v] = r[(i + 1) % r.length],
        l = Math.hypot(u - x, v - z)
      if (l < 6) continue
      const f = frame((x + u) / 2, (z + v) / 2, Math.atan2(z - v, x - u))
      const count = Math.max(1, Math.floor(l / 10))
      for (let j = 0; j < count; j++) {
        const a = l * ((j + 0.5) / count - 0.5)
        f.box(a, 0.06, 5, h - 2, 3.2, 0.83, 0x937461)
        f.panel(a, 0.52, 6, 2.42, h - 9, 0x63849b, -3, 2, levels)
        for (const k of [-1, 1]) f.box(a + k * 1.71, 0.15, 5, h - 0.2, 0.49, 1.05, cream)
      }
      f.box(0, 0, h - 0.3, h + 0.5, l + 0.6, 1.25, cream)
    }
    if (!index) crown()
  }
  function publicHall(p: Place, r: Point[], main: boolean, actual: number) {
    const { kind: k, height: h, color: c } = p
    const classic = ['youth', 'classic', 'government', 'rail'].includes(k)
    const heritage = ['merchant', 'historic', 'wood', 'town'].includes(k)
    const glass = ['drama', 'arena', 'theatre'].includes(k)
    const H = !main && k === 'university' && actual > 19 ? actual : h
    const floors = Math.max(1, Math.round(H / (heritage || classic ? 4.7 : 3.72)))
    walls(r, 0, H, c, glass ? -6 : heritage || classic ? 3 : 1, floors)
    cap(r, H, heritage || classic ? slate : 0x959697)
    walls(r, 0, 0.81, 0x897a6d)
    for (let i = 1; i <= floors; i++) walls(r, (H * i) / floors - 0.32, (H * i) / floors, cream)
    const { f, l } = edge(r, p.angle)
    for (let i = 0; i < r.length; i++) {
      const [x, z] = r[i],
        [a, b] = r[(i + 1) % r.length]
      const length = Math.hypot(x - a, z - b)
      if (length < 3) continue
      const wing = frame((x + a) / 2, (z + b) / 2, Math.atan2(z - b, x - a))
      wing.box(0, 0, H - 0.36, H + 0.28, length + 0.68, 1.13, cream)
      if (heritage || classic) {
        const n = Math.ceil(length / 7.6)
        for (let j = 0; j < n; j++) {
          const x = (j / n - 0.5) * length
          wing.box(x, 0, 0.6, H - 0.25, 0.62, 0.65, cream)
          wing.box(x, 0, H - 0.95, H - 0.3, 1, 0.91, cream)
        }
        if (length > 7 && inside(r, wing.pt(0, -4.5))) {
          const center = wing.pt(0, -4.5)
          frame(...center, Math.atan2(z - b, x - a)).roof(
            length + 1.3,
            10.3,
            H + 0.25,
            2.65,
            k === 'wood' ? 0x58685d : slate,
          )
        }
      }
      if (glass && length >= 12) {
        wing.panel(0, 0.08, 1.2, length - 0.8, H * 0.54, blue, -3, Math.round(length / 2.5), 4)
        for (let j = 0; j < length; j += 5) wing.box(j - length / 2, 0.25, 0.1, H, 0.7, 0.81, c)
      }
    }
    if (!main) return
    if (k === 'merchant' || k === 'wood' || k === 'town') {
      const [x, z] = k === 'merchant' ? [2313, 2285] : k === 'wood' ? [1605, 2986] : [2352, 2842]
      const rad = k === 'wood' ? 2.35 : 4
      const t = frame(x, z, -0.56)
      t.box(0, 0, H - 0.1, H + 3.45, rad * 2, rad * 2, c, 3)
      t.box(0, 0, H + 3.45, H + 3.91, rad * 2.29, rad * 2.29, cream)
      if (k === 'town') t.sign('clock', 0, rad + 0.1, H + 0.25, 2.92, 2.92)
      if (k === 'wood') t.roof(5.5, 5.5, H + 4, 4.5, slate)
      else
        lathe(
          x,
          z,
          [
            [H + 3.9, 5.64],
            [H + 6.6, 4.73],
            [H + 8.8, 3.58],
            [H + 10.2, 1.2],
            [H + 10.9, 0.26],
            [H + 13, 0],
          ],
          0x374a4a,
          8,
        )
    }
    if (k === 'arena' || k === 'drama') {
      const [x, z] = p.pos
      const t = frame(x, z, k === 'arena' && x === 861 ? -0.57 : 0)
      const w = k === 'arena' ? Math.min(p.span * 0.56, 87) : 32,
        d = k === 'arena' ? 49 : 25
      t.box(0, 0, H, H + (k === 'arena' ? 2 : 9), w, d, 0x9a9d9b)
      if (k === 'arena') t.roof(w, d, H + 2, 3.5, 0xbfc6c9, w / 2)
    }
    if (l < 6) return
    const width = Math.min(l * 0.91, k === 'government' ? 49 : classic ? 34 : 27)
    if (classic) {
      f.box(0, 2, 0, 0.92, width + 3, 7, stone)
      f.box(0, 2, 0.92, 1.42, width + 2, 5.9, cream)
      f.box(0, 1.6, H - 2, H - 0.43, width + 2, 5.7, cream)
      const n = k === 'government' ? 10 : 8
      for (let j = 0; j < n; j++) {
        const [x, z] = f.pt((j / (n - 1) - 0.5) * width, 3.2)
        post(x, z, 1.41, H - 1.85, 0.61, cream)
        post(x, z, H - 2.67, H - 1.96, 0.87, stone)
        post(x, z, 1.43, 2.06, 0.87, stone)
      }
      if (k !== 'government') {
        const [x, z] = f.pt(0, 1.7)
        frame(
          x,
          z,
          Math.atan2(f.pt(1, 0)[1] - f.pt(0, 0)[1], f.pt(1, 0)[0] - f.pt(0, 0)[0]) + Math.PI / 2,
        ).roof(6, width + 2, H - 0.42, 4, cream, 3)
      }
      if (k === 'rail') f.sign('clock', 0, 4.7, H - 5.7, 4.8, 4.8)
      if (k === 'government') {
        const [x, z] = f.pt(0, -2)
        post(x, z, H, H + 9, 0.16, bronze)
        for (const [j, color] of [0xbf362a, 0x295ab5, 0xffffff].entries())
          f.box(3, -2, H + 5.4 + j, H + 6.4 + j, 6, 0.12, color)
      }
    } else if (!heritage) {
      f.box(0, 0.5, 0, 4.2, width * 0.64, 2.5, blue, -3)
      f.box(0, 1, 4.2, 4.7, width * 0.85, 5, slate)
    }
    if (p.sign) {
      const v = classic ? 4.65 : 1.04
      const high = k === 'hotel' ? H + 1.9 : H - 1.56
      f.box(0, v - 0.56, high - 1.4, high + 1.4, width, 0.95, slate)
      f.sign(p.sign, 0, v, high - 1.17, Math.min(width * 0.94, p.sign.length * 2.75), 2.34)
    }
  }
  for (const p of byTile.get(tile) || []) {
    for (const [i, key] of p.keys.entries()) {
      if (key.startsWith('-')) continue
      const [a, b] = key.split('.').map(Number)
      if (!Number.isFinite(b)) {
        monument(p)
        continue
      }
      const [height, ring] = city.blocks[a][b]
      if (p.kind === 'clock') clockHouse(ring)
      else if (p.kind === 'capital') capital(ring, i)
      else if (p.mall) mall(p, ring, i === 0)
      else if (['church', 'mosque', 'rotunda'].includes(p.kind)) shrine(p, ring)
      else publicHall(p, ring, i === 0, height)
    }
  }
}

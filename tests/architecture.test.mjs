import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { places } from '../src/places.ts'
import { architecture } from '../src/architecture.ts'
import { deck, bridgeLength, vehicleLift, bridgeAngle } from '../src/crossing.ts'
import { sailing } from '../src/ferry.ts'
const city = JSON.parse(fs.readFileSync(new URL('../public/city/index.json', import.meta.url)))
test('Каталог без повторов и привязка объектов к локальной карте', () => {
  assert.equal(places.filter((p) => p.mall).length, 67)
  assert.equal(new Set(places.map((p) => p.title)).size, places.length)
  const visited = new Set()
  for (const p of places) {
    const [x, z] = p.pos
    assert(p.height > 0 && p.span > 0 && Number.isFinite(p.angle))
    const [tile, id] = p.keys[0].split('.').map(Number)
    if (Number.isFinite(id)) {
      const ring = city.blocks[tile][id][1]
      assert(
        ring.some(([u, v]) => Math.hypot(x - u, z - v) < p.span),
        p.title,
      )
    }
    for (const k of p.keys) {
      const key = k.replace('-', '')
      assert(!visited.has(key), key)
      visited.add(key)
    }
  }
})
test('Геометрия всех моделей конечна, высоты шпилей и наборы атрибутов верны', () => {
  for (const tile of new Set(places.map((p) => parseInt(p.keys[0])))) {
    const mesh = { pos: [], paint: [], uv: [], face: [], indices: [] }
    architecture(tile, city, mesh)
    const { pos, paint, uv, face, indices } = mesh
    assert(
      pos.length > 0 &&
        pos.length === paint.length &&
        pos.length === 3 * face.length &&
        uv.length === 2 * face.length,
    )
    assert(Object.values(mesh).every((values) => values.every(Number.isFinite)))
    assert(indices.length % 3 === 0 && indices.every((i) => i >= 0 && i < face.length))
    if (tile === 111) {
      for (const [x, z, h] of [
        [747.5, 294.5, 46],
        [916, 90.5, 102],
      ]) {
        let top = 0
        for (let i = 0; i < pos.length; i += 3)
          if (Math.hypot(pos[i] - x, pos[i + 2] - z) < 2) top = Math.max(top, pos[i + 1])
        assert.equal(top, h)
      }
    }
  }
})

test('Высота движения совпадает с настилом моста, теплоход проходит между опорами', () => {
  for (let u = 0; u <= bridgeLength; u += 10) {
    const x = 2608 + Math.cos(bridgeAngle) * u,
      z = 3581 + Math.sin(bridgeAngle) * u
    assert(Math.abs(vehicleLift(x, z) - deck(u)) < 0.001)
  }
  assert.equal(vehicleLift(415, 1340), 0)
  for (let t = 0; t <= 485; t += 0.25) {
    const { x, z, angle } = sailing(t)
    for (let j = 0; j < 12; j++) {
      const u = (bridgeLength * (j + 0.5)) / 12
      const a = 2608 + Math.cos(bridgeAngle) * u - x,
        b = 3581 + Math.sin(bridgeAngle) * u - z
      const across = Math.abs(a * Math.sin(angle) - b * Math.cos(angle))
      const along = Math.abs(a * Math.cos(angle) + b * Math.sin(angle))
      assert(along > 35 || across > 9, 'Траектория проходит у опоры ' + j)
    }
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import { places, placeGroup, statues, monumentView } from '../src/places.ts'
import { span, structures } from '../src/scenery.ts'
const city = JSON.parse(fs.readFileSync(new URL('../public/city/index.json', import.meta.url)))
test('Памятники привязаны к своим участкам и не повторяются в разделах каталога', () => {
  assert.equal(statues.length, 76)
  assert.deepEqual(
    places.filter((p) => placeGroup(p) === 3),
    statues,
  )
  assert.equal(new Set(statues.map((p) => p.monument.osm)).size, statues.length)
  for (const p of statues) {
    const [x, z] = p.pos
    assert.deepEqual(
      city.tiles[parseInt(p.keys[0])],
      [Math.floor(x / span), Math.floor(z / span)],
      p.title,
    )
    let inside = false
    for (let i = 1; i < city.outline.length; i++) {
      const [a, b] = city.outline[i - 1],
        [u, v] = city.outline[i]
      if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) inside = !inside
    }
    assert(inside, p.title)
  }
})
test('Начальный ракурс памятника не закрыт фасадом в том же квартале', () => {
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide }),
    meshes = new Map()
  for (const p of statues) {
    const tile = parseInt(p.keys[0])
    if (!meshes.has(tile)) meshes.set(tile, new T.Mesh(structures(city, tile), material))
    const [x, z] = p.pos
    for (const [w, h] of [
      [1280, 652],
      [390, 768],
    ]) {
      const { angle, pitch, elevation, scale } = monumentView(p, w, h)
      const distance = h / (2 * Math.tan((33 * Math.PI) / 360) * scale)
      const direction = new T.Vector3(
        Math.sin(angle) * Math.sin(pitch),
        Math.cos(pitch),
        Math.cos(angle) * Math.sin(pitch),
      )
      const ray = new T.Raycaster(
        new T.Vector3(x, elevation, z),
        direction,
        Math.max(p.height * 0.7, p.monument.radius * 1.15),
        distance * 0.54,
      )
      const hits = ray.intersectObject(meshes.get(tile))
      assert.equal(hits.length, 0, p.title + ' ' + w + ' ' + hits[0]?.distance)
    }
  }
  for (const m of meshes.values()) m.geometry.dispose()
  material.dispose()
})

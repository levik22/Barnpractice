import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import clip from 'polygon-clipping'
const file = (name) => fs.readFileSync(new URL('../public/city/' + name, import.meta.url))
const { tiles, outline, blocks, bounds, labels } = JSON.parse(file('index.json'))
test('Все участки Барнаула имеют геометрию, текстуры и данные окружения', () => {
  const ids = new Set(tiles.map((v) => v.join('_')))
  assert.equal(ids.size, 207)
  assert.equal(tiles.length, blocks.length)
  assert.deepEqual(outline[0], outline.at(-1))
  const [xmin, ymin, xmax, ymax] = bounds
  const span = 1458
  for (let x = Math.floor(xmin / span); x <= Math.floor(xmax / span); x++)
    for (let z = Math.floor(ymin / span); z <= Math.floor(ymax / span); z++) {
      const a = x * span,
        b = z * span
      const intersection = clip.intersection(
        [outline],
        [
          [
            [a, b],
            [a + span, b],
            [a + span, b + span],
            [a, b + span],
            [a, b],
          ],
        ],
      )
      assert.equal(ids.has(x + '_' + z), intersection.length > 0)
    }
  for (const id of ids) {
    const { trees, routes } = JSON.parse(file(id + '.json'))
    assert(Array.isArray(trees) && Array.isArray(routes))
  }
  for (const id of [...ids, 'mini', 'base']) {
    const buf = file(id + '.webp')
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP')
    assert.equal(buf.readUInt32LE(4) + 8, buf.length)
  }
  assert(blocks.flat().length >= 46000)
  for (const group of blocks)
    for (const [height, ring] of group)
      assert(height > 0 && ring.length >= 3 && ring.every(([x, z]) => Number.isFinite(x + z)))
})
test('Поиск по улицам центра и удалённых кварталов', () => {
  const index = new Map(labels)
  for (const name of [
    'проспект Ленина',
    'улица Солнечная Поляна',
    'улица Юрина',
    'улица Попова',
    'Павловский тракт',
  ])
    assert(index.get(name)?.length)
  for (const [, points] of labels)
    assert(points.length && points.every((p) => p.every(Number.isFinite)))
})
test('Разметка улиц содержит только конечные координаты и ненулевые отрезки', () => {
  let count = 0
  for (const [x, z] of tiles) {
    const { road = [] } = JSON.parse(file(x + '_' + z + '.json'))
    for (const segment of road) {
      const [u, v, a, b, width] = segment
      assert(segment.every(Number.isFinite) && Math.hypot(u - a, v - b) > 0 && width > 0)
      count++
    }
  }
  assert(count > 44000)
})

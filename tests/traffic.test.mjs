import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Grid, Traffic, overlap, signal } from '../src/traffic.ts'
const tile = (id) =>
  JSON.parse(fs.readFileSync(new URL('../public/city/' + id + '.json', import.meta.url)))
const scene = (lanes, parked = []) => ({ lanes, parked, lights: [], benches: [], signals: [] })
function verify(sim) {
  for (const fleet of sim.fleets)
    for (const { drivers } of fleet.blocks)
      for (const { pose } of drivers)
        if (pose) {
          assert(!sim.grid.busy(pose, pose), 'Нарушена дистанция возле ' + pose.x + ', ' + pose.z)
        }
}
test('Проверка габаритов учитывает поворот кузова и высоту моста', () => {
  const a = { x: 0, z: 0, y: 0, c: 1, s: 0 }
  assert(overlap(a, { ...a, x: 3, c: 0, s: 1 }))
  assert(!overlap(a, { ...a, z: 3.5 }))
  assert(!overlap(a, { ...a, y: 10 }))
})
test('На красный машина останавливается перед перекрёстком, на зелёный трогается', () => {
  const sim = new Traffic()
  const { blocks } = sim.add(
    scene([
      [
        [
          [0, 0],
          [90, 0],
        ],
        [[32, 1]],
        11,
      ],
    ]),
    1,
  )
  const car = blocks[0].drivers[0]
  for (let i = 1; i <= 240; i++) sim.tick(i * 0.05)
  assert.equal(signal(sim.time, 1), 0)
  assert.equal(car.distance, 32)
  assert.equal(car.speed, 0)
  for (let i = 241; i <= 320; i++) sim.tick(i * 0.05)
  assert.equal(signal(sim.time, 1), 2)
  assert(car.distance > 36)
})
test('Встречные и поперечные потоки сохраняют дистанцию на стыке участков', () => {
  const sim = new Traffic()
  const a = sim.add(
    scene([
      [
        [
          [-92, 0],
          [90, 0],
        ],
        [[84, 0]],
        11,
      ],
      [
        [
          [90, 3.8],
          [-90, 3.8],
        ],
        [],
        11,
      ],
    ]),
    1,
  )
  const b = sim.add(
    scene(
      [
        [
          [
            [0, -92],
            [0, 92],
          ],
          [[84, 1]],
          11,
        ],
      ],
      [[45, 0, Math.PI / 2, 1]],
    ),
    1,
  )
  for (let i = 1; i <= 1000; i++) {
    sim.tick(i * 0.05)
    const cars = [...a.blocks, ...b.blocks].flatMap((b) => b.drivers.map((d) => d.pose)).filter(Boolean)
    assert(cars.length >= 4)
    for (const [j, p] of cars.entries())
      for (const q of [...cars.slice(j + 1), ...b.fixed]) assert(!overlap(p, q))
  }
  sim.drop(b)
  sim.drop(a)
  assert.equal(sim.grid.cells.size, 0)
})
test('Все припаркованные машины в городе размещены с зазором между кузовами', () => {
  const grid = new Grid()
  let count = 0
  for (const key of tile('index').tiles) {
    const area = tile(key.join('_')).street
    if (!area) continue
    for (const [x, z, a] of area.parked) {
      const p = { x, z, c: Math.cos(a), s: Math.sin(a), y: 0 }
      assert(!grid.busy(p, null))
      grid.insert(p)
      count++
    }
  }
  assert(count > 40000)
})
test('Трафик у шпилей и «Арены» при подгрузке и выгрузке соседних кварталов', () => {
  const sim = new Traffic()
  const fleets = ['0_0', '-6_0'].map((id, i) => sim.add(tile(id).street, i + 15))
  verify(sim)
  for (let i = 1; i <= 240; i++) {
    if (i === 45) fleets.push(sim.add(tile('0_1').street, 75))
    if (i === 160) sim.drop(fleets.pop())
    sim.tick(0.1 * i)
    verify(sim)
  }
  for (const fleet of fleets) sim.drop(fleet)
  assert.equal(sim.grid.cells.size, 0)
})

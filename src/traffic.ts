import { vehicleLift } from './crossing.ts'

type Pair = [number, number]
export type Lane = [Pair[], Pair[], number]
export type Street = {
  parked: number[][]
  benches: number[][]
  lights: number[][]
  signals: number[][]
  lanes: Lane[]
}
export type Pose = { x: number; z: number; c: number; s: number; y: number }
type Driver = { pose: Pose | null; distance: number; wait: number; speed: number; color: number }
type Block = { lane: Route; drivers: Driver[] }
type Fleet = { blocks: Block[]; fixed: Pose[] }
type Segment = { x: number; z: number; c: number; s: number; length: number; start: number }
export const period = 28
export function signal(t: number, phase: number) {
  const elapsed = (t + phase * period * 0.5) % period
  return elapsed < 10 ? 2 : elapsed < 12 ? 1 : 0
}

export function overlap(a: Pose, b: Pose, margin = 0.3) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  if (dx * dx + dz * dz > 64 || Math.abs(a.y - b.y) > 2.5) return false
  const co = Math.abs(a.c * b.c + a.s * b.s),
    si = Math.abs(a.c * b.s - a.s * b.c)
  // Project on both cars' longitudinal and transverse axes (separating axis theorem).
  const along = 2.62 * (1 + co) + 1.2 * si + margin,
    across = 1.2 * (1 + co) + 2.62 * si + margin
  return (
    Math.abs(dx * a.c + dz * a.s) < along &&
    Math.abs(dx * b.c + dz * b.s) < along &&
    Math.abs(dx * a.s - dz * a.c) < across &&
    Math.abs(dx * b.s - dz * b.c) < across
  )
}

export class Grid {
  cells = new Map<number, Set<Pose>>()
  key(p: Pose) {
    return Math.floor(p.x / 10) * 10000 + Math.floor(p.z / 10)
  }
  insert(p: Pose) {
    const key = this.key(p)
    let cell = this.cells.get(key)
    if (!cell) this.cells.set(key, (cell = new Set()))
    cell.add(p)
  }
  remove(p: Pose) {
    const key = this.key(p),
      cell = this.cells.get(key)
    if (cell) {
      cell.delete(p)
      if (!cell.size) this.cells.delete(key)
    }
  }
  busy(p: Pose, skip: Pose | null) {
    const k = this.key(p)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const set = this.cells.get(k + 10000 * i + j)
        if (set) for (const other of set) if (other !== skip && overlap(p, other, 0.65)) return true
      }
    return false
  }
}

class Route {
  parts: Segment[] = []
  length = 0
  speed: number
  stops: Pair[]
  constructor([points, stops, speed]: Lane) {
    this.speed = speed
    this.stops = stops
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i],
        length = Math.hypot(u - x, v - z)
      if (length < 0.1) continue
      this.parts.push({ x, z, c: (u - x) / length, s: (v - z) / length, start: this.length, length })
      this.length += length
    }
  }
  point(d: number) {
    const p = this.parts.find((p) => p.start + p.length >= d) || this.parts[this.parts.length - 1]
    const x = p.x + (d - p.start) * p.c,
      z = p.z + (d - p.start) * p.s
    return { x, z, c: p.c, s: p.s }
  }
  sample(d: number): Pose {
    const { x, z, c, s } = this.point(d)
    // Follow the chord between the front and rear axles through a bend.
    const rear = this.point(Math.max(0, d - 1.42)),
      front = this.point(Math.min(this.length, d + 1.42))
    const dx = front.x - rear.x,
      dz = front.z - rear.z,
      len = Math.hypot(dx, dz)
    return { x, z, c: len > 0.2 ? dx / len : c, s: len > 0.2 ? dz / len : s, y: vehicleLift(x, z) }
  }
}

export class Traffic {
  grid = new Grid()
  fleets = new Set<Fleet>()
  time = 0
  add(street: Street, seed: number) {
    const fixed = street.parked.map(([x, z, a]) => ({ x, z, c: Math.cos(a), s: Math.sin(a), y: 0 }))
    for (const p of fixed) this.grid.insert(p)
    // A new tile can supply a parking row just beyond a previously loaded tile boundary.
    for (const fleet of this.fleets)
      for (const { drivers } of fleet.blocks)
        for (const car of drivers) {
          if (car.pose && this.grid.busy(car.pose, car.pose)) {
            this.grid.remove(car.pose)
            car.pose = null
          }
        }
    const blocks: Block[] = []
    for (const row of street.lanes) {
      const lane = new Route(row)
      if (lane.length < 12) continue
      const drivers: Driver[] = []
      const n = Math.max(1, Math.floor(lane.length / 52))
      seed = (seed * 16807) % 2147483647
      for (let i = 0; i < n; i++) {
        const distance = ((i + seed / 2147483647) * lane.length) / n
        const pose = lane.sample(distance)
        const free = !this.grid.busy(pose, null)
        if (free) this.grid.insert(pose)
        drivers.push({
          pose: free ? pose : null,
          distance,
          wait: 0,
          speed: lane.speed,
          color: (i + seed) % 16,
        })
      }
      blocks.push({ lane, drivers })
    }
    const fleet = { blocks, fixed }
    this.fleets.add(fleet)
    return fleet
  }
  drop(fleet: Fleet) {
    for (const p of fleet.fixed) this.grid.remove(p)
    for (const { drivers } of fleet.blocks)
      for (const car of drivers) if (car.pose) this.grid.remove(car.pose)
    this.fleets.delete(fleet)
  }
  tick(t: number) {
    // Short substeps keep a proposed move smaller than the clearance margin, even at low frame rates.
    let dt = Math.min(0.12, Math.max(0, t - this.time))
    this.time = t
    while (dt > 0.000001) {
      const step = Math.min(0.05, dt)
      dt -= step
      for (const fleet of this.fleets)
        for (const { lane, drivers } of fleet.blocks)
          for (const car of drivers) {
            let target = lane.speed
            for (const [d, phase] of lane.stops) {
              if (signal(t - dt, phase) !== 2 && car.distance <= d + 0.001)
                target = Math.min(
                  target,
                  Math.sqrt(Math.max(0, 7 * (d - car.distance))),
                  (d - car.distance) / step,
                )
            }
            const speed = Math.max(0, Math.min(target, car.speed + 3 * step))
            let next = car.distance + speed * step
            if (next >= lane.length) next = 0
            const p = lane.sample(next)
            if (this.grid.busy(p, car.pose)) {
              car.speed = 0
              car.wait += step
              if (car.wait > 24) {
                if (car.pose) this.grid.remove(car.pose)
                car.pose = null
                car.distance = 0
                car.wait = 0
              }
              continue
            }
            if (car.pose) this.grid.remove(car.pose)
            car.speed = speed
            car.wait = 0
            car.pose = p
            car.distance = next
            this.grid.insert(p)
          }
    }
  }
}

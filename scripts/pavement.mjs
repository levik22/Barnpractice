import fs from 'node:fs'
const root = process.argv[2] || '/private/tmp/barnaul-vector'
const widths = {
  primary: 13,
  trunk: 14,
  secondary: 11,
  tertiary: 10,
  minor: 7,
  residential: 7,
  service: 4,
  path: 1.75,
  transit: 3,
  rail: 3,
}
const area = JSON.parse(fs.readFileSync(root + '/features.json'))
function inside(ring, x, y) {
  let flag = false
  for (let k = 0, last = ring.length - 1; k < ring.length; last = k++) {
    const [u, v] = ring[k],
      [a, b] = ring[last]
    if (v > y !== b > y && x < ((a - u) * (y - v)) / (b - v) + u) flag = !flag
  }
  return flag
}
let n = 0
for (const { i, j, limit, r, x, z } of area) {
  const road = []
  for (const [kind, path, bridge] of r) {
    if (bridge || !widths[kind] || kind === 'path' || kind === 'transit' || kind === 'rail') continue
    for (let m = 1; m < path.length; m++) {
      const [u, v] = path[m - 1],
        [a, b] = path[m]
      if (Math.hypot(u - a, v - b) < 4) continue
      const middle = [(u + a) / 2, (v + b) / 2]
      if (
        !limit.some((r) => inside(r, ...middle)) &&
        !limit.some((r) => inside(r, u, v) || inside(r, a, b))
      )
        continue
      road.push([u, v, a, b, widths[kind]])
    }
  }
  if (!road.length) continue
  const file = 'public/city/' + i + '_' + j + '.json'
  const data = JSON.parse(fs.readFileSync(file))
  fs.writeFileSync(file, JSON.stringify({ ...data, road }))
  n += road.length
}
console.log(n, 'street segments')

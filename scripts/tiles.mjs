import { VectorTile } from '@mapbox/vector-tile'
import Pbf from 'pbf'
import fs from 'node:fs'
const root = process.argv[2] || '/private/tmp/barnaul-vector'
export function* features() {
  const { tiles } = JSON.parse(fs.readFileSync(root + '/extent.json'))
  for (const [i, j] of tiles) {
    const tile = new VectorTile(
      new Pbf(fs.readFileSync(root + '/' + (12004 + i) + '-' + (5310 + j) + '.pbf')),
    )
    for (const [key, layer] of Object.entries(tile.layers)) {
      for (let f = 0; f < layer.length; f++) {
        const a = layer.feature(f)
        const rings = a
          .loadGeometry()
          .map((r) =>
            r.map((p) => [
              Math.round((i + p.x / layer.extent) * 1458),
              Math.round((j + p.y / layer.extent) * 1458),
            ]),
          )
        yield [key, a.properties, rings, a.id, i, j, a.type]
      }
    }
  }
}

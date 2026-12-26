import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { period, type Street } from './traffic.ts'

export function fixtures(common: string, vertex: string, uniforms: Record<string, T.IUniform>) {
  const pieces: T.BufferGeometry[] = []
  function component(shape: T.BufferGeometry, hex: number, code = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const n = g.attributes.position.count,
      color = new T.Color(hex).convertLinearToSRGB()
    const rgb = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) rgb.set([color.r, color.g, color.b], 3 * i)
    g.setAttribute('tint', new T.BufferAttribute(rgb, 3))
    g.setAttribute('code', new T.BufferAttribute(new Float32Array(n).fill(code), 1))
    pieces.push(g)
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, code = 0) {
    component(new T.BoxGeometry(w, h, d).translate(x, y, z), c, code)
  }
  function finish() {
    return mergeGeometries(pieces.splice(0))
  }
  const graphite = 0x3e4951
  // All models face local +x. The lamp arm reaches towards the carriageway.
  component(new T.CylinderGeometry(0.082, 0.154, 7.8, 6).translate(0, 3.98, 0), 0x63717b)
  box(0.94, 7.85, 0, 2.1, 0.145, 0.16, graphite)
  box(2.07, 7.85, 0, 1.35, 0.24, 0.68, 0x354554)
  box(2.07, 7.7, 0, 1.3, 0.14, 0.62, 0xffe6bc, 1)
  box(0, 0.39, 0, 0.4, 0.76, 0.4, graphite)
  const light = finish()
  for (const z of [-0.87, 0.87]) {
    box(0, 0.47, z, 0.57, 0.62, 0.107, graphite)
    box(-0.27, 0.91, z, 0.084, 0.77, 0.1, graphite)
  }
  for (let j = 0; j < 3; j++) {
    box(j * 0.18 - 0.15, 0.82, 0, 0.165, 0.096, 2.26, 0xb36a38)
    if (j < 2) box(-0.28, 1.09 + j * 0.18, 0, 0.09, 0.151, 2.26, 0xa75a32)
  }
  const bench = finish()
  function head(phase: number) {
    component(new T.CylinderGeometry(0.083, 0.12, 3.8, 6).translate(0, 2.03, 0), 0x677079)
    box(0, 4.1, 0, 0.55, 2.08, 0.87, 0x252b32)
    for (let i = 0; i < 3; i++) {
      const y = 4.75 - 0.65 * i
      const lens = new T.CylinderGeometry(0.247, 0.247, 0.114, 10)
        .rotateZ(-Math.PI / 2)
        .translate(0.297, y, 0)
      component(lens, [0xff3325, 0xffb716, 0x1af484][i], 2 + i + phase * 3)
      box(0.39, y + 0.285, 0, 0.37, 0.056, 0.67, 0x242a34)
    }
    return finish()
  }
  const red = head(0),
    green = head(1)
  box(0, 0.175, 0, 5.24, 0.066, 2.96, 0x878a8b)
  for (const i of [-1, 1]) box(0, 0.217, i * 1.425, 5.21, 0.02, 0.08, 0xe9e6d9)
  box(0, 0.23, 0, 4.85, 0.024, 2.26, 0x52565b)
  const spot = finish()
  component(new T.PlaneGeometry(6.88, 3.54).rotateX(-Math.PI / 2).translate(0.64, 0.154, 0), 0x878a8b)
  const apron = finish()
  const shader = new T.ShaderMaterial({
    uniforms,
    vertexShader:
      vertex +
      `
  attribute vec3 tint;
  attribute float code;
  varying vec3 base;
  varying float lamp;
  void main(){
   vec3 N=normalize(mat3(instanceMatrix)*normal);
   base=tint*(.81+.26*dot(N,normalize(vec3(-.78,1.,-.32))));
   lamp=code;
   projectWorld(modelMatrix*instanceMatrix*vec4(position,1.));
  }`,
    fragmentShader:
      common +
      `
  varying vec3 base;
  varying float lamp;
  void main(){
   vec3 rgb=base*(1.-sunShadow()*.23)*mix(vec3(1.),vec3(.25,.33,.52),dusk);
   if(lamp>.5&&lamp<1.5)rgb+=vec3(1.,.69,.32)*dusk;
   if(lamp>1.5){
    float sec=mod(clock+step(4.5,lamp)*${period / 2}.0,${period}.0);
    float phase=sec<10.?2.:sec<12.?1.:0.;
    float index=mod(floor(lamp+.5)-2.,3.);
    rgb=base*(abs(phase-index)<.5?1.88:.095);
   }
   gl_FragColor=vec4(mist(rgb),1.);
  }`,
  })
  const dummy = new T.Object3D()
  function build(street: Street) {
    const group = new T.Group()
    function batch(g: T.BufferGeometry, rows: number[][]) {
      const mesh = new T.InstancedMesh(g, shader, rows.length)
      mesh.layers.enable(2)
      rows.forEach(([x, z, a], i) => {
        dummy.position.set(x, 0, z)
        dummy.rotation.y = -a
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      if (rows.length) group.add(mesh)
      return mesh
    }
    const poles = batch(light, street.lights)
    const seats = batch(bench, street.benches)
    batch(
      red,
      street.signals.filter((p) => p[3] === 0),
    )
    batch(
      green,
      street.signals.filter((p) => p[3] === 1),
    )
    const stalls = batch(spot, street.parked)
    batch(
      apron,
      street.parked
        .filter((p) => p[4])
        .map(([x, z, a, , sign]) => [x, z, a + (sign < 0 ? Math.PI : 0)]),
    )
    return {
      group,
      lod(k: number) {
        group.visible = k > 0.6
        stalls.visible = k > 1.16
        seats.visible = k > 1.35
        poles.visible = k > 0.7
      },
      dispose() {
        for (const child of group.children) (child as T.InstancedMesh).dispose()
      },
    }
  }
  return {
    build,
    dispose() {
      for (const g of [light, bench, red, green, spot, apron]) g.dispose()
      shader.dispose()
    },
  }
}

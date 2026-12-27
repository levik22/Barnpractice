import * as T from 'three'
import type { Place } from './places.ts'

type V = [number, number, number]
type MeshData = { pos: number[]; paint: number[]; uv: number[]; face: number[]; indices: number[] }
type Sign = (
  text: string,
  x: number,
  z: number,
  y: number,
  width: number,
  height: number,
  color?: number,
) => void
const bronze = 0x886548,
  dark = 0x493b32,
  edge = 0xb49261,
  gold = 0xe3b865,
  green = 0x537065,
  stone = 0xb8a493,
  red = 0x864939,
  black = 0x494448,
  ivory = 0xe2d6c3
const tau = Math.PI * 2
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 10, 7),
  rock = new T.IcosahedronGeometry(1, 1)
const up = new T.Vector3(0, 1, 0)
const cylinder = new T.CylinderGeometry(1, 1, 1, 10)
const shapes = new Map<string, T.BufferGeometry>()
function solid(key: string, make: () => T.BufferGeometry) {
  if (!shapes.has(key)) shapes.set(key, make())
  return shapes.get(key)!
}
// Bake local primitives into the tile mesh. Sculptures share a draw call with the facades.
export function statuary(p: Place, data: MeshData, sign: Sign) {
  const { kind: k, height: H } = p
  const { pos, paint, face, uv, indices } = data
  const M = new T.Matrix4(),
    v = new T.Vector3()
  let frame = new T.Matrix4().makeRotationY(p.angle).setPosition(p.pos[0], 0, p.pos[1])
  function local(x: number, y: number, z: number, scale: number, turn: number, draw: () => void) {
    const before = frame
    frame = frame.clone().multiply(
      new T.Matrix4()
        .makeRotationY(turn)
        .scale(new T.Vector3(scale, scale, scale))
        .setPosition(x, y, z),
    )
    draw()
    frame = before
  }
  function add(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    rotation: V | T.Quaternion = [0, 0, 0],
    material = -8,
  ) {
    const n = pos.length / 3,
      attr = g.attributes.position
    const q =
      rotation instanceof T.Quaternion
        ? rotation
        : new T.Quaternion().setFromEuler(new T.Euler(...rotation))
    M.compose(new T.Vector3(x, y, z), q, new T.Vector3(w, h, d)).premultiply(frame)
    for (let i = 0; i < attr.count; i++) {
      v.fromBufferAttribute(attr, i).applyMatrix4(M)
      pos.push(v.x, v.y, v.z)
      paint.push((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
      face.push(material)
      uv.push(0, 0)
    }
    if (g.index) for (const j of g.index.array) indices.push(j + n)
    else for (let j = 0; j < attr.count; j++) indices.push(j + n)
  }
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    r: V = [0, 0, 0],
  ) => add(cube, x, y, z, w, h, d, c, r, -9)
  const oval = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c = bronze,
    r: V = [0, 0, 0],
  ) => add(sphere, x, y, z, w, h, d, c, r)
  function drum(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: number,
    top = r,
    depth = r,
    n = 24,
    mat = -9,
  ) {
    const ratio = Math.round((1000 * top) / r) / 1000
    add(
      solid('d' + n + ':' + ratio, () => new T.CylinderGeometry(ratio, 1, 1, n)),
      x,
      y + h / 2,
      z,
      r,
      h,
      depth,
      c,
      [0, 0, 0],
      mat,
    )
  }
  function rod(a: V, b: V, r: number, c = bronze, end = r) {
    const axis = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = axis.length(),
      ratio = Math.round((100 * end) / r) / 100
    const q = new T.Quaternion().setFromUnitVectors(up, axis.normalize())
    add(
      end === r ? cylinder : solid('r' + ratio, () => new T.CylinderGeometry(ratio, 1, 1, 9)),
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      length,
      r,
      c,
      q,
    )
  }
  function ring(
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    c: number,
    rot: V = [0, 0, 0],
    arc = tau,
  ) {
    const thick = Math.round((t / r) * 1000) / 1000
    add(
      solid('t' + thick + ':' + arc, () => new T.TorusGeometry(1, thick, 6, 40, arc)),
      x,
      y,
      z,
      r,
      r,
      r,
      c,
      rot,
    )
  }
  function star(x: number, y: number, z: number, r: number, c: number) {
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5
      rod([x, y, z], [x + r * Math.sin(a), y + r * Math.cos(a), z], r * 0.33, c, 0.004)
    }
  }
  function plinth(y: number, w: number, d: number, c = red) {
    const h = y - 0.21
    box(0, 0.21 + h * 0.065, 0, w * 1.3, h * 0.13, d * 1.3, black)
    box(0, 0.21 + h * 0.19, 0, w * 1.15, h * 0.12, d * 1.15, c)
    box(0, 0.21 + h * 0.57, 0, w, h * 0.64, d, c)
    if (p.sign)
      box(0, y - h * 0.372, d * 0.5 + 0.005, w * 0.904, Math.min(w * 0.215, h * 0.332), 0.012, 0x513b33)
    box(0, y - h * 0.09, 0, w * 1.05, h * 0.04, d * 1.05, black)
    box(0, y - h * 0.035, 0, w * 1.13, h * 0.07, d * 1.13, c)
    if (p.sign)
      sign(p.sign, 0, d * 0.5 + 0.016, y - h * 0.43, w * 0.8, Math.min(w * 0.125, h * 0.22), gold)
  }
  // Proportions are for a two metre standing figure with a separate articulated head and limbs.
  function head(y: number, z: number, pose: string) {
    const bearded = ['writer', 'bishop', 'sower', 'scholar'].includes(pose)
    const bald = pose === 'lenin' || pose === 'writer'
    local(0, y, z, 1, pose === 'poet' ? -0.4 : pose === 'author' ? 0.34 : -0.12, () => {
      rod([0, -0.19, -0.025], [0, -0.05, 0], 0.081, bronze, 0.09)
      oval(0, 0.017, 0, 0.129, 0.15, 0.143)
      oval(0, -0.046, 0.044, 0.111, 0.108, 0.103, bronze, [-0.12, 0, 0])
      for (const s of [-1, 1]) {
        oval(s * 0.119, -0.012, 0, 0.023, 0.047, 0.029)
        oval(s * 0.05, 0.013, 0.126, 0.043, 0.013, 0.021, bronze, [0, 0, 0.14 * s])
        oval(s * 0.051, -0.008, 0.124, 0.022, 0.008, 0.01, dark)
        oval(s * 0.059, -0.039, 0.109, 0.042, 0.024, 0.021, bronze)
      }
      rod([0, 0.023, 0.13], [0, -0.049, 0.163], 0.012, edge, 0.021)
      oval(0, -0.086, 0.137, 0.04, 0.008, 0.009, dark)
      if (bearded || pose === 'lenin') {
        oval(0, -0.078, 0.14, 0.075, 0.02, 0.018, dark)
        rod([0, -0.102, 0.067], [0, bearded ? -0.275 : -0.17, 0.109], 0.09, dark, 0.034)
      }
      if (!bald) {
        oval(0, 0.092, -0.031, 0.137, 0.084, 0.144, dark)
        if (pose === 'poet' || pose === 'guitar') oval(0, 0.022, -0.078, 0.147, 0.162, 0.113, dark)
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12,
            t = pose === 'poet' || pose === 'guitar' ? 0.042 + 0.019 * Math.cos(i * 3) : 0.026
          oval(
            Math.sin(a) * 0.117,
            0.074 + 0.042 * Math.cos(a) + 0.016 * Math.sin(i * 3),
            Math.cos(a) * 0.119 - 0.02,
            t,
            t * 1.3,
            t,
            dark,
          )
        }
      }
      if (['marshal', 'infantry', 'farmer'].includes(pose)) {
        drum(0, 0.089, 0, 0.144, 0.085, green, 0.167, 0.165, 14)
        oval(0, 0.091, 0.131, 0.15, 0.017, 0.089, dark)
        star(0, 0.131, 0.161, 0.029, gold)
      }
      if (pose === 'bishop') {
        oval(0, 0.16, 0, 0.16, 0.18, 0.17, edge)
        ring(0, 0.06, -0.165, 0.34, 0.018, gold)
        rod([0, 0.32, 0], [0, 0.415, 0], 0.012, gold)
        rod([-0.04, 0.38, 0], [0.04, 0.38, 0], 0.011, gold)
      }
    })
  }
  function person(pose: string, x: number, y: number, z: number, size: number, turn = 0) {
    local(x, y, z, size / 2, turn, () => {
      const seated = ['author', 'authorCopy', 'bench'].includes(pose)
      const bust = ['bust', 'banner', 'marshal'].includes(pose)
      const coat = ['lenin', 'poet', 'writer', 'engineer', 'infantry', 'scholar'].includes(pose)
      const skirt = ['widow', 'bishop', 'girl'].includes(pose)
      const waist = seated ? 0.59 : bust ? 0.06 : 1,
        lean = seated ? 0.12 : 0
      if (!bust) {
        for (const s of [-1, 1]) {
          const knee: V = [s * (seated ? 0.238 : 0.133), 0.55, seated ? 0.44 : s * 0.073]
          const foot: V = [s * (seated ? 0.26 : 0.142), 0.119, seated ? 0.36 : s * 0.127]
          rod([s * 0.105, waist + 0.04, 0], knee, 0.128, bronze, 0.103)
          oval(...knee, 0.105, 0.119, 0.105)
          rod(knee, foot, 0.103, bronze, 0.072)
          oval(foot[0], 0.07, foot[2] + 0.057, 0.092, 0.073, 0.178, dark, [0, s * 0.14, 0])
        }
        if (coat || skirt) {
          const hem = skirt ? 0.12 : 0.57
          drum(
            0,
            hem,
            -0.055,
            skirt ? 0.354 : 0.284,
            1.14 - hem,
            bronze,
            0.205,
            skirt ? 0.265 : 0.195,
            13,
            -8,
          )
          for (let i = -2; i <= 2; i++)
            rod(
              [i * 0.066, 1.15, 0.095],
              [i * 0.111, hem, 0.17 - 0.025 * Math.abs(i)],
              0.012,
              bronze,
              0.024,
            )
        }
      }
      drum(0, waist - 0.041, 0, bust ? 0.2 : 0.235, 0.302, bronze, 0.202, 0.16, 14, -8)
      oval(0, waist + 0.35, lean * 0.57, 0.258, 0.355, 0.216, bronze, [lean, 0, 0])
      rod([0, waist + 0.135, 0], [0, waist + 0.497, lean], 0.21, bronze, 0.243)
      if (coat || seated || pose === 'guitar') {
        for (const s of [-1, 1]) {
          box(
            0.108 * s,
            waist + 0.457,
            0.203 + lean * 0.84,
            0.098,
            0.356,
            0.049,
            pose === 'guitar' ? dark : bronze,
            [-0.06, 0.39 * s, -0.443 * s],
          )
          box(0.122 * s, waist + 0.576, 0.177 + lean, 0.129, 0.124, 0.068, edge, [0.112, 0, -0.55 * s])
        }
        if (pose === 'poet') oval(0, waist + 0.637, 0.134, 0.167, 0.076, 0.111, edge)
      }
      if (seated) oval(0, waist + 0.284, 0.212, 0.211, 0.231, 0.094)
      if (pose === 'widow') oval(0, waist + 0.79, 0, 0.209, 0.266, 0.165, dark)
      if (pose === 'sower') {
        drum(0, waist - 0.027, 0, 0.247, 0.118, dark, 0.24, 0.21)
        oval(0, waist + 0.623, 0.119, 0.184, 0.076, 0.107)
      }
      oval(0, waist + 0.559, lean, 0.303, 0.131, 0.188)
      for (const s of [-1, 1]) {
        rod(
          [s * 0.11, waist + 0.65, lean + 0.093],
          [0, waist + 0.358, lean + 0.222],
          0.041,
          bronze,
          0.009,
        )
        if (!bust) {
          let elbow: V = [s * 0.318, waist + 0.256, lean + 0.041],
            hand: V = [s * 0.282, waist - 0.04, 0.132]
          if (seated) {
            elbow = [s * 0.286, 0.839, 0.306]
            hand = [s * 0.037, 0.732, 0.55]
          }
          if (pose === 'poet') {
            elbow = [s * 0.32, 1.29, 0.155]
            hand = [-s * 0.19, 1.4 - s * 0.054, 0.259]
          }
          if (pose === 'sower' || pose === 'dance') {
            elbow = [s * 0.53, 1.47, 0.102]
            hand = [s * 0.84, 1.55 + s * 0.17, 0.19]
          }
          if (pose === 'engineer' && s === 1) {
            elbow = [0.49, 1.4, 0.155]
            hand = [0.655, 1.6, 0.38]
          }
          if (pose === 'engineer' && s === -1) hand = [-0.53, 1.14, 0.11]
          if (pose === 'guitar') {
            elbow = [s * 0.39, 1.31, 0.154]
            hand = [s * 0.255, 1.24 + s * 0.134, 0.351]
          }
          if (pose === 'farmer') {
            elbow = [s * 0.436, 1.252, 0]
            hand = [s * 0.19, 1.114, 0.176]
          }
          if (pose === 'widow' || pose === 'child') {
            hand = [-s * 0.08, 1.51, 0.271]
          }
          if (pose === 'bound') {
            elbow = [s * 0.29, 1.27, -0.11]
            hand = [s * 0.03, 1, -0.28]
          }
          if (pose === 'cart') {
            elbow = [s * 0.25, 1.24, 0.185]
            hand = [s * 0.21, 1.161, 0.56]
          }
          if (pose === 'lenin' && s === 1) hand = [0.066, 1.437, 0.25]
          if (pose === 'smith' && s === 1) {
            elbow = [0.536, 1.69, 0]
            hand = [0.562, 2.01, 0.07]
          }
          oval(s * 0.239, waist + 0.549, lean, 0.111, 0.112, 0.117)
          rod([s * 0.236, waist + 0.553, lean], elbow, 0.113, bronze, 0.088)
          oval(...elbow, 0.089, 0.092, 0.09)
          rod(elbow, hand, 0.094, bronze, 0.069)
          const cuff = hand.map((u, i) => u * 0.78 + elbow[i] * 0.22) as V
          oval(...cuff, 0.079, 0.077, 0.077)
          oval(...hand, 0.061, 0.084, 0.057, edge)
        }
      }
      for (let i = 0; i < 4; i++)
        oval(0, waist + 0.096 + i * 0.068, 0.171 + i * 0.017 + lean * 0.6, 0.016, 0.017, 0.021, edge)
      if (pose === 'writer') {
        oval(0.29, 0.92, 0.16, 0.211, 0.024, 0.194, dark, [0.58, 0, 0.7])
        oval(0.324, 0.905, 0.158, 0.135, 0.102, 0.136, dark)
        box(-0.49, 0.18, 0.225, 0.42, 0.338, 0.24, dark)
        ring(-0.49, 0.34, 0.225, 0.088, 0.015, edge, [0, 0, 0], Math.PI)
      }
      if (pose === 'infantry' || pose === 'warrior') {
        rod([-0.4, 0, 0.163], [-0.4, 1.92, 0.133], 0.028, dark)
        box(-0.4, 0.3, 0.16, 0.098, 0.6, 0.095, bronze)
        if (pose === 'warrior') oval(0.287, 1.08, 0.19, 0.321, 0.395, 0.097, edge)
      }
      if (pose === 'smith') {
        rod([0.55, 1.93, 0], [0.59, 2.34, 0.08], 0.034, dark)
        box(0.59, 2.34, 0.08, 0.28, 0.153, 0.151, bronze)
      }
      head(waist + 0.817, lean + 0.031, pose)
    })
  }
  const R = p.monument!.radius
  drum(0, 0.105, 0, R, 0.134, stone, R, R, 40, -10)
  ring(0, 0.247, 0, R * 0.925, 0.014, edge, [Math.PI / 2, 0, 0])
  function flame(x: number, y: number, z: number, r: number) {
    local(x, y, z, r, 0, () => {
      drum(0, 0, 0, 1.08, 0.14, black, 0.98)
      for (let i = 0; i < 5; i++)
        local(0, 0.15, 0, 1, (i * tau) / 5, () => rod([0, 0, 0], [0, 0, 1.062], 0.266, edge, 0))
      drum(0, 0.21, 0, 0.32, 0.16, dark, 0.392)
      for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7
        add(
          solid('flame', () => new T.ConeGeometry(1, 1, 7)),
          0.16 * Math.sin(a),
          0.584,
          0.13 * Math.cos(a),
          0.135,
          0.66 + 0.26 * Math.cos(i * 3),
          0.15,
          i % 2 ? 0xffba39 : 0xff5816,
          [0, a, 0.2],
          -11,
        )
      }
    })
  }
  if (k === 'author' || k === 'authorCopy') {
    const y = H * 0.447
    plinth(y, H * 0.59, H * 0.465, 0x684944)
    box(0, y + 0.34 * H * 0.1, -0.078 * H, 0.32 * H, 0.068 * H, 0.283 * H, black)
    add(rock, 0, y + 0.128 * H, -0.085 * H, 0.18 * H, 0.112 * H, 0.121 * H, 0x443938, [0, 0.36, 0], -9)
    person(k, 0, y + 0.065 * H, -0.065 * H, 0.61 * H, -0.13)
  } else if (k === 'sower') {
    drum(0, 0.221, 0, 4, 0.566, 0x8c6347, 3.53)
    drum(0, 0.78, 0, 3.53, 0.61, red, 3.18)
    sign(p.sign, 0, 3.4, 0.974, 3.58, 0.22, gold)
    ring(0, 4.24, -0.76, 2.88, 0.121, edge)
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        oval(
          s * (0.966 + i * 0.42),
          5.98 - 0.16 * i,
          -0.78,
          0.654,
          0.119 + 0.186 * Math.abs(Math.sin(i * 1.37)),
          0.214,
          bronze,
          [0.1, 0, -0.19 * s],
        )
        oval(s * (1.115 + i * 0.403), 5.882 - 0.147 * i, -0.65, 0.605, 0.083, 0.167, edge, [
          0,
          0,
          -0.158 * s,
        ])
      }
    person('sower', -0.39, 1.38, 0, 4.53)
    person('child', 1.073, 1.39, 0.637, 2.042, -0.61)
    oval(-0.95, 3.66, 0.47, 0.612, 0.67, 0.39)
    rod([-0.92, 3.64, 0.8], [0.08, 4.956, 0.264], 0.088, edge)
  } else if (k === 'guitar') {
    plinth(0.8, 2.02, 1.31, black)
    add(rock, 0, 1.585, -0.29, 1, 1.336, 0.564, black)
    ring(0, 2.56, -0.44, 1.352, 0.112, bronze, [0, 0, 0], Math.PI)
    for (let i = 0; i <= 26; i++) {
      const a = (Math.PI * i) / 26
      box(1.48 * Math.cos(a), 2.56 + 1.48 * Math.sin(a), -0.44, 0.17, 0.13, 0.18, edge, [0, 0, a])
    }
    for (const s of [-1, 1]) {
      rod([s * 0.613, 1.548, -0.448], [s * 1.355, 2.586, -0.447], 0.221, bronze, 0.107)
      rod([s * 0.52, 2.021, -0.51], [s * 1.178, 2.992, -0.45], 0.176, bronze, 0.032)
    }
    person('guitar', 0, 0.634, 0.086, 2.886)
    oval(-0.44, 2.197, 0.534, 0.344, 0.414, 0.114, dark)
    oval(-0.128, 2.341, 0.54, 0.303, 0.302, 0.111, dark)
    oval(-0.24, 2.31, 0.655, 0.105, 0.106, 0.019, edge)
    rod([-0.18, 2.307, 0.603], [0.977, 2.926, 0.61], 0.068, dark)
    box(0.936, 2.91, 0.612, 0.27, 0.15, 0.117, bronze, [0, 0, 0.51])
  } else if (k === 'engineer') {
    plinth(2.875, 3.714, 2.534, red)
    person(k, 0.41, 2.875, 0, 4.124)
    for (const z of [-0.51, 0.449]) {
      drum(-0.984, 2.875, z, 0.424, 2.196, green)
      for (const y of [2.91, 3.24, 4.84, 5]) drum(-0.984, y, z, 0.493, 0.122, edge)
    }
  } else if (k === 'victory') {
    box(0, 0.616, 0, 12.4, 0.8, 12.4, red)
    box(0, 1.23, 0, 10.7, 0.43, 10.7, black)
    box(0, 12.71, -1.62, 5.25, 22.58, 2.39, 0xb7afa4)
    for (const s of [-1, 1]) box(s * 2.52, 12.71, -0.396, 0.29, 22.56, 0.19, ivory)
    for (let i = 0; i < 5; i++) {
      const h = i * 3.144 + 7.61
      box(0, h, -0.33, 4.65, 3.099, 0.19, green)
      for (let j = 0; j < 3; j++) {
        const u = j * 1.285 - 1.285,
          dy = j === 1 ? 0.18 : -0.047,
          side = (j + i) % 2 ? -1 : 1
        oval(u, h + 0.625 + dy, -0.092, 0.358, 0.438, 0.194, bronze)
        oval(u, h + 0.831 + dy, -0.081, 0.411, 0.212, 0.211, edge)
        oval(u, h - 0.258 + dy, -0.116, 0.571, 0.671, 0.192, bronze, [0, 0, 0.17 * side])
        rod([u - 0.356, h + 0.04, -0.032], [u + 0.27 * side, h - 0.416, -0.015], 0.123, edge)
        rod([u + 0.377, h + 0.07, -0.03], [u + 0.539 * side, h + 0.752, 0.025], 0.091, bronze)
      }
      box(0, h - 1.145, -0.079, 4.512, 0.086, 0.146, edge)
    }
    star(0, 22.94, -0.379, 0.752, gold)
    person('widow', -1.23, 1.446, 1.48, 5.413, 0.51)
    person('infantry', 0.635, 1.446, 1.62, 6, -0.19)
    sign(p.sign, 0, 6.214, 0.427, 4.7, 0.424, ivory)
    flame(0, 0.26, 7.61, 1.65)
  } else if (k === 'labor') {
    drum(0, 0.211, 0, 9.3, 0.512, red, 9.1)
    box(0, 1.56, 0, 7, 1.71, 4, black)
    box(0, 2.64, 0, 6.53, 0.473, 3.73, red)
    box(0, 17.716, 0, 4.41, 29.76, 2.66, 0x8d9594)
    box(0, 17.546, 1.36, 3.98, 29.32, 0.08, 0x47535b)
    for (let i = 0; i < 18; i++) box(0, 4.17 + 1.57 * i, 1.42, 3.9, 0.05, 0.058, 0x99a6b0)
    for (const a of [-1, 1]) box(2.17 * a, 17.691, 1.43, 0.151, 29.74, 0.22, ivory)
    star(0, 28.28, 1.52, 1.69, gold)
    for (let i = 0; i < 3; i++) ring(0, 20 - 3.54 * i, 1.57, 1.285, 0.136, edge)
    sign(p.sign, 0, 1.53, 7.17, 3.38, 0.537, gold)
    for (const s of [-1, 1]) box(s * 6.188, 1.734, -0.39, 4.55, 2.724, 0.591, red, [0, -s * 0.43, 0])
  } else if (k === 'tank' || k === 'bmd') {
    const y = H - 2.61
    plinth(y, 3.47, 6.63, 0x8c7c70)
    local(0, y, 0, 1, 0.28, () => {
      for (const side of [-1, 1]) {
        box(side * 1.19, 0.47, 0, 0.54, 0.934, 5.48, dark)
        for (let i = 0; i < 5; i++) {
          const z = i * 1.075 - 2.15
          rod([side * 1.428, 0.465, z], [side * 1.51, 0.465, z], 0.421, green)
          rod([side * 1.49, 0.465, z], [side * 1.53, 0.465, z], 0.145, dark)
        }
        box(side * 1.21, 0.999, 0, 0.69, 0.102, 5.792, green)
      }
      box(0, 0.881, 0, 2.34, 1.139, 5.403, 0x435441)
      box(0, 1.074, 2.528, 2.287, 0.193, 1.178, green, [0.727, 0, 0])
      drum(0, 1.46, 0, 1.098, 0.829, green, 0.831, 1.351, 10)
      drum(0.369, 2.291, -0.346, 0.413, 0.18, 0x425441)
      rod([0, 1.896, 1], [0, 2.521, 4.739], k === 'tank' ? 0.133 : 0.092, 0x4c5d48, 0.09)
      star(-0.661, 1.779, 0.99, 0.213, 0xc64431)
    })
  } else if (k === 'plane') {
    box(0, 0.432, 0, 6, 0.45, 4, red)
    rod([0, 0.6, -1], [0, 3.83, 0.2], 0.611, black, 0.34)
    const c = 0xb3c3cf
    add(
      solid('fuselage', () => new T.SphereGeometry(1, 32, 14)),
      0,
      4.42,
      0,
      0.621,
      0.71,
      5.902,
      c,
      [-0.226, 0, 0],
    )
    for (const s of [-1, 1]) {
      oval(s * 0.541, 4.658, 0.596, 0.227, 0.35, 0.951, 0x8097ad, [-0.22, 0, 0])
      local(s * 3.442, 4.407, -0.551, 0.427, 0, () => {
        for (let i = 0; i < 5; i++)
          rod([0, 0, 0], [Math.sin((i * tau) / 5), 0, Math.cos((i * tau) / 5)], 0.126, 0xb73329, 0.002)
      })
    }
    oval(0, 5.38, 1.836, 0.498, 0.479, 1.451, 0x355774, [-0.207, 0, 0])
    for (const s of [-1, 1]) {
      box(s * 2.474, 4.231, -0.227, 4.47, 0.172, 1.71, c, [-0.095, s * 0.223, s * 0.026])
      box(s * 1.085, 3.62, -4.524, 2, 0.119, 0.997, c, [0, s * 0.269, 0])
      oval(s * 4.62, 4.27, -0.723, 0.21, 0.23, 1.15, 0x42629b)
    }
    box(0, 4.52, -4.724, 0.161, 2.475, 1.291, c, [-0.45, 0, 0])
  } else if (k === 'zero' || k === 'vase') {
    let y = 0.33
    if (k === 'zero') {
      drum(0, 0.222, 0, 1.12, 0.443, red)
      drum(0, 0.66, 0, 0.366, 4.83, red)
      drum(0, 5.49, 0, 0.59, 0.22, black)
      y = 5.71
    }
    local(0, y, 0, (H - y) / 1.92, 0, () => {
      drum(0, 0, 0, 0.481, 0.42, red, 0.291)
      drum(0, 0.42, 0, 0.32, 0.93, green, 1.22)
      drum(0, 1.35, 0, 1.22, 0.47, green, 1.357)
      drum(0, 1.82, 0, 1.424, 0.1, edge)
    })
  } else if (k === 'flame' || k === 'walls') {
    if (k === 'walls')
      for (let i = -4; i <= 4; i++)
        local(0, 0, 0, 1, i * 0.26, () => box(0, H / 2, -4.03, 1.04, H, 0.49, i % 2 ? red : black))
    flame(0, 0.246, 0, 1.55)
  } else if (k === 'stone') {
    add(rock, 0, H * 0.453, 0, H * 0.456, H * 0.557, H * 0.34, stone, [0, 0.1, 0.132], -9)
    box(0, H * 0.536, H * 0.321, H * 0.425, H * 0.266, 0.043, black)
  } else if (['slab', 'plaque', 'column', 'obelisk'].includes(k)) {
    const r = Math.min(H * 0.266, 1.05)
    plinth(0.59, r * 1.95, r * 1.57, black)
    if (k === 'obelisk' || k === 'column') {
      drum(0, 0.59, 0, r, H - 1.12, stone, k === 'column' ? r * 0.84 : r * 0.37, r, 4)
      star(0, H - 0.38, 0, 0.354, gold)
    } else {
      box(0, (H + 0.59) / 2, 0, r * 1.77, H - 0.59, r * 0.658, red)
      box(0, H * 0.665, r * 0.335, r * 1.421, H * 0.299, 0.047, black)
      for (let i = 0; i < 4; i++)
        box(
          0,
          H * (0.584 + 0.044 * i),
          r * 0.335 + 0.026,
          r * (0.794 + 0.198 * (i % 2)),
          0.012,
          0.013,
          gold,
        )
    }
  } else if (['bust', 'marshal', 'banner'].includes(k)) {
    plinth(H * 0.631, H * 0.297, H * 0.286, k === 'marshal' ? red : black)
    person(k, 0, H * 0.61, 0, H * 0.75)
    if (k === 'banner')
      for (let i = -4; i <= 4; i++)
        box(i * 0.299, H * 0.712, -0.547, 0.336, 1.63 + i * 0.149, 0.277, bronze, [0, i * 0.298, 0])
  } else if (k === 'farewell') {
    drum(0, 0.21, 0, 2.3, 0.9, red, 1.82, 1.88, 8)
    person('bound', -0.162, 1.106, 0, 3.38)
    person('child', 0.437, 1.106, 0.371, 1.96, -1.76)
  } else if (k === 'bench') {
    for (const x of [-0.868, 0.868]) box(x, 0.446, 0, 0.096, 0.441, 0.456, dark)
    for (let i = 0; i < 3; i++) box(0, 0.653, i * 0.16 - 0.161, 2.237, 0.089, 0.14, bronze)
    person('bench', 0, 0.274, 0, 1.58)
  } else if (k === 'dance') {
    for (let i = 0; i < 6; i++)
      local(0, 0.23, 0, 1, (i * tau) / 6, () => person('dance', 0, 0, -1.582, 1.984))
  } else if (k === 'globe') {
    drum(0, 0.23, 0, 0.863, 0.71, red, 0.57)
    for (let i = 0; i < 6; i++) ring(0, 2.141, 0, 1.25, 0.04, edge, [0, (i * Math.PI) / 6, 0])
    for (let i = -2; i <= 2; i++)
      ring(0, 2.141 + i * 0.42, 0, Math.sqrt(1.25 ** 2 - (i * 0.42) ** 2), 0.04, edge, [
        Math.PI / 2,
        0,
        0,
      ])
    oval(0, 2.141, 0, 0.432, 0.432, 0.432, gold)
  } else if (k === 'ufo') {
    drum(0, 0.238, 0, 0.35, 1.41, black)
    oval(0, 1.96, 0, 2.6, 0.651, 2.6, 0x87a9ac)
    oval(0, 2.38, 0, 1, 0.899, 1, 0x4b6980)
    for (let i = 0; i < 15; i++)
      oval(
        2.19 * Math.sin((i * tau) / 15),
        2.295,
        2.19 * Math.cos((i * tau) / 15),
        0.104,
        0.104,
        0.104,
        gold,
      )
  } else if (['trees', 'tree', 'bird'].includes(k)) {
    for (const x of k === 'trees' ? [-0.71, 0.71] : [0]) {
      rod([x, 0.212, 0], [x, H - 0.19, 0], 0.189, bronze, 0.036)
      for (let i = 0; i < 11; i++) {
        const a = i * 2.42
        rod(
          [x, H * (0.317 + i * 0.055), 0],
          [x + Math.sin(a), H * (0.56 + 0.04 * i), Math.cos(a)],
          0.074,
          green,
          0.027,
        )
      }
    }
    if (k === 'bird') {
      oval(0.16, 1.71, 0.274, 0.189, 0.39, 0.166)
      oval(0.16, 2.124, 0.247, 0.133, 0.178, 0.14, red)
      rod([0.16, 2.127, 0.236], [0, 2.148, 0.021], 0.064, gold, 0.01)
    }
  } else if (k === 'peacock') {
    for (let i = -8; i <= 8; i++) {
      const a = i * 0.182
      const x = 1.473 * Math.sin(a),
        y = 0.828 + 1.473 * Math.cos(a)
      rod([0, 0.697, 0], [x, y, 0], 0.055, green, 0.146)
      oval(x, y, 0.08, 0.113, 0.154, 0.082, edge, [0, 0, -a])
      oval(x, y, 0.143, 0.053, 0.085, 0.025, green)
    }
    oval(0, 0.759, 0.178, 0.32, 0.489, 0.51, green)
    rod([0, 0.72, 0.44], [0, 1.57, 0.512], 0.205, green, 0.094)
    oval(0, 1.61, 0.512, 0.151, 0.144, 0.171, green)
  } else if (['elk', 'fox', 'bear', 'teddy'].includes(k)) {
    const elk = k === 'elk',
      bear = k === 'bear' || k === 'teddy'
    local(0, 0.236, 0, (H - 0.236) / (elk ? 3 : 2), -0.71, () => {
      for (const x of [-0.219, 0.219])
        for (const z of [-0.518, 0.518])
          rod([x, 0, z], [x, 1.08, z], elk ? 0.062 : bear ? 0.158 : 0.076, bronze, elk ? 0.154 : 0.173)
      oval(0, 1.095, 0, 0.426, 0.448, 0.974)
      rod([0, 1.036, 0.499], [0, 1.665, 0.881], 0.327, bronze, 0.221)
      oval(0, 1.65, 0.948, 0.31, 0.295, 0.319)
      oval(0, 1.539, 1.248, 0.183, 0.165, 0.247, edge)
      oval(0, 1.602, 1.448, 0.098, 0.075, 0.09, dark)
      for (const s of [-1, 1]) {
        oval(s * 0.168, 1.708, 1.181, 0.037, 0.036, 0.036, dark)
        rod([s * 0.172, 1.839, 0.916], [s * 0.249, 2.039, 0.944], 0.114, bronze, bear ? 0.081 : 0)
        if (elk) {
          rod([s * 0.146, 1.789, 0.899], [s * 0.838, 2.611, 0.789], 0.063, edge, 0.035)
          for (let i = 0; i < 4; i++)
            rod(
              [s * (0.321 + 0.147 * i), 2.043 + i * 0.161, 0.821],
              [s * (0.232 + 0.174 * i), 2.45 + i * 0.185, 0.813],
              0.041,
              edge,
              0.006,
            )
        }
      }
      if (k === 'fox') oval(0, 1.21, -1.054, 0.191, 0.19, 0.569, bronze, [0.48, 0, 0])
    })
  } else {
    const y =
      k === 'lenin'
        ? H * 0.42
        : k === 'poet'
          ? 0.9
          : k === 'farmer'
            ? 1.41
            : k === 'writer'
              ? 0.36
              : k === 'smith'
                ? 0.34
                : ['pupils', 'cart'].includes(k)
                  ? 0.252
                  : H * 0.233
    if (y > 0.4) plinth(y, Math.max(1.17, H * 0.327), Math.max(1, H * 0.28))
    if (k === 'pupils') {
      person('girl', -0.357, y, 0, H - y, 0.33)
      person('girl', 0.357, y, 0.173, H - y, -0.33)
    } else person(k, 0, y, 0, (H - y) * (k === 'smith' ? 0.824 : k === 'bishop' ? 0.89 : 1))
    if (k === 'cinema') {
      for (let i = -1; i <= 1; i++)
        rod(
          [0.674 + i * 0.343, 0.232, 0.078 + Math.abs(i) * 0.512],
          [0.699, 1.737, 0.376],
          0.031,
          black,
        )
      box(0.69, 1.848, 0.373, 0.385, 0.335, 0.47, dark)
      for (const z of [0.235, 0.532]) rod([0.52, 2.078, z], [0.86, 2.078, z], 0.153, bronze)
    }
    if (k === 'cart') {
      box(0, 1, 0.82, 0.643, 0.36, 0.78, green)
      rod([-0.3, 1.264, 0.512], [0.3, 1.264, 0.512], 0.024, dark)
      for (const x of [-0.26, 0.26])
        for (const z of [0.506, 1.116]) ring(x, 0.54, z, 0.265, 0.034, dark, [0, Math.PI / 2, 0])
    }
  }
}

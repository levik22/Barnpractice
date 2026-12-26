import { architecture, makeSigns, replaced } from './architecture.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Point = [number, number]
type Block = [number, Point[]]
export type City = {
  tiles: Point[]
  bounds: number[]
  outline: Point[]
  blocks: Block[][]
  labels: [string, number[][]][]
}
export const span = 1458
export const clamp = (v: number, l: number, h: number) => Math.max(l, Math.min(v, h))

// These materials operate on display colours. Keep the same sun vector as scripts/ground.mjs.
const atmosphere = `
 uniform float dusk;
 uniform float eye;
 uniform float clock;
 varying vec3 world;
 varying float depth;
 float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
 }
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 vec3 mist(vec3 rgb){
  float air=smoothstep(.95,1.63,depth/max(eye,1.));
  float farView=smoothstep(5200.,26000.,eye);
  float grey=dot(rgb,vec3(.23,.66,.11));
  rgb=mix(vec3(grey),rgb,1.09);
  rgb*=mix(vec3(1.055,1.016,.972),vec3(1.1,1.12,1.15),dusk);
  rgb*=.92+.12*noise(world.xz*.0016);
  rgb+=farView*dusk*vec3(.058,.096,.135);
  return mix(rgb,mix(vec3(.84,.9,.98),vec3(.11,.18,.32),dusk),air*.48);
 }
`
const worldVertex = `
 varying vec3 world;
 varying float depth;
 void projectWorld(vec4 pos){
  world=pos.xyz;
  vec4 view=viewMatrix*pos;
  depth=-view.z;
  gl_Position=projectionMatrix*view;
 }
`
const wallVertex =
  worldVertex +
  `
 attribute vec3 paint;
 attribute float face;
 varying vec3 albedo;
 varying float side;
 varying vec2 coord;
 void main(){
  coord=uv;
  albedo=paint;
  side=face;
  projectWorld(modelMatrix*vec4(position,1.));
 }
`
const wallFragment =
  atmosphere +
  `
 varying vec3 albedo;
 varying float side;
 varying vec2 coord;
 uniform sampler2D lettering;
 void main(){
  vec3 c=albedo;
  float px=max(fwidth(coord.x),fwidth(coord.y));
  vec3 lit=vec3(0.);
  if(side< -5.5){
    c*=.98+.02*noise(world.xy*.64);
    c*=1.-.085*(1.-smoothstep(.0,.034,fract(coord.x)));
    lit=c*.18*smoothstep(.15,.92,fract(world.y*.15));
  }else if(side< -4.5){
    c*=.93+.065*sin(dot(world.xz,vec2(4.,3.)));
  }else if(side< -3.5){
    c*=1.08+.11*sin(world.x*3.+world.z*3.);
    lit=c*.56;
  }else if(side< -2.5){
    vec2 grid=fract(coord);
    vec3 pane=mix(vec3(.096,.169,.225),vec3(.44,.67,.81),smoothstep(.15,1.,grid.y)*.45+.36);
    float mullion=smoothstep(.01,.055,min(grid.x,grid.y));
    c=mix(vec3(.19,.22,.24),pane*(.81+.28*noise(world.xz*.08)),mullion);
    lit=vec3(.87,.64,.38)*mullion*(.24+.38*hash(floor(coord)));
  }else if(side< -1.5){
    vec4 ink=texture2D(lettering,coord);
    if(ink.a<.42) discard;
    c=ink.rgb*albedo;
    lit=c*.84;
  }else if(side>0.){

   vec2 pane=fract(coord);
   vec2 apartment=floor(coord);
   float rng=hash(apartment+floor(albedo.rg*20.));
   float near=1.-smoothstep(.3,1.45,px);
   float border=abs(pane.x-.5);
   float bands=smoothstep(.82,.88,pane.y);
   c*=1.-near*(.09*bands+.085*(1.-smoothstep(.01,.055,pane.x)));
   if(side>1.5 && side<2.5 && mod(apartment.x,5.)<1.)c*=vec3(.81,.8,.76);
   float win=(1.-smoothstep(.225,.285,border))*smoothstep(.17,.22,pane.y)*(1.-smoothstep(.73,.82,pane.y));
   if(side>2.5){
    float wide=side>3.5?.312:.218;
    float top=side>3.5?.87:.81;
    float trim=(1.-smoothstep(wide+.035,wide+.073,border))*smoothstep(.07,.1,pane.y)*(1.-smoothstep(top+.03,top+.085,pane.y));
    c=mix(c,vec3(.94,.88,.76),near*trim*.9);
    win=(1.-smoothstep(wide-.01,wide+.015,border))*smoothstep(.14,.16,pane.y)*(1.-smoothstep(top-.01,top+.02,pane.y));
    if(side<3.5)c*=1.-.11*float(pane.y<.09);
   }
   vec3 glass=mix(vec3(.15,.21,.26),vec3(.55,.69,.76),rng*.67+.28*pane.y);
   glass*=1.-.5*smoothstep(.62,.8,pane.y);
   glass+=.18*(1.-smoothstep(.01,.035,border));
   c=mix(c,glass*clamp(albedo.g*1.6,.6,1.),near*win);
   c*=.93+.07*near;
   c*=.64+.36*smoothstep(0.,6.,world.y);
   if(rng>.52)lit=mix(vec3(1.,.62,.24),vec3(1.,.93,.77),rng*rng)*win*(.44+.56*near)*(.45+.56*rng);
   if(near>.5){
     float balcony=float(side>1.5 && side<2.5 && mod(apartment.x,5.)<1.);
     c*=1.-.19*balcony*float(pane.y>.73);
     c+=.11*balcony*float(pane.y<.34);
   }
  }else if(side==0.){
   vec2 grid=fract(world.xz*.19);
   float grime=noise(world.xz*.6);
   c*=.97+.045*grime;
   c-=.035*float(min(grid.x,grid.y)<.04);
  }
  c=mix(c,c*vec3(.26,.32,.49)+lit,dusk);
  gl_FragColor=vec4(mist(c),1.);
 }
`
const groundFragment =
  atmosphere +
  `
 uniform sampler2D plan;
 varying vec2 vUv;
 void main(){
  vec4 sampleColor=texture2D(plan,vUv);
  if(sampleColor.a<.45)discard;
  vec3 c=sampleColor.rgb;
  float grain=hash(floor(world.xz*1.5));
  float close=1.-smoothstep(800.,3500.,eye);
  float green=smoothstep(.017,.08,c.g-c.r)*smoothstep(.01,.08,c.g-c.b);
  c+=close*(grain-.5)*.043;
  c+=green*vec3(-.045,.02,-.018);
  c+=green*.12*(noise(world.xz*.027)-.55);
  c+=green*.045*(noise(world.xz*.26)-.55);
  vec3 lamp=vec3(0.);
  if(c.b-c.r>.19&&c.g-c.r>.16){
   vec2 p=world.xz*.022;
   float f=noise(p+clock*.05);
   c=mix(vec3(.045,.32,.46),vec3(.2,.62,.7),.26+f*.55);
   c+=.18*close*smoothstep(.68,.89,noise(p*vec2(5.,30.)+f*3.+clock*.17));
  }else{
   float road=(1.-smoothstep(.05,.12,abs(c.r-c.g)+abs(c.b-c.g)))*(1.-smoothstep(.32,.54,c.g));
   float pool=noise(world.xz*.056);
   lamp=vec3(.93,.52,.19)*(road*.62+.06)*pool*pool;
  }
  c=mix(c,c*vec3(.23,.31,.47)+lamp,dusk);
  gl_FragColor=vec4(mist(c),1.);
 }
`
const treeVertex =
  worldVertex +
  `
 varying vec3 albedo;
 void main(){
  vec3 N=normalize(mat3(instanceMatrix)*normal);
  float sunlight=dot(N,normalize(vec3(-.78,1.,-.32)));
  float light=(.92+.34*sunlight)*(.77+.34*position.y);
  albedo=instanceColor*light;
  if(position.y<-.94)albedo=vec3(.26,.205,.135);
  projectWorld(modelMatrix*instanceMatrix*vec4(position,1.));
 }
`
const treeFragment =
  atmosphere +
  `
 varying vec3 albedo;
 void main(){
  vec3 c=albedo+vec3(.115,.12,.065)*(noise(world.xz*1.4+world.y)-.45);
  gl_FragColor=vec4(mist(c*mix(vec3(1.),vec3(.17,.26,.46),dusk)),1.);
 }
`
function rgb(hex: number) {
  return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
}
function rng(seed: number) {
  let n = seed
  return () => {
    n = (n * 16807) % 2147483647
    return n / 2147483647
  }
}
const homes = [
  0xe4ccad, 0xe6ded0, 0xf0dfc8, 0xc98261, 0xe9c69e, 0xd1dad6, 0xe0b59b, 0xf3ecd9, 0xc6ced4, 0xdedacc,
  0xce9978,
]
const shingles = [0x86594a, 0x829293, 0x896e5e, 0x557882, 0xaa654e, 0xa29178, 0x636e70]
const tops = [0x93999a, 0x9ca5a9, 0xb7b9b7, 0x92908b, 0xd8d4c6, 0x8c939b, 0xbfb8ab]
export function structures(city: City, tile: number) {
  const blocks = city.blocks[tile],
    seed = tile + 47
  const random = rng(seed),
    pick = (set: number[]) => set[Math.floor(random() * set.length)]
  const pos: number[] = [],
    paint: number[] = [],
    uv: number[] = [],
    face: number[] = [],
    indices: number[] = []
  function vertex(
    p: Point,
    h: number,
    color: number[],
    light: number,
    u: number,
    v: number,
    side: number,
  ) {
    pos.push(p[0], h, p[1])
    paint.push(color[0] * light, color[1] * light, color[2] * light)
    uv.push(u, v)
    face.push(side)
  }
  function wall(p: Point, q: Point, y0: number, y1: number, color: number[], kind: number) {
    const n = pos.length / 3,
      dx = q[0] - p[0],
      dz = q[1] - p[1],
      length = Math.hypot(dx, dz)
    if (length < 0.1) return
    const shade = 0.79 + (0.31 * (-dz * 0.91 + dx * 0.41)) / length
    const columns = Math.max(1, Math.round(length / 3.5)),
      floors = Math.max(1, Math.round((y1 - y0) / 3.65))
    vertex(p, y0, color, shade, 0, 0, kind)
    vertex(q, y0, color, shade, columns, 0, kind)
    vertex(p, y1, color, shade, 0, floors, kind)
    vertex(q, y1, color, shade, columns, floors, kind)
    indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
  }
  const lip = rgb(0xebe6d9),
    units = rgb(0xbeb9ad)
  for (const [id, [height, ring]] of blocks.entries()) {
    if (replaced.has(tile + '.' + id)) continue
    if (ring.length < 3) continue
    const main = Math.hypot(ring[0][0] - 387, ring[0][1] - 1231) < 2
    const h = clamp(height, 3, 110) * 1.12
    const low = h < 7
    const facade = rgb(main ? 0x9abad8 : pick(homes)),
      roof = rgb(main ? 0x4677a4 : pick(low ? shingles : tops))
    // A low hipped roof for compact four-sided houses. Larger buildings use flat roofs.
    const sides = ring.map(([x, z], i) =>
      Math.hypot(x - ring[(i + 1) % ring.length][0], z - ring[(i + 1) % ring.length][1]),
    )
    if (low && ring.length === 4 && Math.max(...sides) < 23 && Math.min(...sides) > 4) {
      const x = ring.reduce((s, p) => s + p[0], 0) / 4,
        z = ring.reduce((s, p) => s + p[1], 0) / 4
      const rise = Math.min(3, Math.min(...sides) * 0.32)
      for (let j = 0; j < 4; j++) {
        const a = ring[j],
          b = ring[(j + 1) % 4]
        const light = 0.85 + (0.27 * (a[1] - b[1] + (b[0] - a[0]) * 0.4)) / sides[j]
        const n = pos.length / 3
        vertex(a, h, roof, light, 0, 0, -1)
        vertex(b, h, roof, light, 0, 0, -1)
        vertex([x, z], h + rise, roof, light, 0, 0, -1)
        indices.push(n, n + 1, n + 2)
        wall(a, b, 0, h, facade, 1)
      }
      continue
    }
    const faces = T.ShapeUtils.triangulateShape(
      ring.map(([x, z]) => new T.Vector2(x, z)),
      [],
    )
    const n = pos.length / 3
    for (const p of ring) vertex(p, h, roof, 1, p[0], p[1], 0)
    for (const f of faces) indices.push(n + f[0], n + f[1], n + f[2])
    const kind = random() > 0.42 ? 1 : 2
    for (let m = 0; m < ring.length; m++) {
      const p = ring[m],
        q = ring[(m + 1) % ring.length],
        dx = q[0] - p[0],
        dz = q[1] - p[1],
        d = Math.hypot(dx, dz)
      wall(p, q, 0, h, facade, d > 4 ? kind : -1)
      if (low || d < 1) continue
      wall(p, q, h - 0.48, h + 0.24, lip, -1)
      if (d < 18) continue
      // Place roof service structures along long edges, set back from the parapet.
      const a = dx / d,
        b = dz / d
      for (let t = 7 + random() * 5; t < d - 6; t += 12 + random() * 8) {
        const offset = 2 + random() * 2,
          length = 1 + random() * 3,
          top = h + 1 + random() * 1.7
        const corner = (u: number, v: number): Point => [
          p[0] + (t + u) * a - b * (offset + v),
          p[1] + (t + u) * b + a * (offset + v),
        ]
        const box = [corner(0, 0), corner(length, 0), corner(length, 2), corner(0, 2)]
        const m = pos.length / 3
        for (const point of box) vertex(point, top, lip, 0.94, 0, 0, -1)
        indices.push(m, m + 1, m + 2, m, m + 2, m + 3)
        for (let k = 0; k < 4; k++) wall(box[k], box[(k + 1) % 4], h, top, units, -1)
      }
    }
  }
  architecture(tile, city, { pos, paint, uv, face, indices })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('paint', new T.Float32BufferAttribute(paint, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('face', new T.Float32BufferAttribute(face, 1))
  g.setIndex(indices)
  return g
}
export function scenery() {
  const dusk = { value: 0 },
    eye = { value: 1000 },
    clock = { value: 0 }
  const lettering = makeSigns()
  const uniforms = { dusk, eye, clock, lettering: { value: lettering } }
  const facade = new T.ShaderMaterial({
    uniforms,
    vertexShader: wallVertex,
    fragmentShader: wallFragment,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const leaves = new T.ShaderMaterial({
    uniforms,
    vertexShader: treeVertex,
    fragmentShader: treeFragment,
  })
  const crown = new T.IcosahedronGeometry(1, 0)
  const vertices = crown.getAttribute('position')
  for (let j = 0; j < vertices.count; j++) {
    const x = vertices.getX(j),
      y = vertices.getY(j),
      z = vertices.getZ(j)
    const r = 1 + 0.09 * Math.sin(x * 11 + y * 15 + z * 9)
    vertices.setXYZ(j, x * r, y * r, z * r)
  }
  crown.computeVertexNormals()
  const body = mergeGeometries([
    new T.BoxGeometry(4.6, 1.15, 2.1),
    new T.BoxGeometry(2.6, 0.74, 1.91).translate(0, 0.84, 0),
  ])
  const enamel = new T.ShaderMaterial({
    uniforms,
    vertexShader:
      worldVertex +
      `
 varying vec3 tint;
 varying vec3 coord;
 void main(){
   coord=position;
   tint=pow(instanceColor,vec3(.455));
   if(position.y>.65&&position.y<1.17)tint=vec3(.08,.14,.21);
   tint*=.8+.22*normal.y;
   projectWorld(modelMatrix*instanceMatrix*vec4(position,1.));
 }`,
    fragmentShader:
      atmosphere +
      `
 varying vec3 tint;
 varying vec3 coord;
 void main(){
   vec3 c=tint;
   if(coord.y>.6 && coord.y<1.14)c=vec3(.08,.15,.22);
   c*=mix(1.,.47,dusk);
   if(abs(coord.x)>1.94 && abs(coord.z)>.52 && coord.y>-.2)c+=dusk*(coord.x>0.?vec3(1.,1.,.8):vec3(1.,.18,.03));
   gl_FragColor=vec4(mist(c),1.);
 }`,
  })
  const glow = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader:
      worldVertex +
      `
  uniform float dusk;
  void main(){ projectWorld(modelMatrix*vec4(position,1.));gl_PointSize=clamp(12400./depth,1.,58.)*dusk;}
 `,
    fragmentShader: `
  uniform float dusk;
  void main(){
    float d=distance(gl_PointCoord,vec2(.5));
    float glow=pow(max(0.,1.-d*2.),3.);
    gl_FragColor=vec4(vec3(1.,.6,.19)*glow+vec3(.75,.79,.78)*(1.-smoothstep(.02,.11,d)),dusk*.94);
  }
 `,
  })
  const groundPlane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  function ground(tex: T.Texture, x: number, z: number, width: number, height: number) {
    tex.anisotropy = 4
    const material = new T.ShaderMaterial({
      uniforms: { ...uniforms, plan: { value: tex } },
      vertexShader:
        worldVertex +
        `
   varying vec2 vUv;
   void main(){vUv=uv;projectWorld(modelMatrix*vec4(position,1.));}`,
      fragmentShader: groundFragment,
    })
    const mesh = new T.Mesh(groundPlane, material)
    mesh.scale.set(width, 1, height)
    mesh.position.set(x + width / 2, 0, z + height / 2)
    return mesh
  }
  function detail(
    tex: T.Texture,
    x: number,
    z: number,
    trees: number[][],
    routes: number[][],
    seed: number,
  ) {
    const tile = ground(tex, x, z, span, span)
    tile.position.y = 0.12
    const random = rng(seed),
      dummy = new T.Object3D(),
      color = new T.Color()
    trees = trees.filter(
      ([u, v]) =>
        Math.hypot(u - 2414, v - 3636) > 35 &&
        Math.hypot(u - 1631, v - 3138) > 7 &&
        Math.hypot(u - 16, v - 851) > 12,
    )
    const canopy = new T.InstancedMesh(crown, leaves, trees.length)
    const greens = [0x6a9c39, 0x85ab48, 0x90ae42, 0x4a873e, 0x397649, 0x669739, 0x639450, 0x96b43c]
    trees.forEach(([u, v, s, pine], j) => {
      const r = s / 10
      dummy.position.set(u, r * 1.48, v)
      dummy.rotation.y = random() * 6
      dummy.scale.set(r, pine ? r * 2 : r * 1.33, r)
      dummy.updateMatrix()
      canopy.setMatrixAt(j, dummy.matrix)
      color.set(pine ? 0x367855 : greens[Math.floor(random() * greens.length)]).convertLinearToSRGB()
      canopy.setColorAt(j, color)
    })
    const paths = routes.flatMap((route) =>
      Array.from(
        { length: Math.min(14, Math.ceil(Math.hypot(route[2] - route[0], route[3] - route[1]) / 50)) },
        () => route,
      ),
    )
    const lights: number[] = []
    for (const [x, z, u, v] of routes) {
      const length = Math.hypot(u - x, v - z)
      for (let t = 12; t < length; t += 32) {
        const a = (u - x) / length,
          b = (v - z) / length
        const px = x + a * t + b * 6,
          pz = z + b * t - a * 6
        if (
          px >= tile.position.x - span / 2 &&
          px < tile.position.x + span / 2 &&
          pz >= tile.position.z - span / 2 &&
          pz < tile.position.z + span / 2
        )
          lights.push(px, 6, pz)
      }
    }
    const lamps = new T.Points(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lights, 3)),
      glow,
    )
    const cars = new T.InstancedMesh(body, enamel, paths.length)
    const colors = [0xf1eddf, 0xe3b032, 0x253346, 0x28598d, 0xc43828, 0xedeef1, 0x95afb6, 0x394550]
    paths.forEach((_, j) => cars.setColorAt(j, color.set(colors[j % colors.length])))
    function drive(t: number) {
      paths.forEach(([a, b, u, v], j) => {
        const angle = Math.atan2(v - b, u - a),
          dir = j % 2 ? 1 : -1
        let f = ((t * (7 + (j % 4))) / Math.hypot(v - b, u - a) + j * 0.391) % 1
        if (dir === -1) f = 1 - f
        dummy.position.set(
          a + (u - a) * f - Math.sin(angle) * 2 * dir,
          1.1,
          b + (v - b) * f + Math.cos(angle) * 2 * dir,
        )
        dummy.rotation.y = -angle
        dummy.scale.set(1.13, 1.05, 1.1)
        dummy.updateMatrix()
        cars.setMatrixAt(j, dummy.matrix)
      })
      cars.instanceMatrix.needsUpdate = true
    }
    return {
      tile,
      canopy,
      cars,
      lamps,
      drive,
      dispose() {
        lamps.geometry.dispose()
        tex.dispose()
        tile.material.dispose()
        canopy.dispose()
        cars.dispose()
      },
    }
  }
  return {
    ground,
    detail,
    facade,
    dusk,
    clock,
    eye,
    dispose() {
      facade.dispose()
      lettering.dispose()
      leaves.dispose()
      crown.dispose()
      groundPlane.dispose()
      body.dispose()
      enamel.dispose()
      glow.dispose()
    },
  }
}

import { statues, monumentView } from './places.ts'
import { fixtures } from './furniture.ts'
import { Traffic, type Street } from './traffic.ts'
import { streets, streetSurface, asphalt } from './pavement.ts'
import { lighting, occlusion, river } from './light.ts'
import { bridgeAngle, bridgeLength, deck, vehicleLift } from './crossing.ts'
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
  corrections?: Record<string, Point[][][]>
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
 ${occlusion}
 float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
 }
 float grainAt(vec2 p){
  float fade=1.-smoothstep(.38,1.45,max(fwidth(p.x),fwidth(p.y)));
  return (hash(floor(p))-.5)*fade;
 }
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 vec3 mist(vec3 rgb){
  float air=smoothstep(1.02,1.94,depth/max(eye,1.));
  float farView=smoothstep(5200.,26000.,eye);
  float grey=dot(rgb,vec3(.23,.66,.11));
  rgb=mix(vec3(grey),rgb,1.015);
  rgb*=mix(vec3(1.042,1.018,.971),vec3(1.1,1.12,1.15),dusk);
  rgb*=.92+.12*noise(world.xz*.0016);
  rgb+=farView*dusk*vec3(.058,.096,.135);
  rgb=(rgb-.42)*(1.07-.06*dusk)+.42;
  rgb=mix(rgb,vec3(.73,.83,.92),.033*(1.-dusk));
  return mix(rgb,mix(vec3(.80,.872,.95),vec3(.11,.18,.32),dusk),air*.54);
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
  if(side < -7.5){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 V=normalize(cameraPosition-world);
    vec3 L=normalize(vec3(-.72,1.,.51));
    float diff=max(0.,dot(n,L));
    float spec=pow(max(0.,dot(n,normalize(L+V))),16.);
    float metal=step(-8.5,side);
    float patina=noise((world.xz+world.y*.53)*4.);
    c*=.65+.46*diff+.10*n.y+.077*patina;
    c+=mix(vec3(.053,.108,.122),vec3(.39,.331,.222),diff)*metal*(.18+.82*spec);
    c+=.047*grainAt(world.xz*32.+world.y*16.);
    if(side< -10.5){
      c=albedo*(1.19+.23*sin(world.y*11.-clock*4.));
      lit=c;
    }else if(side< -9.5){
      vec2 p=world.xz*vec2(1.62,2.4);
      p.x+=.5*mod(floor(p.y),2.);
      vec2 d=abs(fract(p)-.5);
      float seam=smoothstep(.462,.499,max(d.x,d.y))*(1.-smoothstep(.05,.4,fwidth(p.y)));
      c*=.985-.19*seam-.079*noise(floor(p));
    }else{
      lit=c*vec3(.82,.56,.32)*(.64+.46*diff);
    }
  }else if(side< -6.5){
    float u=dot(world.xz-vec2(2608.,3581.),vec2(.87252,.4886));
    float v=dot(world.xz-vec2(2608.,3581.),vec2(-.4886,.87252));
    float pool=exp(-pow(abs(mod(u+15.76,31.516)-15.76)*.11,2.));
    lit=vec3(.96,.54,.25)*(.09+pool*.52)*(1.-smoothstep(6.,15.,abs(v)));
    c+=.06*grainAt(world.xz*4.);
  }else if(side< -5.5){
    c*=.98+.02*noise(world.xy*.64);
    c*=1.-.085*(1.-smoothstep(.0,.034,fract(coord.x)));
    lit=c*.18*smoothstep(.15,.92,fract(world.y*.15));
  }else if(side< -4.5){
    c*=.93+.065*sin(dot(world.xz,vec2(4.,3.)))*(1.-smoothstep(.16,.6,fwidth(world.x)+fwidth(world.z)));
  }else if(side< -3.5){
    c*=1.08+.11*sin(world.x*3.+world.z*3.)*(1.-smoothstep(.25,1.1,fwidth(world.x+world.z)));
    lit=c*.56;
  }else if(side< -2.5){
    vec2 grid=fract(coord);
    vec3 pane=mix(vec3(.096,.169,.225),vec3(.44,.67,.81),smoothstep(.15,1.,grid.y)*.45+.36);
    float mullion=mix(.89,smoothstep(.01,.055,min(grid.x,grid.y)),1.-smoothstep(.15,.55,px));
    c=mix(vec3(.19,.22,.24),pane*(.81+.28*noise(world.xz*.08)),mullion);
    lit=vec3(.87,.64,.38)*mullion*(.24+.38*mix(hash(floor(coord)),.5,smoothstep(.18,.6,px)));
  }else if(side< -1.5){
    vec4 ink=texture2D(lettering,coord);
    if(ink.a<.42) discard;
    c=ink.rgb*albedo;
    lit=c*.84;
  }else if(side>0.){

   vec2 pane=fract(coord);
   vec2 apartment=floor(coord);
   float rng=hash(apartment+floor(albedo.rg*20.+.0003));
   float near=1.-smoothstep(.18,.69,px);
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
   float aa=clamp(px*.44,.018,.23);
   float horizontal=1.-smoothstep(.26-aa,.26+aa,border);
   float vertical=smoothstep(.18-aa,.18+aa,pane.y)*(1.-smoothstep(.77-aa,.77+aa,pane.y));
   win=mix(win,horizontal*vertical,smoothstep(.045,.17,px));
   c=mix(c,glass*clamp(albedo.g*1.6,.6,1.),near*win);
   c*=.93+.07*near;
   c*=.64+.36*smoothstep(0.,6.,world.y);
   if(rng>.52)lit=mix(vec3(1.,.62,.24),vec3(1.,.93,.77),rng*rng)*win*near*(.45+.56*rng);
   lit+=vec3(.113,.091,.068)*(1.-near);
   if(near>.5){
     float balcony=float(side>1.5 && side<2.5 && mod(apartment.x,5.)<1.)*smoothstep(.5,.8,near);
     c*=1.-.19*balcony*float(pane.y>.73);
     c+=.11*balcony*float(pane.y<.34);
   }
  }else if(side==0.){
   vec2 grid=fract(world.xz*.19);
   float grime=noise(world.xz*.6);
   c*=.97+.045*grime;
   c-=.035*(1.-smoothstep(.01,.055,min(grid.x,grid.y)))*(1.-smoothstep(.16,1.4,px));
  }
  float shade=sunShadow();
  c*=mix(vec3(1.),vec3(.66,.735,.84),shade);
  c*=.93+.07*smoothstep(.2,4.7,world.y);
  c*=.985+.03*noise((world.xz+world.y*.7)*2.3);
  if(side>2.5||(side< -4.5&&side> -7.5)){
    float accent=side>3.5?.22:.38;
    float uplight=1.-smoothstep(0.,.92,abs(sin((world.x+world.z*.71)*.49)));
    lit+=c*vec3(1.,.72,.38)*accent*(.48+.65*uplight)*(1.-smoothstep(8.,75.,world.y));
  }
  c=mix(c,c*vec3(.26,.32,.49)+lit,dusk);
  gl_FragColor=vec4(mist(c),1.);
 }
`
const groundFragment =
  atmosphere +
  `
 ${river}
 uniform sampler2D plan;
 uniform float mapSpan;
 float wetAt(vec2 uv){
  vec3 c=texture2D(plan,uv).rgb;
  return smoothstep(.13,.25,c.b-c.r)*smoothstep(.085,.18,c.g-c.r);
 }
 varying vec2 vUv;
 void main(){
  vec4 sampleColor=texture2D(plan,vUv);
  if(sampleColor.a<.45)discard;
  vec3 c=sampleColor.rgb;
  float detail=1.-smoothstep(42.,172.,eye);
  float grain=.5+grainAt(world.xz*1.5)*(1.-detail);
  float close=1.-smoothstep(800.,3500.,eye);
  float green=smoothstep(.017,.08,c.g-c.r)*smoothstep(.01,.08,c.g-c.b);
  c+=close*(grain-.5)*.043;
  c+=green*vec3(-.045,.02,-.018);
  c+=green*.12*(noise(world.xz*.027)-.55);
  c+=green*.045*(noise(world.xz*.26)-.55);
  vec3 lamp=vec3(0.);
  vec2 rel=world.xz-vec2(2608.,3581.);
  vec2 crossway=vec2(dot(rel,vec2(.87252,.4886)),dot(rel,vec2(-.4886,.87252)));
  bool underBridge=crossway.x>97.&&crossway.x<835.&&abs(crossway.y)<19.;
  if((sampleColor.b-sampleColor.r>.17&&sampleColor.g-sampleColor.r>.11)||underBridge){
   vec2 stepUV=vec2(min(.006,10./mapSpan),0.);
   float shallows=underBridge?0.:1.-.25*(wetAt(vUv+stepUV.xy)+wetAt(vUv-stepUV.xy)+wetAt(vUv+stepUV.yx)+wetAt(vUv-stepUV.yx));
   c=water(world.xz,shallows);
   if(crossway.x>75.&&crossway.x<860.&&abs(crossway.y)<135.){
     float across=abs(crossway.y);
     float streak=exp(-abs(across-25.)*.052);
     float ripples=noise(vec2(crossway.x*.46,crossway.y*.86)+clock*.43);
     float beam=mod(crossway.x+15.76+8.*(ripples-.5),31.516)-15.76;
     float sheen=exp(-abs(beam)*.22)*streak*(.13+ripples*ripples);
     c+=dusk*sheen*vec3(.9,.49,.19);
   }
   gl_FragColor=vec4(mist(c),1.);
   return;
  }else{
   vec2 delta=1./vec2(textureSize(plan,0));
   vec3 blurred=texture2D(plan,vUv+delta).rgb+texture2D(plan,vUv-delta).rgb+
       texture2D(plan,vUv+vec2(delta.x,-delta.y)).rgb+texture2D(plan,vUv+vec2(-delta.x,delta.y)).rgb;
   c+=close*(sampleColor.rgb-blurred*.25)*.66;
   c+=close*grainAt(world.xz*6.)*.064*(1.-detail);
   if(detail>.001){
    vec2 g=world.xz*18.;
    float grass=noise(g)*.52+noise(g*vec2(2.4,.86))*.28+noise(g*.35)*.2;
    vec2 paving=fract(world.xz*vec2(1.33,1.92));
    float crack=1.-smoothstep(.0,.034,min(paving.x,paving.y));
    c+=detail*mix(vec3((grass-.52)*.1-.075*crack),vec3(.195,.22,.11)*(grass-.45)+vec3(-.034,-.012,-.024),green);
   }
   c*=mix(vec3(1.),vec3(.718,.765,.832),sunShadow());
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
  float light=(.96+.32*sunlight)*(.8+.34*position.y);
  #ifdef USE_INSTANCING_COLOR
   albedo=instanceColor*light;
  #else
   albedo=vec3(.36,.57,.27)*light;
  #endif
  if(length(position.xz)<.14&&position.y<-.49)albedo=vec3(.24,.192,.14);
  projectWorld(modelMatrix*instanceMatrix*vec4(position,1.));
 }
`
const treeFragment =
  atmosphere +
  `
 varying vec3 albedo;
 void main(){
  vec2 leaves=world.xz+vec2(world.y*.63,world.y*.83);
  float detail=noise(leaves*1.8)*.48+noise(leaves*5.7)*.32+noise(leaves*12.)*.2;
  vec3 c=mix(albedo,albedo*vec3(.65,.74,.77),sunShadow());
  c=c*vec3(.90,.958,.94)*(.68+.6*detail)+vec3(.13,.16,.098)*(detail-.36);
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
  for (const [id, [height, original]] of blocks.entries()) {
    if (replaced.has(tile + '.' + id)) continue
    const correction = city.corrections?.[tile + '.' + id]
    for (const [ring, ...holes] of correction || [[original]]) {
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
      if (
        !correction &&
        low &&
        ring.length === 4 &&
        Math.max(...sides) < 23 &&
        Math.min(...sides) > 4
      ) {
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
        holes.map((loop) => loop.map(([x, z]) => new T.Vector2(x, z))),
      )
      const n = pos.length / 3
      for (const p of holes.length ? [ring, ...holes].flat() : ring)
        vertex(p, h, roof, 1, p[0], p[1], 0)
      for (const f of faces) indices.push(n + f[0], n + f[1], n + f[2])
      const kind = random() > 0.42 ? 1 : 2
      for (let m = 0; m < ring.length; m++) {
        const p = ring[m],
          q = ring[(m + 1) % ring.length],
          dx = q[0] - p[0],
          dz = q[1] - p[1],
          d = Math.hypot(dx, dz)
        wall(p, q, 0, low || d < 1 ? h : h - 0.48, facade, d > 4 ? kind : -1)
        if (low || d < 1) continue
        wall(p, q, h - 0.48, h + 0.24, lip, -1)
        if (correction || d < 18) continue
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
  const sun = lighting()
  const uniforms = { ...sun.uniforms, dusk, eye, clock, lettering: { value: lettering } }
  const facade = new T.ShaderMaterial({
    uniforms,
    vertexShader: wallVertex,
    fragmentShader: wallFragment,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const roadSurface = new T.ShaderMaterial({
    uniforms: { ...uniforms, extent: { value: new T.Vector4() } },
    vertexShader: worldVertex + streetSurface,
    fragmentShader: atmosphere + asphalt,
    side: T.DoubleSide,
  })
  const cityObjects = fixtures(atmosphere, worldVertex, uniforms)
  const traffic = new Traffic()
  const leaves = new T.ShaderMaterial({
    uniforms,
    vertexShader: treeVertex,
    fragmentShader: treeFragment,
  })
  const crown: T.BufferGeometry = new T.IcosahedronGeometry(1, 0)
  const vertices = crown.getAttribute('position')
  for (let j = 0; j < vertices.count; j++) {
    const x = vertices.getX(j),
      y = vertices.getY(j),
      z = vertices.getZ(j)
    const r = 1 + 0.09 * Math.sin(x * 11 + y * 15 + z * 9)
    vertices.setXYZ(j, x * r, y * r, z * r)
  }
  crown.computeVertexNormals()
  const denseCrown = mergeGeometries([
    new T.IcosahedronGeometry(0.84, 1).translate(0.03, 0.24, 0),
    new T.IcosahedronGeometry(0.62, 0).translate(0.4, -0.01, -0.25),
    new T.IcosahedronGeometry(0.69, 0).translate(-0.3, -0.08, 0.27),
    new T.IcosahedronGeometry(0.58, 0).translate(-0.27, -0.05, -0.39),
    new T.CylinderGeometry(0.062, 0.103, 1.18, 6).translate(0, -0.61, 0).toNonIndexed(),
  ])
  const denseVertices = denseCrown.getAttribute('position')
  for (let i = 0; i < denseVertices.count; i++) {
    const x = denseVertices.getX(i),
      y = denseVertices.getY(i),
      z = denseVertices.getZ(i)
    const r = 1 + 0.09 * Math.sin(x * 11 + y * 15 + z * 9)
    denseVertices.setXYZ(i, x * r, y * r, z * r)
  }
  denseCrown.computeVertexNormals()
  const cabin = new T.BoxGeometry(2.83, 0.77, 1.88)
  const roofVertices = cabin.getAttribute('position')
  for (let i = 0; i < roofVertices.count; i++)
    if (roofVertices.getY(i) > 0)
      roofVertices.setXYZ(
        i,
        roofVertices.getX(i) * 0.74,
        roofVertices.getY(i),
        roofVertices.getZ(i) * 0.83,
      )
  cabin.computeVertexNormals()
  const body = mergeGeometries([
    new T.BoxGeometry(4.6, 1.02, 2.02),
    cabin.translate(-0.18, 0.82, 0),
    ...[-1.42, 1.42].map((x) =>
      new T.CylinderGeometry(0.42, 0.42, 2.12, 10).rotateX(Math.PI / 2).translate(x, -0.38, 0),
    ),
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
   #ifdef USE_INSTANCING_COLOR
    tint=pow(instanceColor,vec3(.455));
   #else
    tint=vec3(.78);
   #endif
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
   if(abs(coord.x)<1.36&&coord.y>.62)c*=.83;
   if(coord.y<-.5||abs(coord.z)>1.03)c=vec3(.075,.078,.09);
   if(coord.y>.6 && coord.y<1.14)c=vec3(.08,.15,.22);
   #ifdef PARKED
    c*=mix(1.,.32,dusk)*(1.-.33*sunShadow());
   #else
   c*=mix(1.,.47,dusk);
   if(abs(coord.x)>1.94 && abs(coord.z)>.52 && coord.y>-.2)c+=dusk*(coord.x>0.?vec3(1.,1.,.8):vec3(1.,.18,.03));
   #endif
   gl_FragColor=vec4(mist(c),1.);
 }`,
  })
  const hiddenMatrix = new T.Matrix4().makeScale(0, 0, 0)
  const parkedPaint = new T.ShaderMaterial({
    uniforms,
    defines: { PARKED: 1 },
    vertexShader: enamel.vertexShader,
    fragmentShader: enamel.fragmentShader,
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
  void main(){ projectWorld(modelMatrix*vec4(position,1.));gl_PointSize=clamp((position.y>9.?24500.:12400.)/depth,1.,58.)*dusk;}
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
      uniforms: { ...uniforms, plan: { value: tex }, mapSpan: { value: width } },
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
    street: Street = { parked: [], benches: [], lights: [], signals: [], lanes: [] },
    seed: number,
    road: number[][],
  ) {
    const tile = ground(tex, x, z, span, span)
    tile.position.y = 0.12
    tile.renderOrder = 1
    const pavement = streets(road, x, z, span, roadSurface)
    const random = rng(seed),
      dummy = new T.Object3D(),
      color = new T.Color()
    const nearby = statues.filter(
      (p) =>
        Math.abs(p.pos[0] - x - span / 2) < span / 2 + 20 &&
        Math.abs(p.pos[1] - z - span / 2) < span / 2 + 20,
    )
    const sightLines = nearby.map((p) => {
      const { pitch, angle } = monumentView(p, 390, 768)
      return {
        p,
        vx: Math.sin(angle) * Math.sin(pitch),
        vy: Math.cos(pitch),
        vz: Math.cos(angle) * Math.sin(pitch),
      }
    })
    // Keep procedural crowns out of the default views. Do this before instancing so they also
    // disappear from the shadow pass and never pop in and out on a camera turn.
    trees = trees.filter(
      ([u, v, size]) =>
        Math.hypot(u - 2414, v - 3636) > 35 &&
        !sightLines.some(({ p, vx, vy, vz }) => {
          const dx = u - p.pos[0],
            dz = v - p.pos[1],
            dy = size * 0.148 - p.height * 0.5
          if (dx * dx + dz * dz > 35 * 35) return false
          if (Math.hypot(dx, dz) < p.monument!.radius + 3.4) return true
          const t = dx * vx + dy * vy + dz * vz
          return t > 0 && Math.hypot(dx - t * vx, dy - t * vy, dz - t * vz) < size * 0.11 + 0.72
        }),
    )
    const canopy = new T.InstancedMesh(crown, leaves, trees.length)
    canopy.layers.enable(2)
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
    const clearOfStatues = ([u, v]: number[], margin: number) =>
      !nearby.some((p) => Math.hypot(u - p.pos[0], v - p.pos[1]) < p.monument!.radius + margin)
    street = {
      ...street,
      benches: street.benches.filter((b) => clearOfStatues(b, 1.2)),
      parked: street.parked.filter((b) => clearOfStatues(b, 2.7)),
    }
    const furniture = cityObjects.build(street)
    const lights: number[] = []
    for (const [u, v, a] of street.lights)
      lights.push(u + 2.07 * Math.cos(a), 7.89, v + 2.07 * Math.sin(a))
    for (let i = 0; i < 30; i++) {
      const u = (i * bridgeLength) / 30
      const a = 2608 + Math.cos(bridgeAngle) * u,
        b = 3581 + Math.sin(bridgeAngle) * u
      if (a >= x && a < x + span && b >= z && b < z + span) lights.push(a, deck(u) + 8.8, b)
    }
    const lamps = new T.Points(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lights, 3)),
      glow,
    )
    const fleet = traffic.add(street, seed)
    const drivers = fleet.blocks.flatMap((t) => t.drivers)
    const cars = new T.InstancedMesh(body, enamel, drivers.length)
    const colors = [
      0xf1eddf, 0xe3b032, 0x253346, 0x28598d, 0xc43828, 0xedeef1, 0x95afb6, 0x394550, 0xe1e0e0,
      0x9d302e, 0x535f68, 0x969da4, 0xf5f2ef, 0x474a50, 0x427180, 0xc5c4bb,
    ]
    const parked = new T.InstancedMesh(body, parkedPaint, street.parked.length)
    parked.layers.enable(2)
    if (street.parked.length) furniture.group.add(parked)
    street.parked.forEach(([u, v, a, tint], j) => {
      dummy.position.set(u, 1.04, v)
      dummy.rotation.y = -a
      dummy.scale.set(0.9 + random() * 0.17, 0.92 + random() * 0.29, 0.94 + random() * 0.09)
      dummy.updateMatrix()
      parked.setMatrixAt(j, dummy.matrix)
      parked.setColorAt(j, color.set(colors[tint]))
    })
    dummy.scale.set(1.09, 1, 1.05)
    drivers.forEach((car, i) => cars.setColorAt(i, color.set(colors[car.color])))
    function drive() {
      cars.visible = drivers.length > 0
      for (const [i, car] of drivers.entries()) {
        const p = car.pose
        if (!p) {
          cars.setMatrixAt(i, hiddenMatrix)
          continue
        }
        dummy.position.set(p.x, 1.08 + p.y, p.z)
        dummy.rotation.y = -Math.atan2(p.s, p.c)
        dummy.updateMatrix()
        cars.setMatrixAt(i, dummy.matrix)
      }
      cars.instanceMatrix.needsUpdate = true
      cars.boundingSphere = null
    }
    return {
      tile,
      canopy,
      pavement,
      props: furniture.group,
      cars,
      lamps,
      drive,
      lod(dense: boolean, k: number) {
        furniture.lod(k)
        parked.visible = k > 0.69
        pavement.visible = k > 0.78 && road.length > 0
        canopy.geometry = dense ? denseCrown : crown
      },
      dispose() {
        traffic.drop(fleet)
        furniture.dispose()
        pavement.geometry.dispose()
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
    traffic,
    detail,
    sun,
    facade,
    dusk,
    clock,
    eye,
    dispose() {
      cityObjects.dispose()
      parkedPaint.dispose()
      sun.dispose()
      denseCrown.dispose()
      facade.dispose()
      lettering.dispose()
      roadSurface.dispose()
      leaves.dispose()
      crown.dispose()
      groundPlane.dispose()
      body.dispose()
      enamel.dispose()
      glow.dispose()
    },
  }
}

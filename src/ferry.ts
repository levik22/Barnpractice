import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// A short loop between the two banks, crossing the deck between the central piers.
export function sailing(t: number) {
  const a = t * 0.013 + 0.45
  const u = 520 * Math.sin(a),
    v = 24 * Math.cos(a)
  const du = 520 * Math.cos(a),
    dv = -24 * Math.sin(a)
  return {
    x: 3019 + 0.454 * u + 0.891 * v,
    z: 3811 - 0.891 * u + 0.454 * v,
    angle: Math.atan2(-0.891 * du + 0.454 * dv, 0.454 * du + 0.891 * dv),
    speed: Math.hypot(du, dv) / 520,
  }
}
export function ferry(dusk: { value: number }, clock: { value: number }) {
  const parts: T.BufferGeometry[] = []
  function part(g: T.BufferGeometry, col: number) {
    const c = new T.Color(col).convertLinearToSRGB()
    const array = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < array.length; i += 3) array.set([c.r, c.g, c.b], i)
    g.setAttribute('color', new T.BufferAttribute(array, 3))
    parts.push(g.index ? g.toNonIndexed() : g)
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    part(new T.BoxGeometry(w, h, d).translate(x, y, z), c)
  }
  const shape = new T.Shape()
  shape.moveTo(-17, -3.6)
  shape.lineTo(9, -3.6)
  shape.quadraticCurveTo(16, -3.3, 20, 0)
  shape.quadraticCurveTo(16, 3.3, 9, 3.6)
  shape.lineTo(-17, 3.6)
  shape.closePath()
  for (const [y, h, c] of [
    [-0.25, 1.52, 0x1e4555],
    [1.27, 0.37, 0xc15339],
    [1.64, 0.42, 0xf6ebd9],
  ]) {
    part(
      new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
        .rotateX(-Math.PI / 2)
        .translate(0, y, 0),
      c,
    )
  }
  box(-1, 3.45, 0, 25, 2.85, 6.45, 0xf4eee2)
  box(-1, 3.62, 0, 24.6, 1.56, 6.62, 0x304654)
  for (let j = -13; j <= 11; j += 2) box(j, 3.62, 0, 0.24, 1.6, 6.7, 0xf8f2eb)
  box(-0.8, 5.08, 0, 26, 0.42, 7, 0xebeff1)
  box(6, 6.25, 0, 7, 2.1, 5, 0xfdf6ee)
  box(6, 6.63, 0, 7.15, 0.88, 5.22, 0x355878)
  box(6, 7.4, 0, 8, 0.35, 5.6, 0xf2f2ef)
  box(-4, 6.7, 0, 2.1, 3.2, 2.6, 0xcc5836)
  box(-4, 8.48, 0, 2.1, 0.42, 2.6, 0x252f35)
  box(2, 8.9, 0, 0.2, 5.5, 0.2, 0xdedbd6)
  box(2, 10.22, 0, 2.7, 0.18, 0.18, 0xf9eedf)
  const hull = mergeGeometries(parts)
  const paint = new T.ShaderMaterial({
    vertexColors: true,
    uniforms: { dusk },
    vertexShader: `
  varying vec3 tint;
  void main(){
    tint=color*(.79+.29*dot(mat3(modelMatrix)*normal,normalize(vec3(-.78,1.,-.32))));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
    fragmentShader: `
  uniform float dusk;
  varying vec3 tint;
  void main(){
   vec3 night=tint*vec3(.31,.39,.56);
   if(tint.b>tint.r*1.52)night=vec3(.98,.75,.41);
   gl_FragColor=vec4(mix(tint,night,dusk),1.);
  }`,
  })
  const craft = new T.Mesh(hull, paint)
  const speed = { value: 1 }
  const foam = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock, speed, dusk },
    vertexShader: `
  varying vec2 uv0;
  void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
  varying vec2 uv0;
  uniform float speed,clock,dusk;
  void main(){
   vec2 st=vec2(1.-uv0.x,abs(uv0.y-.5)*2.);
   float n=fract(sin(dot(floor(uv0*vec2(196.,83.)+vec2(clock*9.,0.)),vec2(127.1,311.7)))*973.31);
   float trail=1.-smoothstep(.02,.13+st.x*.1,abs(st.y-.02-st.x*.86-.026*sin(st.x*80.-clock*4.)));
   float churn=(1.-smoothstep(.06,.24,st.y))*step(.27,st.x);
   float a=clamp(trail+churn,0.,1.)*(1.-st.x)*smoothstep(.0,.13,st.x)*(.26+.74*n)*speed;
   gl_FragColor=vec4(mix(vec3(.86,.95,.97),vec3(.37,.54,.67),dusk),a);
  }`,
  })
  const wake = new T.Mesh(
    new T.PlaneGeometry(126, 65).rotateX(-Math.PI / 2).translate(-43, 0.3, 0),
    foam,
  )
  const group = new T.Group()
  group.add(craft, wake)
  return {
    group,
    update(t: number) {
      const point = sailing(t)
      group.position.set(point.x, 0, point.z)
      group.rotation.y = -point.angle
      craft.position.y = 0.12 * Math.sin(t * 1.1)
      craft.rotation.x = 0.021 * Math.cos(t * 1.3)
      speed.value = point.speed
    },
    dispose() {
      hull.dispose()
      paint.dispose()
      wake.geometry.dispose()
      foam.dispose()
    },
  }
}

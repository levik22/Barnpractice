import * as T from 'three'

export function streets(
  roads: number[][],
  x: number,
  z: number,
  span: number,
  material: T.ShaderMaterial,
) {
  const pos: number[] = [],
    local: number[] = [],
    indices: number[] = []
  for (const [a, b, c, d, width] of roads) {
    const dx = c - a,
      dz = d - b,
      l = Math.hypot(dx, dz),
      r = width * 0.5
    const nx = -dz / l,
      nz = dx / l
    const start = pos.length / 3
    const end = Math.min(r * 0.85, 3)
    for (const s of [-end, l + end])
      for (const offset of [-r - 0.24, r + 0.24]) {
        pos.push(a + (dx * s) / l + nx * offset, 0.21 + 0.014 * width, b + (dz * s) / l + nz * offset)
        local.push(s, offset, l, r)
      }
    indices.push(start, start + 2, start + 1, start + 2, start + 3, start + 1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('profile', new T.Float32BufferAttribute(local, 4))
  geometry.setIndex(indices)
  const mesh = new T.Mesh(geometry, material)
  mesh.onBeforeRender = () => {
    material.uniforms.extent.value.set(x, z, x + span, z + span)
    material.uniformsNeedUpdate = true
  }
  return mesh
}
export const streetSurface = `
 attribute vec4 profile;
 varying vec4 road;
 void main(){
  road=profile;
  projectWorld(modelMatrix*vec4(position,1.));
 }
`
export const asphalt = `
 varying vec4 road;
 uniform vec4 extent;
 void main(){
  if(any(lessThan(world.xz,extent.xy))||any(greaterThan(world.xz,extent.zw)))discard;
  float u=road.x,d=abs(road.y),end=min(u,road.z-u),r=road.w;
  float away=length(vec2(d,min(end,0.)));
  if(away>r+.23)discard;
  float aa=clamp(fwidth(road.y),.035,.52);
  float near=1.-smoothstep(600.,1800.,eye);
  float roadNoise=noise(world.xz*.26);
  float grain=hash(floor(world.xz*7.));
  vec3 c=mix(vec3(.44,.436,.42),vec3(.303,.326,.357),smoothstep(2.,4.,r));
  c+=(grain-.5)*.084*near+(roadNoise-.45)*.059;
  c*=1.-.09*smoothstep(r-.55,r-.23,d);
  float curb=smoothstep(r-.1-aa*.45,r+.16+aa*.35,away);
  c=mix(c,vec3(.73,.71,.67)*(.92+.08*roadNoise),curb*smoothstep(.35,2.1,end));
  if(r>3.){
    float gap=smoothstep(3.,7.,end);
    float dash=1.-smoothstep(1.7,2.1,abs(mod(u,8.5)-4.25));
    float middle=1.-smoothstep(.045,.15+aa*.38,d);
    float borders=1.-smoothstep(.042,.145+aa*.4,abs(d-r+.46));
    float white=max(middle*dash,borders*step(4.,r));
    c=mix(c,vec3(.96,.93,.84),gap*white*(.58+.3*grain));
    float rut=abs(abs(d-r*.48)-.78);
    c*=.93+.07*smoothstep(0.,.42,rut);
  }
  c*=mix(vec3(1.),vec3(.58,.65,.76),sunShadow());
  float glow=exp(-pow(abs(mod(u-12.,32.)-16.)*.129,2.));
  vec3 light=vec3(.96,.52,.245)*(.09+glow*.42)*smoothstep(2.1,4.,r)*(.43+.54*d/r);
  c=mix(c,c*vec3(.31,.36,.52)+light,dusk);
  gl_FragColor=vec4(mist(c),1.);
 }
`

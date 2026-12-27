import * as T from 'three'

// The sun's projected offset is shared with the shadows in the distant terrain atlas.
export function lighting() {
  const uniforms = {
    solarDepth: { value: null as T.DepthTexture | null },
    solarMatrix: { value: new T.Matrix4() },
    shadeWeight: { value: 0 },
    reflected: { value: null as T.Texture | null },
    reflectionWeight: { value: 0 },
    screenSize: { value: new T.Vector2() },
    texel: { value: 1 / 1536 },
    bias: { value: 0.00045 },
  }
  let shadow: T.WebGLRenderTarget | undefined, mirror: T.WebGLRenderTarget | undefined
  const sun = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 4200)
  const depth = new T.MeshDepthMaterial({
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1.35,
    polygonOffsetUnits: 1,
  })
  const reflected = new T.PerspectiveCamera()
  const flip = new T.Matrix4().makeScale(1, -1, 1)
  const center = new T.Vector3()
  let sx = Infinity,
    sz = Infinity,
    oldRadius = 0,
    previousLayers = 0
  sun.layers.set(2)
  reflected.matrixAutoUpdate = false
  reflected.layers.set(2)
  function update(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    x: number,
    z: number,
    eye: number,
    dusk: number,
    changed: boolean,
    wet: boolean,
  ) {
    renderer.getDrawingBufferSize(uniforms.screenSize.value)
    const small = renderer.domElement.clientWidth < 760
    const radius = Math.min(1536, Math.max(20, 2 ** Math.ceil(Math.log2(eye * 0.58))))
    uniforms.shadeWeight.value = (1 - T.MathUtils.smoothstep(eye, 1600, 3700)) * (1 - dusk * 0.89)
    if (uniforms.shadeWeight.value > 0) {
      if (!shadow) {
        const size = small ? 1024 : 2048
        shadow = new T.WebGLRenderTarget(size, size)
        shadow.depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType)
        uniforms.texel.value = 1 / size
      }
      if (
        changed ||
        radius !== oldRadius ||
        Math.hypot(sx - x, sz - z) > radius * 0.21 ||
        previousLayers !== scene.children.length
      ) {
        sx = x
        sz = z
        oldRadius = radius
        previousLayers = scene.children.length
        const unit = 2 * radius * uniforms.texel.value
        // Snap in the light's image plane so a pan changes shadow samples by whole texels.
        center.set(x, 0, z)
        sun.position.set(-0.78, 1, -0.32)
        sun.lookAt(0, 0, 0)
        center.applyQuaternion(sun.quaternion.clone().invert())
        center.x = Math.round(center.x / unit) * unit
        center.y = Math.round(center.y / unit) * unit
        center.applyQuaternion(sun.quaternion)
        sun.position.set(-0.78, 1, -0.32).normalize().multiplyScalar(2100).add(center)
        sun.lookAt(center)
        sun.left = -radius
        sun.right = radius
        sun.bottom = -radius
        sun.top = radius
        sun.updateProjectionMatrix()
        sun.updateMatrixWorld()
        uniforms.solarMatrix.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
        uniforms.bias.value = (Math.min(0.105, unit * 0.68) + unit * 0.65) / 4200
        scene.overrideMaterial = depth
        renderer.setRenderTarget(shadow)
        renderer.render(scene, sun)
        scene.overrideMaterial = null
        uniforms.solarDepth.value = shadow.depthTexture!
        renderer.setRenderTarget(null)
      }
    }
    uniforms.reflectionWeight.value = wet ? 1 - T.MathUtils.smoothstep(eye, 2400, 4600) : 0
    if (uniforms.reflectionWeight.value > 0) {
      const { x: w, y: h } = uniforms.screenSize.value
      const f = Math.min(0.57, 900 / Math.max(w, h))
      if (!mirror) mirror = new T.WebGLRenderTarget(1, 1)
      mirror.setSize(Math.max(1, Math.floor(w * f)), Math.max(1, Math.floor(h * f)))
      // Mirror the full camera basis across y=0. Only solid geometry appears in the reflection.
      reflected.projectionMatrix.copy(camera.projectionMatrix)
      reflected.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      reflected.matrix.multiplyMatrices(flip, camera.matrixWorld)
      reflected.matrixWorldNeedsUpdate = true
      reflected.updateMatrixWorld(true)
      renderer.setRenderTarget(mirror)
      renderer.render(scene, reflected)
      renderer.setRenderTarget(null)
      uniforms.reflected.value = mirror.texture
    }
  }
  return {
    uniforms,
    update,
    dispose() {
      mirror?.dispose()
      shadow?.dispose()
      depth.dispose()
    },
  }
}

export const occlusion = `
 uniform sampler2D solarDepth;
 uniform mat4 solarMatrix;
 uniform float shadeWeight;
 uniform float texel;
 uniform float bias;
 float sunShadow(){
   if(shadeWeight<.001)return 0.;
   vec3 s=(solarMatrix*vec4(world,1.)).xyz*.5+.5;
   vec2 rim=abs(s.xy-.5);
   float weight=shadeWeight*(1.-smoothstep(.405,.498,max(rim.x,rim.y)));
   if(weight<.001)return 0.;
   float z=s.z-bias;
   vec2 st=s.xy/texel-.5;
   vec2 f=fract(st);
   vec2 p=(floor(st)+.5)*texel;
   vec2 d=vec2(texel,0.);
   float a=step(texture2D(solarDepth,p).x,z);
   float b=step(texture2D(solarDepth,p+d.xy).x,z);
   float c=step(texture2D(solarDepth,p+d.yx).x,z);
   float e=step(texture2D(solarDepth,p+d.xx).x,z);
   return mix(mix(a,b,f.x),mix(c,e,f.x),f.y)*weight;
 }
`
export const river = `
 uniform sampler2D reflected;
 uniform float reflectionWeight;
 uniform vec2 screenSize;

 // Two intersecting wave trains. Use global metre coordinates for continuity across tile joins.
 vec3 water(vec2 pos,float shallows){
   vec3 V=normalize(cameraPosition-world);
   float t=clock;
   vec2 p=mat2(.91,-.41,.41,.91)*pos;
   float broad=noise(p*vec2(.014,.023)+t*.018);
   float narrow=noise(p*vec2(.05,.19)-vec2(t*.06,t*.23));
   float near=1.-smoothstep(600.,4500.,eye);
   vec2 q=p+vec2(broad*9.,narrow*2.7);
   vec2 waves=vec2(noise(q*vec2(.21,.6)+t*.22),noise(q.yx*vec2(.35,.051)-t*.14))-.5;
   waves+=.31*vec2(sin(q.x*.68+q.y*1.6+t),sin(q.y*1.3-q.x*.42+t*.77));
   waves+=near*.23*(vec2(noise(q*vec2(1.7,3.8)+t),noise(q*vec2(1.,4.5)-t*.86))-.5);
   vec3 N=normalize(vec3(waves.x*.115,1.,waves.y*.15));
   vec3 R=reflect(-V,N);
   float fres=pow(1.-clamp(dot(N,V),0.,1.),3.);
   vec3 bed=mix(vec3(.065,.245,.31),vec3(.145,.422,.462),broad*.76+narrow*.24);
   bed=mix(bed,vec3(.255,.535,.508),shallows*.83);
   vec3 sky=mix(vec3(.78,.87,.96),vec3(.2,.48,.68),smoothstep(.04,.95,R.y));
   float clouds=smoothstep(.35,.82,noise(R.xz*4.6+t*.002)+.22*noise(R.xz*19.));
   sky=mix(sky,vec3(.87,.884,.89),clouds*.52);
   vec3 col=mix(bed,sky,.24+.65*fres);
   col=mix(col,col*vec3(.126,.222,.327)+vec3(.01,.033,.075),dusk);
   if(reflectionWeight>.01){
    vec2 uv=gl_FragCoord.xy/screenSize+waves*vec2(.012,.036)*(.5+near*.5);
    vec4 mirror=texture2D(reflected,clamp(uv,.001,.999));
    col=mix(col,mirror.rgb,min(.9,.70+fres*.39)*reflectionWeight*mirror.a);
   }
   vec3 sun=normalize(vec3(-.78,1.,-.32));
   float spec=max(0.,dot(R,sun));
   float sparkle=pow(spec,640.)*.95+pow(spec,52.)*.21;
   float glitter=smoothstep(.51,.79,waves.y+.18*waves.x)*near;
   col+=mix(vec3(1.,.86,.59),vec3(.44,.55,.72),dusk)*(sparkle+.24*glitter)*(1.-dusk*.56);
   col+=vec3(.23,.27,.25)*shallows*smoothstep(.4,.8,narrow);
   col*=1.-.33*sunShadow();
   return col;
 }
`

"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

type Quality = "low" | "medium" | "high" | "ultra";
type AtmosphereProps = {
  progress: { current: number };
  motion: boolean;
  quality: Quality;
};

function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A tile of smooth periodic noise is shared by every cloud octave. No network
// textures are required and the fragment shader uses five filtered texture reads.
function makeCloudNoise() {
  const size = 256;
  const random = generator(0x2e3942);
  const lattice = Float32Array.from({ length: 32 * 32 }, random);
  const data = new Uint8Array(size * size);
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const sample = (x: number, y: number) => lattice[(x & 31) + (y & 31) * 32];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const lx = x / 8;
      const ly = y / 8;
      const fx = smooth(lx % 1);
      const fy = smooth(ly % 1);
      const a = Math.floor(lx);
      const b = Math.floor(ly);
      const top = THREE.MathUtils.lerp(sample(a, b), sample(a + 1, b), fx);
      const bottom = THREE.MathUtils.lerp(sample(a, b + 1), sample(a + 1, b + 1), fx);
      data[x + y * size] = Math.round(255 * THREE.MathUtils.lerp(top, bottom, fy));
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const skyVertex = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = vec4(position.xy, .999999, 1.);
  }
`;

const skyFragment = /* glsl */ `
  uniform sampler2D cloudMap;
  uniform float aspect;
  uniform float travel;
  uniform float clock;
  uniform vec2 drift;
  varying vec2 vUv;

  float noiseTex(vec2 p) { return texture2D(cloudMap, p).r; }
  float stars(vec2 uv, float scale, float cutoff) {
    vec2 p = uv * scale;
    vec2 cell = floor(p);
    vec3 h = fract(vec3(cell.xyx) * vec3(.1031,.1030,.0973));
    h += dot(h,h.yxz+33.33);
    vec3 seed = fract((h.xxy + h.yxx) * h.zyx);
    vec2 d = fract(p) - (.18+.64*seed.xy);
    float radius = .03 + .066 * seed.y;
    return step(cutoff, seed.z) * exp(-dot(d,d)/(radius*radius));
  }

  void main(){
    vec2 p = (vUv - .5) * vec2(aspect, 1.);
    vec2 q = p + drift + vec2(travel * .12, clock*.00065);
    float n = noiseTex(q * .14 + vec2(.21,.61));
    float n2 = noiseTex(q*.29 + vec2(n*.07,.48));
    float n3 = noiseTex(q*.62 + vec2(n2*.065,-.38));
    float n4 = noiseTex(q*1.43 + vec2(.25, n3*.038));
    float n5 = noiseTex(q*3.07 + vec2(n3*.03,.11));
    float clouds = .36*n + .27*n2 + .18*n3 + .12*n4 + .07*n5;
    float ridge = q.y - .24*q.x + .05 + .18*(n2-.5);
    float bank = exp(-8.*abs(ridge)) * smoothstep(.26,.78,clouds);
    float veil = exp(-2.3*length((q-vec2(.27,-.025))*vec2(.75,1.6)));
    float strands = exp(-36.*abs(ridge + .22*(clouds-.5))) * (.15+.85*n3);
    float world = smoothstep(.55,.68,travel)*(1.-smoothstep(.78,.91,travel));
    float collapse = smoothstep(.75,.85,travel)*(1.-smoothstep(.89,.96,travel));
    float transit = smoothstep(.36,.46,travel)*(1.-smoothstep(.52,.63,travel));
    vec3 cloudColor = mix(vec3(.068,.035,.118),vec3(.085,.13,.21),world);
    cloudColor = mix(cloudColor,vec3(.14,.025,.052),collapse);
    vec3 color = vec3(.0015,.00165,.0028) + vec3(.0035,.002,.008)*veil;
    color += cloudColor * (bank*(.54 + .7*transit) + strands*.11 + veil*clouds*.13);
    float s = stars(q,133.,.977)*.47 + stars(q*1.012,64.,.986)*.83;
    color += vec3(.69,.68,.88)*s* (.50+.45*n4);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const mistVertex = /* glsl */ `
  varying vec3 rayOrigin;
  varying vec3 localPoint;
  void main(){
    localPoint=position;
    rayOrigin=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const mistFragment = /* glsl */ `
  uniform sampler2D cloudMap;
  uniform float travel;
  uniform float clock;
  varying vec3 rayOrigin;
  varying vec3 localPoint;
  void main(){
    vec3 ray=normalize(localPoint-rayOrigin);
    vec3 a=(vec3(-.5)-rayOrigin)/ray, b=(vec3(.5)-rayOrigin)/ray;
    vec3 entry=min(a,b), departure=max(a,b);
    float nearHit=max(0.,max(entry.x,max(entry.y,entry.z)));
    float farHit=min(departure.x,min(departure.y,departure.z));
    float stepSize=max(0.,farHit-nearHit)/6.;
    float opticalDepth=0.;
    for(int i=0;i<6;i++){
      vec3 p=rayOrigin+ray*(nearHit+(float(i)+.5)*stepSize);
      float density=texture2D(cloudMap,p.xy*.58+p.z*.23+vec2(.17,clock*.0007)).r;
      float shaft=p.y+p.z*.20+.13*(density-.5);
      float beam=exp(-65.*abs(shaft-.04))+ .38*exp(-78.*abs(shaft+.11));
      float taper=max(0.,1.-4.*p.x*p.x)*max(0.,1.-4.*p.z*p.z);
      opticalDepth+=stepSize*beam*taper*(.20+.8*density);
    }
    float alpha=1.-exp(-opticalDepth*.65);
    vec3 tint=mix(vec3(.28,.15,.62),vec3(.28,.53,.63),smoothstep(.52,.65,travel));
    tint=mix(tint,vec3(.48,.15,.22),smoothstep(.75,.86,travel));
    gl_FragColor=vec4(tint,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function dustGeometry() {
  const random = generator(2111);
  const points: number[] = [];
  const sizes: number[] = [];
  for (let i = 0; i < 2100; i++) {
    points.push((random()-.5)*58, (random()-.5)*28, 12-random()*108);
    sizes.push(.24 + Math.pow(random(), 4)*1.15);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("weight", new THREE.Float32BufferAttribute(sizes, 1));
  return geometry;
}

const dustVertex = /* glsl */ `
  uniform float clock;
  uniform float resolution;
  attribute float weight;
  varying float vDepth;
  varying float vWeight;
  void main(){
    vec3 p=position;
    p.xy+=.18*vec2(sin(p.z*.16+clock*.09),cos(p.x*.33+clock*.069));
    vec4 view=modelViewMatrix*vec4(p,1.);
    vDepth=-view.z;
    vWeight=weight;
    gl_Position=projectionMatrix*view;
    gl_PointSize=clamp(resolution*(.58+weight*9./max(1.,vDepth)),1.,4.);
  }
`;
const dustFragment = /* glsl */ `
  varying float vDepth;
  varying float vWeight;
  void main(){
    float r=length(gl_PointCoord-.5)*2.;
    float a=(1.-smoothstep(.05,1.,r))*.6*vWeight;
    a*=smoothstep(.75,4.,vDepth)*(1.-smoothstep(18.,55.,vDepth));
    gl_FragColor=vec4(mix(vec3(.42,.35,.63),vec3(.85,.80,.96),vWeight*.7),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createReflectionStudio(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(.013,.014,.025);
  const plane = new THREE.PlaneGeometry(1, 1);
  const panels: THREE.MeshBasicMaterial[] = [];
  const panel = (x:number,y:number,z:number,w:number,h:number,color: THREE.Color) => {
    const material = new THREE.MeshBasicMaterial({color, side:THREE.DoubleSide, toneMapped:false});
    panels.push(material);
    const mesh = new THREE.Mesh(plane,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,1);
    mesh.lookAt(0,0,0);
    studio.add(mesh);
  };
  panel(-4,4,2,4.5,2.4,new THREE.Color(6.5,6.8,7.6));
  panel(-2,2.8,4.6,.22,3.2,new THREE.Color(3.2,3.1,3.8));
  panel(4,1,-2,1.1,5.8,new THREE.Color(2.5,1.55,5.5));
  panel(1,-4,3,4,.35,new THREE.Color(.70,.54,.98));
  panel(4,3.2,2,1.7,.42,new THREE.Color(1.5,1.5,1.8));
  const baker = new THREE.PMREMGenerator(renderer);
  const target = baker.fromScene(studio,.025,.1,20);
  baker.dispose();
  plane.dispose();
  panels.forEach(material=>material.dispose());
  return target;
}

export function Atmosphere({ progress, motion, quality }: AtmosphereProps) {
  const { gl, scene } = useThree();
  const noise = useMemo(makeCloudNoise, []);
  const dust = useMemo(dustGeometry,[]);
  const sky = useMemo(()=>({
    cloudMap:{value:noise}, aspect:{value:1}, travel:{value:0}, clock:{value:0},
    drift:{value:new THREE.Vector2()},
  }),[noise]);
  const grains = useMemo(()=>({clock:{value:0},resolution:{value:1}}),[]);
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const shafts = useRef<THREE.Mesh>(null);
  const ambientFog = useMemo(()=>new THREE.FogExp2(0x12101c,.012),[]);
  useLayoutEffect(()=>{
    const oldEnvironment = scene.environment;
    const oldFog = scene.fog;
    const studio = createReflectionStudio(gl);
    scene.environment = studio.texture;
    scene.fog = ambientFog;
    return ()=>{
      scene.environment = oldEnvironment;
      scene.fog = oldFog;
      studio.dispose();
    };
  },[gl,scene,ambientFog]);
  useEffect(()=>()=>{noise.dispose(); dust.dispose();},[noise,dust]);

  useFrame((state,dt)=>{
    const p = progress.current;
    sky.travel.value = p;
    sky.aspect.value = state.size.width / Math.max(1,state.size.height);
    if(motion) sky.clock.value += Math.min(.05,dt);
    sky.drift.value.x = motion ? state.pointer.x*.009 + state.camera.position.x*.004 : 0;
    sky.drift.value.y = motion ? state.pointer.y*.005 : 0;
    grains.clock.value=sky.clock.value;
    grains.resolution.value=gl.getPixelRatio();
    const flare = Math.exp(-Math.pow((p-.345)/.035,2));
    const alien = THREE.MathUtils.smoothstep(p,.57,.64)*(1-THREE.MathUtils.smoothstep(p,.77,.9));
    ambientFog.density = .009 + .005*alien;
    ambientFog.color.setRGB(.005+alien*.013,.004+alien*.015,.013+alien*.028);
    if(key.current) key.current.intensity = 2.15 + flare*1.6 + alien*.65;
    if(rim.current) rim.current.intensity = 2.8 + flare*2.6;
    if(shafts.current){
      shafts.current.position.z=-6-54*THREE.MathUtils.smoothstep(p,.48,.87);
      shafts.current.visible=p<.91;
    }
  },-1);
  useEffect(()=>{
    dust.setDrawRange(0,({low:550,medium:1000,high:1700,ultra:2100})[quality]);
  },[dust,quality]);
  return <>
    <mesh frustumCulled={false} renderOrder={-1000}>
      <planeGeometry args={[2,2]} />
      <shaderMaterial uniforms={sky} vertexShader={skyVertex} fragmentShader={skyFragment}
        depthTest={false} depthWrite={false} />
    </mesh>
    <hemisphereLight args={[0xc2b6dd,0x27162d,.52]} />
    <directionalLight ref={key} position={[-4,6,4]} color="#f5efff"
      castShadow={quality==="ultra" || quality==="high"}
      shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5}
      shadow-camera-bottom={-5} shadow-camera-near={.1} shadow-camera-far={22}
      shadow-normalBias={.025} shadow-bias={-.0003} />
    <directionalLight ref={rim} position={[5,2,-4]} color="#a28bff" />
    <directionalLight position={[-4,-2,-2]} color="#974061" intensity={.65} />
    {quality!=="low" && <mesh ref={shafts} position={[2.4,.35,-6]} rotation={[0,0,.36]}
      scale={[15,6,3.4]} renderOrder={-2} frustumCulled={false}>
      <boxGeometry args={[1,1,1]} />
      <shaderMaterial uniforms={sky} vertexShader={mistVertex} fragmentShader={mistFragment}
        side={THREE.BackSide} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>}
    <points geometry={dust} frustumCulled={false} renderOrder={2}>
      <shaderMaterial uniforms={grains} vertexShader={dustVertex} fragmentShader={dustFragment}
        transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  </>;
}

const finishShader = {
  uniforms: {
    tDiffuse:{value:null}, zBuffer:{value:null}, pixel:{value:new THREE.Vector2()},
    clock:{value:0}, impact:{value:0}, nearClip:{value:.1}, farClip:{value:180},
    focus:{value:9}, depthStrength:{value:1},
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, zBuffer;
    uniform vec2 pixel;
    uniform float clock,impact,nearClip,farClip,focus,depthStrength;
    varying vec2 vUv;
    void main(){
      vec2 uv=vUv, edge=uv-.5;
      float z=texture2D(zBuffer,uv).r;
      float viewDepth=nearClip*farClip/(farClip-z*(farClip-nearClip));
      float coc=clamp(abs(viewDepth-focus)/max(viewDepth,1.)-.2,0.,1.);
      vec2 blur=pixel*coc*depthStrength;
      vec2 fringe=edge*pixel*(.45+impact*3.)*dot(edge,edge)*4.;
      vec3 color=texture2D(tDiffuse,uv).rgb;
      color.r=mix(color.r,texture2D(tDiffuse,uv+fringe+blur).r,.64);
      color.b=mix(color.b,texture2D(tDiffuse,uv-fringe-blur).b,.64);
      float grain=fract(sin(dot(gl_FragCoord.xy+floor(clock*12.),vec2(14.123,72.876)))*43758.5453)-.5;
      color*=1.+grain*.046;
      color+=grain*.00042;
      gl_FragColor=vec4(max(color,vec3(0.)),1.);
    }
  `,
};

type Pipeline = {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  finish: ShaderPass;
  size: [number,number,number];
};

export function PostFX({ progress, motion, quality }: AtmosphereProps) {
  const { gl, scene, camera } = useThree();
  const pipeline=useRef<Pipeline|null>(null);
  useLayoutEffect(()=>{
    if(quality==="low") return;
    const type=gl.extensions.has("EXT_color_buffer_float") ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const dimensions=gl.getDrawingBufferSize(new THREE.Vector2());
    const width=Math.max(1,dimensions.x),height=Math.max(1,dimensions.y);
    const buffer=new THREE.WebGLRenderTarget(width,height,{type,depthBuffer:true});
    const composer=new EffectComposer(gl,buffer);
    // Sizes below are physical drawing-buffer pixels, including adaptive DPR.
    composer.setPixelRatio(1);
    // Composer clones the color target. Allocate independent depth attachments
    // afterwards: cloned DepthTextures can share their underlying WebGL storage.
    for(const target of [composer.renderTarget1,composer.renderTarget2]){
      target.depthTexture=new THREE.DepthTexture(width,height,THREE.UnsignedIntType);
    }
    const render=new RenderPass(scene,camera);
    const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.47,.42,.88);
    const finish=new ShaderPass(finishShader);
    const output=new OutputPass();
    finish.material.depthTest=false;
    finish.material.depthWrite=false;
    output.material.depthTest=false;
    output.material.depthWrite=false;
    composer.addPass(render);
    composer.addPass(bloom);
    composer.addPass(finish);
    composer.addPass(output);
    pipeline.current={composer,bloom,finish,size:[0,0,0]};
    return ()=>{
      pipeline.current=null;
      bloom.dispose();
      finish.dispose();
      output.dispose();
      render.dispose();
      composer.dispose();
    };
  },[gl,scene,camera,quality]);
  useFrame((state,dt)=>{
    const pipe=pipeline.current;
    if(!pipe) { gl.render(scene,camera); return; }
    const dpr=gl.getPixelRatio();
    const {width,height}=state.size;
    if(pipe.size[0]!==width || pipe.size[1]!==height || pipe.size[2]!==dpr){
      const physicalWidth=Math.max(1,Math.floor(width*dpr));
      const physicalHeight=Math.max(1,Math.floor(height*dpr));
      pipe.composer.setSize(physicalWidth,physicalHeight);
      const scale=quality==="medium" ? .55 : quality==="high" ? .78 : 1;
      pipe.bloom.setSize(Math.max(2,physicalWidth*scale),Math.max(2,physicalHeight*scale));
      pipe.finish.uniforms.pixel.value.set(1/physicalWidth,1/physicalHeight);
      pipe.size=[width,height,dpr];
    }
    const p=progress.current;
    const impact=Math.exp(-Math.pow((p-.35)/.045,2))+Math.exp(-Math.pow((p-.923)/.032,2));
    pipe.bloom.strength=.43+impact*.08;
    const u=pipe.finish.uniforms;
    u.zBuffer.value=pipe.composer.readBuffer.depthTexture;
    u.impact.value=motion ? impact : 0;
    if(motion) u.clock.value+=Math.min(dt,.1);
    const lens=camera as THREE.PerspectiveCamera;
    u.nearClip.value=lens.near;
    u.farClip.value=lens.far;
    u.focus.value=p<.5 ? Math.max(2,camera.position.z) : 14;
    u.depthStrength.value=quality==="ultra" ? 1.0 : .52;
    pipe.composer.render(dt);
  },1);
  return null;
}


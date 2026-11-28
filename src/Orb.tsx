"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

type Props = { progress: { current: number }; motion: boolean };
const MODEL = "/models/void-artifact.glb";
const ramp = THREE.MathUtils.smoothstep;
const tau = Math.PI * 2;
type U = { value: number };

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const noise = `
float rHash(vec3 p){
  p = fract(p*.3183099 + vec3(.12,.48,.79));
  p *= 17.0;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
float rNoise(vec3 p){
  vec3 i = floor(p),f = fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(rHash(i),rHash(i+vec3(1,0,0)),f.x),mix(rHash(i+vec3(0,1,0)),rHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(rHash(i+vec3(0,0,1)),rHash(i+vec3(1,0,1)),f.x),mix(rHash(i+vec3(0,1,1)),rHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;

// An HDR studio reflection field with cold strip lights and a violet lower bank.
// PMREM supplies roughness-aware reflections without an external panorama.
function forgeEnvironment(renderer: THREE.WebGLRenderer) {
  const w = 256, h = 128;
  const data = new Float32Array(w*h*4);
  const banks = [
    { u:.27,v:.71,w:.105,h:.073,slant:.20,c:[11,12,15] },
    { u:.36,v:.66,w:.065,h:.018,slant:-.49,c:[8,7,10] },
    { u:.48,v:.71,w:.125,h:.08,slant:.48,c:[4.5,4.8,6] },
    { u:.78,v:.61,w:.018,h:.24,slant:.05,c:[7,7,10] },
    { u:.78,v:.32,w:.13,h:.03,slant:.46,c:[1.65,.09,6] },
    { u:.95,v:.52,w:.07,h:.075,slant:-.40,c:[2,.53,3] },
    { u:.11,v:.55,w:.08,h:.023,slant:-.38,c:[2,2.1,3] },
  ];
  for (let y=0;y<h;y++) for(let x=0;x<w;x++){
    const u=x/w,v=y/h, i=4*(x+y*w);
    const ground=.020+.06*(1-v);
    data[i]=ground; data[i+1]=ground; data[i+2]=ground*1.45; data[i+3]=1;
    for(const b of banks){
      const dx=((u-b.u+1.5)%1)-.5, dy=v-b.v-b.slant*dx;
      const a=Math.exp(-Math.pow(dx/b.w,4)-Math.pow(dy/b.h,4));
      for(let k=0;k<3;k++) data[i+k]+=a*b.c[k];
    }
  }
  const texture=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.FloatType);
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.needsUpdate=true;
  const generator=new THREE.PMREMGenerator(renderer);
  const cube=generator.fromEquirectangular(texture);
  texture.dispose();generator.dispose();
  return cube;
}

function shellMaterial(environment:THREE.Texture, wake:U, blast:U) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0x7b7e88, metalness: .91, roughness: .34, envMap: environment,
    envMapIntensity: 1.15, clearcoat: .2, clearcoatRoughness: .32,
    emissive: 0x11061d, emissiveIntensity:.32,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uWake=wake;s.uniforms.uBlast=blast;
    s.vertexShader = s.vertexShader.replace("#include <common>",`#include <common>
    attribute vec4 _plate, _detail;
    varying vec3 vRock; varying vec4 vDetail; varying float vSeed;
    uniform float uWake,uBlast;
    vec3 spinPlate(vec3 v,vec3 axis,float t){return v*cos(t)+cross(axis,v)*sin(t)+axis*dot(axis,v)*(1.-cos(t));}`);
    const move = `
      vec3 plateAxis=normalize(vec3(_plate.y+.23,-_plate.z+.17,_plate.x+.62));
      float launch = smoothstep(_plate.w*.16,1.,uBlast);
      float angle=(sin(_plate.w*99.)*.10*uWake+launch*(1.6+4.*_plate.w));
    `;
    s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
      ${move}
      objectNormal=spinPlate(objectNormal,plateAxis,angle);`);
    s.vertexShader = s.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      vRock=position;vDetail=_detail;vSeed=_plate.w;
      vec3 pivot=_plate.xyz*.913;
      transformed=pivot+spinPlate(position-pivot,plateAxis,angle);
      transformed+=_plate.xyz*(uWake*(.025+.12*_plate.w*_plate.w)+launch*(2.8+4.0*_plate.w));
      transformed.z+=launch*(1.3+3.7*fract(_plate.w*13.14));
    `);
    s.fragmentShader = s.fragmentShader.replace("#include <common>",`#include <common>
      varying vec3 vRock; varying vec4 vDetail; varying float vSeed;
      uniform float uWake,uBlast;
      ${noise}
    `);
    s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      vec3 stone=vRock*3.;
      float layer=rNoise(stone*2.4+vSeed*.42);
      float lamina=rNoise(stone*vec3(4.,21.,5.)+layer*3.);
      float stria=rNoise(stone*vec3(21.,82.,19.)+lamina*3.);
      float grit=rNoise(stone*190.);
      float wear=smoothstep(.49,.83,layer*.42+lamina*.36+stria*.22);
      diffuseColor.rgb*=mix(vec3(.31,.32,.37),vec3(1.0,.99,1.),wear);
      diffuseColor.rgb*=.76+.30*stria+.22*grit;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.10,.21),vDetail.y*.65);
    `);
    s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.24+.17*lamina+.09*grit-.10*wear+vDetail.y*.10,.18,.65);
    `);
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      float relief=.014*lamina+.0054*stria+.0016*grit;
      vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition);
      vec3 r0=cross(q1,normal), r1=cross(normal,q0);
      float det=dot(q0,r0);
      normal=normalize(abs(det)*normal-sign(det)*(dFdx(relief)*r0+dFdy(relief)*r1));
    `);
    s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      float hot=pow(1.-clamp(vDetail.x,0.,1.),5.);
      float filament=(.3+.7*lamina)*(.35+.65*smoothstep(.2,.76,layer));
      totalEmissiveRadiance+=vec3(.40,.012,1.2)*hot*filament*(.49+1.4*uWake)*(1.-.85*vDetail.y)*(1.-uBlast*.85);
      totalEmissiveRadiance+=vec3(.24,.028,.52)*smoothstep(.26,.58,vDetail.y)*(1.-smoothstep(.63,1.,vDetail.y));
    `);
  };
  return m;
}

function makeShard(seed: number) {
  const rand=random(seed), positions:number[]=[];
  const points:THREE.Vector3[]=[];
  const sides=5;
  for(let i=0;i<sides;i++){
    const a=i*tau/sides;
    points.push(new THREE.Vector3(Math.cos(a)*(.47+rand()*.28),rand()*.29-.14,Math.sin(a)*(.28+rand()*.35)));
  }
  const tip=new THREE.Vector3(.2-rand()*.45,.7+rand()*.65,.1-rand()*.2);
  const base=new THREE.Vector3(.15-rand()*.35,-.47-rand()*.46,-.05);
  for(let i=0;i<sides;i++){
    const a=points[i],b=points[(i+1)%sides];
    for(const p of [a,tip,b,a,b,base]) positions.push(...p.toArray());
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.computeVertexNormals();
  return geo;
}

function Debris({progress,motion,environment}:{environment:THREE.Texture}&Props){
  const meshes=useRef<Array<THREE.InstancedMesh|null>>([]);
  const geometry=useMemo(()=>[makeShard(98),makeShard(54),makeShard(611)],[]);
  const material=useMemo(()=>new THREE.MeshStandardMaterial({color:0x686473,metalness:.86,roughness:.36,envMap:environment,envMapIntensity:1.08}),[environment]);
  const {pieces,dummy}=useMemo(()=>{
    const rand=random(69);
    const pieces=Array.from({length:141},(_,i)=>{
      const a=rand()*tau, dist=2.58+Math.pow(rand(),1.3)*5.8;
      const size=(i<19?(.11+rand()*.21):(.022+rand()*.095));
      return {x: Math.cos(a)*dist*1.12,y:Math.sin(a)*dist*.87,z:rand()*3.6-2.6,
        a,spin:rand()*tau, drift:rand(),size,sx:.55+rand()*.9,sy:.58+rand()*.79,sz:.58+rand()*.57};
    });
    return {pieces,dummy:new THREE.Object3D()};
  },[]);
  useEffect(()=>()=>{geometry.forEach(g=>g.dispose());material.dispose()},[geometry,material]);
  useFrame(({clock})=>{
    const p=progress.current;
    if(p>.53) return;
    const time=motion?clock.elapsedTime:0;
    const blast=ramp(p,.28,.48);
    pieces.forEach((s,i)=>{
      const mesh=meshes.current[i%3];if(!mesh)return;
      const displace=1+blast*(.5+s.drift);
      dummy.position.set(s.x*displace+Math.sin(time*.14+s.a)*.07,s.y*displace+Math.cos(time*.12+s.a)*.09,s.z+blast*(3+4*s.drift));
      dummy.rotation.set(s.a+time*.052*s.drift,s.spin+time*.09,s.a+time*.065*s.drift+blast*1.5);
      dummy.scale.set(s.size*s.sx,s.size*s.sy,s.size*s.sz);dummy.updateMatrix();
      mesh.setMatrixAt(Math.floor(i/3),dummy.matrix);
    });
    for(const m of meshes.current)if(m)m.instanceMatrix.needsUpdate=true;
  });
  return <>{geometry.map((g,i)=><instancedMesh key={i} ref={el=>{meshes.current[i]=el}} args={[g,material,47]} frustumCulled={false}/>)}</>;
}

function discharges(){
  const group=new THREE.Group(), rand=random(94);
  for(let k=0;k<7;k++){
    const vertices:number[]=[];
    const az=rand()*tau,el=(rand()-.5)*2, arc=.26+rand()*.8;
    const pts:THREE.Vector3[]=[];
    for(let j=0;j<=30;j++){
      const t=j/30;
      const theta=az+(t-.5)*arc;
      const phi=el+Math.sin(t*5+k)*.08+.026*(rand()-.5);
      const radius=.944+Math.sin(t*Math.PI)*(.035+.058*rand());
      pts.push(new THREE.Vector3(Math.cos(phi)*Math.cos(theta)*radius,Math.sin(phi)*radius,Math.cos(phi)*Math.sin(theta)*radius));
      if(j){vertices.push(...pts[j-1].toArray(),...pts[j].toArray());}
    }
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    const m=new THREE.LineBasicMaterial({color:new THREE.Color(1.8,.3,4.8),transparent:true,opacity:.45,blending:THREE.AdditiveBlending,depthWrite:false});
    group.add(new THREE.LineSegments(g,m));
  }
  return group;
}

export default function Orb({progress,motion}:Props){
  const wrapper=useRef<THREE.Group>(null), shell=useRef<THREE.Group>(null), nucleus=useRef<THREE.Mesh>(null);
  const renderer=useThree(s=>s.gl);
  const {scene}=useGLTF(MODEL);
  const geometry=useMemo(()=>{
    let result:THREE.BufferGeometry|undefined;
    scene.traverse(o=>{if((o as THREE.Mesh).isMesh)result=(o as THREE.Mesh).geometry});
    if(!result)throw new Error("Void artifact contains no surface geometry");
    return result;
  },[scene]);
  const env=useMemo(()=>forgeEnvironment(renderer),[renderer]);
  const uniforms=useMemo(()=>({wake:{value:0},blast:{value:0}}),[]);
  const surface=useMemo(()=>shellMaterial(env.texture,uniforms.wake,uniforms.blast),[env,uniforms]);
  const plasma=useMemo(()=>new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uWake:uniforms.wake,uBlast:uniforms.blast},
    vertexShader:`varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vP; uniform float uTime,uWake,uBlast; ${noise}
    void main(){
      float l=rNoise(vP*4.7+vec3(0.,uTime*.15,0.));
      float n=rNoise(vP*11.0+l*2.+uTime*.08);
      float pulse=smoothstep(.27,.82,l*.66+n*.34);
      vec3 dark=vec3(.48,.012,1.45),hot=vec3(3.7,1.2,7.);
      vec3 c=mix(dark,hot,pulse)*(1.+uWake*.3)*(1.-smoothstep(.01,.50,uBlast)*.46);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }),[uniforms]);
  const lightning=useMemo(discharges,[]);
  useEffect(()=>()=>{surface.dispose();plasma.dispose();env.dispose();lightning.children.forEach(o=>{const line=o as THREE.LineSegments<THREE.BufferGeometry,THREE.Material>;line.geometry.dispose();line.material.dispose()})},[surface,plasma,env,lightning]);
  useFrame(({clock,viewport,size,pointer},dt)=>{
    if(!wrapper.current||!shell.current||!nucleus.current)return;
    const p=progress.current;
    wrapper.current.visible=p<.53;
    if(!wrapper.current.visible)return;
    const t=motion?clock.elapsedTime:0;
    uniforms.wake.value=ramp(p,.115,.30);
    uniforms.blast.value=ramp(p,.292,.462);
    const mobile=size.width/size.height<.9;
    const x=mobile?0:Math.min(2.25,viewport.width*.145);
    const center=ramp(p,.19,.46);
    wrapper.current.position.set(x*(1-center),mobile?.48*(1-center):.13,0);
    const scale=mobile?Math.min(2.15,viewport.width*.37):2.23;
    shell.current.scale.setScalar(scale);
    const interp=motion?1-Math.exp(-Math.min(.1,dt)*3):1;
    shell.current.rotation.x=THREE.MathUtils.lerp(shell.current.rotation.x,.15+Math.sin(t*.1)*.034+(motion?pointer.y*.053:0),interp);
    shell.current.rotation.y=THREE.MathUtils.lerp(shell.current.rotation.y,-.42+Math.sin(t*.065)*.18+p*.82+(motion?pointer.x*.067:0),interp);
    shell.current.rotation.z=-.23+Math.sin(t*.067)*.027;
    plasma.uniforms.uTime.value=t;
    nucleus.current.scale.setScalar(.857*(1-ramp(p,.30,.442))); nucleus.current.visible=p<.44;
    lightning.visible=p<.37;
    lightning.children.forEach((o,i)=>{
      const pulse=motion?Math.pow(Math.max(0,Math.cos(t*.83+i*1.72)),24):.1;
      ((o as THREE.Line).material as THREE.LineBasicMaterial).opacity=(.05+.73*pulse)*(.76+uniforms.wake.value*.24);
    });
  });
  return <group ref={wrapper}>
    <group ref={shell}>
      <mesh geometry={geometry} material={surface} frustumCulled={false} castShadow receiveShadow/>
      <mesh ref={nucleus} material={plasma}><sphereGeometry args={[1,64,40]}/></mesh>
      <primitive object={lightning}/>
    </group>
    <Debris environment={env.texture} progress={progress} motion={motion}/>
  </group>;
}



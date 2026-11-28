'use client'
import {Canvas, useFrame, useThree} from '@react-three/fiber'
import {useProgress} from '@react-three/drei'
import * as THREE from 'three'
import {Suspense, useLayoutEffect, useEffect, useMemo, useRef} from 'react'
import Orb from './Orb'
import Worlds from './Worlds'
import {Atmosphere,PostFX} from './Atmosphere'
import type {Quality} from './story'

type StageProps={progress:{current:number},motion:boolean,quality:Quality, adaptive:boolean, onReady:()=>void,onLost:()=>void,onLoad:(n:number)=>void}
const zTrack=[[0,9],[.15,8.85],[.30,6],[.45,3],[.53,0],[.60,-14],[.75,-38],[.90,-66],[1,-78]]
function cameraZ(p:number){
 let i=0;while(i<zTrack.length-2&&zTrack[i+1][0]<p)i++
 const [a,z]=zTrack[i],[b,next]=zTrack[i+1], t=THREE.MathUtils.clamp((p-a)/(b-a),0,1)
 // Monotone cubic Hermite interpolation keeps camera velocity continuous at chapter boundaries.
 const slope=(k:number)=>{if(k===0||k===zTrack.length-1)return 0;const l=(zTrack[k][1]-zTrack[k-1][1])/(zTrack[k][0]-zTrack[k-1][0]),r=(zTrack[k+1][1]-zTrack[k][1])/(zTrack[k+1][0]-zTrack[k][0]);return 2*l*r/(l+r)}
 return (2*t*t*t-3*t*t+1)*z+(t*t*t-2*t*t+t)*(b-a)*slope(i)+(-2*t*t*t+3*t*t)*next+(t*t*t-t*t)*(b-a)*slope(i+1)
}
function Rig({progress,motion,quality,adaptive,onReady,onLost}:StageProps){
 const {gl,setDpr}=useThree(), pending=useRef(0), stats=useRef({age:0,frames:0,ratio:1}), pointer=useRef(new THREE.Vector2())
 useEffect(()=>{const move=(e:PointerEvent)=>pointer.current.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);const lose=(e:Event)=>{e.preventDefault();onLost()};window.addEventListener('pointermove',move);gl.domElement.addEventListener('webglcontextlost',lose);return()=>{window.removeEventListener('pointermove',move);gl.domElement.removeEventListener('webglcontextlost',lose)}},[gl,onLost])
 useLayoutEffect(()=>{const ratio=Math.min(devicePixelRatio,{low:.8,medium:1.12,high:1.6,ultra:2}[quality]);setDpr(ratio);stats.current={ratio,age:-1,frames:0}},[quality,setDpr,adaptive])
 useFrame(({camera,clock, pointer:threePointer},dt)=>{
  const p=progress.current,z=cameraZ(p), t=clock.elapsedTime, turn=motion?Math.sin(Math.PI*p)**2:0
  threePointer.copy(pointer.current)
  const impact=motion?Math.exp(-Math.pow((p-.335)/.019,2))*.06:0
  const x=motion?pointer.current.x*.085+.48*turn*Math.sin(p*20)+impact*Math.sin(t*39):0
  const y=motion?pointer.current.y*.05+.19*turn*Math.sin(p*17)+impact*Math.cos(t*33):0
  camera.position.set(x,y,z);camera.lookAt(x*.35,y*.35,z-12);camera.updateMatrixWorld()
  if(pending.current===1)onReady()
  if(pending.current<2)pending.current++
  if(!adaptive||document.hidden||dt>1.5)return
  const s=stats.current;s.age+=dt;s.frames++
  if(s.age>=3.5){const fps=s.frames/s.age,cap=Math.min(devicePixelRatio,{low:.8,medium:1.12,high:1.6,ultra:2}[quality]);const next=fps<43?Math.max(.65,s.ratio-.15):fps>57?Math.min(cap,s.ratio+.08):s.ratio;if(next!==s.ratio){s.ratio=next;setDpr(next)}s.age=0;s.frames=0}
 },-2)
 return null
}
// At the breach the headline is rendered at a physical depth so flying shell pieces can cross its face.
function DepthTitle({progress}:{progress:{current:number}}){
 const ref=useRef<THREE.Mesh>(null), {size}=useThree()
 const texture=useMemo(()=>{const c=document.createElement('canvas');c.width=1536;c.height=1100;const ctx=c.getContext('2d')!;ctx.font='900 405px Impact, Haettenschweiler, "Arial Narrow", sans-serif';ctx.textBaseline='top';ctx.fillStyle='#eeeef4';ctx.fillText('BREAK',0,6,1490);ctx.fillStyle='#bca3f6';ctx.fillText('REALITY.',0,393,1480);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex},[])
 useEffect(()=>()=>texture.dispose(),[texture])
 useFrame(({camera})=>{if(!ref.current)return;const p=progress.current;ref.current.visible=p>=.3&&p<.45;if(!ref.current.visible)return;const cam=camera as THREE.PerspectiveCamera;const d=3.7,h=2*Math.tan(THREE.MathUtils.degToRad(cam.fov*.5))*d,w=h*size.width/size.height;const mobile=size.width<680;const width=mobile?w*.72:Math.min(w*.39,h*.84),height=width*1100/1536;ref.current.quaternion.copy(cam.quaternion);const offset=new THREE.Vector3(-w*.5+w*(mobile?.065:.052)+width/2,mobile?-h*.17:h*.015,-d).applyQuaternion(cam.quaternion);ref.current.position.copy(cam.position).add(offset);ref.current.scale.set(width,height,1)})
 return <mesh ref={ref} visible={false} renderOrder={1}><planeGeometry/><meshBasicMaterial map={texture} transparent alphaTest={.1} toneMapped={false}/></mesh>
}
function LoadingMeter({onLoad}:{onLoad:(n:number)=>void}){const progress=useProgress(s=>s.progress);useEffect(()=>{onLoad(Math.round(progress))},[progress,onLoad]);return null}
export default function Stage(props:StageProps){
 return <Canvas gl={{antialias:false,alpha:false,powerPreference:'high-performance'}} shadows={props.quality==='ultra'||props.quality==='high'} camera={{fov:46,position:[0,0,9],near:.04,far:290}} dpr={1} onCreated={({gl})=>{gl.toneMapping=THREE.ACESFilmicToneMapping;gl.toneMappingExposure=1.08;gl.setClearColor('#08080d')}}>
 <LoadingMeter onLoad={props.onLoad}/><Suspense fallback={null}><Atmosphere {...props}/><Orb {...props}/><Worlds {...props}/><DepthTitle progress={props.progress}/><Rig {...props}/><PostFX {...props}/></Suspense></Canvas>
}


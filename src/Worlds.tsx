'use client'

import {useLayoutEffect,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'
import {aperture,tunnel,vapor,gasGiant,singularity,sunshaft,surface} from './WorldShaders'
import {island,instanced,noiseSource,pose,Pose,rebirthParticles} from './WorldGeometry'

type Props={progress:{current:number};motion:boolean}
const ease=(start:number,end:number,t:number)=>THREE.MathUtils.smoothstep(t,start,end)

function createRealms(){
 const root=new THREE.Group(),gate=new THREE.Group(),passage=new THREE.Group(),world=new THREE.Group(),nova=new THREE.Group()
 root.add(gate,passage,world,nova)
 const rand=noiseSource(42613),unitPlane=new THREE.PlaneGeometry(1,1)
 const plane=(width:number,height:number,m:THREE.Material,x:number,y:number,z:number,group:THREE.Group)=>{
   const obj=new THREE.Mesh(unitPlane,m)
   obj.scale.set(width,height,1);obj.position.set(x,y,z);group.add(obj)
   return obj
 }
 const gateMat=surface(aperture),tunnelMat=surface(tunnel)
 const iris=plane(4.9,4.9,gateMat,0,0,-.18,gate)
 const tunnelBody=new THREE.Mesh(new THREE.CylinderGeometry(2.48,3.75,22,64,1,true),tunnelMat)
 tunnelBody.rotation.x=Math.PI/2;tunnelBody.position.z=-11
 passage.add(tunnelBody)

 const mineral=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.81,metalness:.16,flatShading:true})
 const alloy=new THREE.MeshStandardMaterial({color:0x504a60,roughness:.37,metalness:.73,flatShading:true})
 const basalt=new THREE.MeshStandardMaterial({color:0x27212f,roughness:.6,metalness:.48,flatShading:true})
 const seam=new THREE.MeshBasicMaterial({color:new THREE.Color(1.45,.48,.93),fog:true})
 const randRange=(a:number,b:number)=>a+(b-a)*rand()
 const rings:Pose[]=[],slabs:Pose[]=[],panels:Pose[]=[],channels:Pose[]=[],blocks:Pose[]=[]
 const land:Pose[][]=[[],[],[]]
 const builds:ReturnType<typeof instanced>[]=[]
 const addInstances=(geo:THREE.BufferGeometry,mat:THREE.Material,poses:Pose[],shadow=true)=>{
   const b=instanced(geo,mat,poses,shadow);world.add(b.mesh);builds.push(b)
 }
 const spire=(x:number,y:number,z:number,s:number,yaw:number)=>{
   const h=s*randRange(2.8,3.9),seed=rand()
   slabs.push(pose(x,y+h*.5,z,s*.36,h,s*.42,seed,0,yaw,.035))
   panels.push(pose(x,y+h*.88,z,s*.435,h*.08,s*.49,seed*.98,0,yaw,.035))
   blocks.push(pose(x+s*.175,y+h*1.10,z,s*.22,h*.31,s*.3,seed*.93,0,yaw,-.105))
   channels.push(pose(x,y+h*.865,z,s*.444,s*.085,s*.502,seed*.98,0,yaw,.035))
 }
 // Alternating islands flank a physically open flight corridor.
 for(let i=0;i<39;i++){
   const near=i<17,z=near?-22-i*2.94:randRange(-113,-27)
   const s=near?randRange(2.1,4.35):randRange(3.,10.)
   const x=(i%2?1:-1)*(near?s+randRange(2.1,6.8):randRange(18.,39.))
   const y=near?randRange(-6.4,-2.9):randRange(-9.3,.7)
   land[i%3].push(pose(x,y,z,s,s*.72,s*randRange(.72,1.17),rand(),0,rand()*6.28))
   if(i%4!==0) {
     const count=1+Math.floor(rand()*3)
     for(let k=0;k<count;k++){
       spire(x+randRange(-.55,.55)*s,y+.04*s,z+randRange(-.40,.40)*s,s*randRange(.24,.63),rand()*.7)
     }
   }
 }
 // Two broken ceremonial gates, assembled from individually separable lintels and piers.
 for(const [z,h,width] of [[-36,9.0,6.25],[-57,11.6,7.8]]){
   for(const sign of [-1,1]){
     const x=sign*width,y=-5.4,seed=rand()
     for(let k=0;k<4;k++){
       const s=1.15-k*.13
       panels.push(pose(x-sign*k*.27,y+(k+.5)*h*.24,z,s*1.15,h*.225,s*1.75,seed+k*.024,0,sign*.13,-sign*.11))
       channels.push(pose(x-sign*k*.27,y+(k+1)*h*.24-.07,z,s*1.09,.046,s*1.8,seed+k*.024,0,sign*.13,-sign*.11))
     }
     blocks.push(pose(x-sign*1.82,y+h*1.02,z,3.7,.53,1.14,seed,0,sign*.05,sign*.19))
   }
 }
 for(let i=0;i<120;i++){
   const s=randRange(.06,.61),sign=i%2?1:-1
   blocks.push(pose(sign*randRange(i%6===0?.6:2.8,18),randRange(-6.4,7.6),
                    randRange(-79,-26),s*randRange(.45,2.4),s,s*randRange(.6,1.9),rand(),rand()*4.,rand()*5.,rand()*6.))
 }
 for(let i=0;i<7;i++){
   const x=(i%2?1:-1)*randRange(5.5,20.), y=randRange(.5,5.), z=randRange(-86,-39),s=randRange(1.,3.)
   rings.push(pose(x,y,z,s,s,s,rand(),randRange(-.65,.55),randRange(-.75,.65),rand()*3.))
 }
 for(let i=0;i<3;i++)addInstances(island(99+i*187),mineral,land[i])
 addInstances(new THREE.CylinderGeometry(.67,1.,1,5,1),alloy,slabs)
 const cuboid=new THREE.BoxGeometry(1,1,1)
 addInstances(cuboid,basalt,panels);addInstances(cuboid,seam,channels,false)
 addInstances(cuboid,alloy,blocks)
 addInstances(new THREE.TorusGeometry(1.,.053,5,76,Math.PI*1.79),alloy,rings,false)

 const key=new THREE.DirectionalLight(0xefcedf,2.9)
 key.position.set(-24,28,-45);key.target.position.set(0,-4,-53)
 const fill=new THREE.HemisphereLight(0xc4a5f8,0x45365b,1.28)
 world.add(key,key.target,fill)
 const planetMat=surface(gasGiant)
 planetMat.depthWrite=true
 const planet=new THREE.Mesh(new THREE.SphereGeometry(1,64,40),planetMat)
 planet.position.set(11.7,8.8,-86.);planet.scale.setScalar(9.3);planet.renderOrder=-8
 world.add(planet)
 const ringMat=new THREE.MeshBasicMaterial({color:0x907d9c,side:THREE.DoubleSide,transparent:true,opacity:.34,depthWrite:false})
 const bandGroup=new THREE.Group()
 bandGroup.position.copy(planet.position);bandGroup.rotation.set(1.27,.13,-.33)
 for(let i=0;i<9;i++){
   const r=10.4+i*.25
   const ring=new THREE.Mesh(new THREE.RingGeometry(r,r+randRange(.035,.18),128),ringMat)
   ring.renderOrder=-7;bandGroup.add(ring)
 }
 world.add(bandGroup)
 const moon=planet.clone();moon.position.set(-12.6,5.2,-78.);moon.scale.setScalar(1.62);world.add(moon)
 const cloudMat=surface(vapor)
 for(let i=0;i<12;i++){
   const veil=plane(randRange(22.,48.),randRange(2.4,6.2),cloudMat,randRange(-20.,20.),
                    randRange(-7.4,-2.4),-28.-i*5.35,world)
   veil.rotation.z=randRange(-.085,.085);veil.renderOrder=1
 }
 const beamMat=surface(sunshaft,true)
 for(let i=0;i<8;i++){
   const beam=plane(randRange(.9,3.2),randRange(17.,28.),beamMat,-15.+i*4.4,
                    randRange(1.,4.),randRange(-79.,-38.),world)
   beam.rotation.z=-.36;beam.renderOrder=2
 }
 const holeMat=surface(singularity),hole=plane(17,17,holeMat,2.8,2.,-70.,world)
 hole.renderOrder=3
 const letters=rebirthParticles();nova.add(letters)
 const afterglow=surface(`
   float r=length((vUv-.5)*vec2(1.3,2.3));
   float haze=exp(-r*7.)*(.48+fbm(vUv*7.+uTime*.017));
   float halo=exp(-abs(r-.38)*35.)*.16;
   gl_FragColor=vec4(.32,.09,.67,(haze+halo)*uAlpha);
 `,true)
 const glow=plane(19.,13.,afterglow,0,.60,-88.,nova)
 const tick=(p:number,t:number,mouse:THREE.Vector2,dpr:number,aspect:number)=>{
   root.visible=p>.395
   if(!root.visible)return
   gate.visible=p<.55
   if(gate.visible){
     const opening=ease(.395,.468,p)
     gateMat.uniforms.uAlpha.value=opening*(1.-ease(.515,.545,p))
     gateMat.uniforms.uPointer.value.copy(mouse)
     gateMat.uniforms.uTime.value=t;gateMat.uniforms.uPhase.value=p*3.2
     const scale=.16+opening*.84
     gate.scale.setScalar(scale);iris.position.x=.42*(1.-opening)
   }
   passage.visible=p>.445&&p<.638
   if(passage.visible){
     tunnelMat.uniforms.uTime.value=t;tunnelMat.uniforms.uPhase.value=p*6.
     tunnelMat.uniforms.uAlpha.value=ease(.445,.52,p)*(1.-ease(.57,.633,p))
   }
   world.visible=p>.537&&p<.925
   if(world.visible){
     const entry=ease(.55,.608,p),collapse=ease(.753,.921,p),exit=1.-ease(.872,.922,p)
     for(const b of builds)b.collapse(collapse)
     key.intensity=(1.3+entry*1.8)*(1.-collapse*.67)*exit
     fill.intensity=(.5+entry*.85)*exit
     planetMat.uniforms.uAlpha.value=entry*exit;planetMat.uniforms.uTime.value=t
     ringMat.opacity=.3*entry*exit
     cloudMat.uniforms.uAlpha.value=2.4*entry*exit;cloudMat.uniforms.uTime.value=t;cloudMat.uniforms.uPhase.value=p*2.
     beamMat.uniforms.uAlpha.value=.42*entry*exit;beamMat.uniforms.uTime.value=t
     hole.visible=p>.743
     if(hole.visible){
       holeMat.uniforms.uAlpha.value=ease(.743,.810,p)*(1.-ease(.905,.925,p))
       holeMat.uniforms.uTime.value=t;holeMat.uniforms.uPhase.value=p*3.
       hole.position.x=2.8*(1.-collapse);hole.position.y=2.*(1.-collapse)
       hole.scale.setScalar(7.+collapse*15.)
     }
   }
   nova.visible=p>.909
   if(nova.visible){
     const burst=ease(.909,.946,p),form=ease(.936,.995,p)
     const filmScale=aspect>1.2?Math.min(.83,aspect*.45):THREE.MathUtils.clamp(aspect*.79,.32,.66)
     letters.scale.setScalar(filmScale)
     letters.position.set(aspect>1.2?Math.min(2.25,aspect*1.28):0.,aspect>1.2?.92:1.48,-85.5)
     const u=letters.material.uniforms
     u.uForm.value=form;u.uBurst.value=.024+burst*.98;u.uTime.value=t;u.uDpr.value=dpr
     u.uAlpha.value=ease(.909,.928,p)
     afterglow.uniforms.uAlpha.value=burst*(.80+Math.sin(burst*Math.PI)*1.9)
     afterglow.uniforms.uTime.value=t;glow.position.x=letters.position.x
   }
 }
 return {root,tick,dispose:()=>{
   const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>()
   root.traverse(o=>{
     const mesh=o as THREE.Mesh
     if(mesh.geometry)geometries.add(mesh.geometry)
     if(mesh.material)(Array.isArray(mesh.material)?mesh.material:[mesh.material]).forEach(m=>materials.add(m))
     if(o instanceof THREE.InstancedMesh)o.dispose()
   })
   geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose())
 }}
}

export default function Worlds({progress,motion}:Props){
 const host=useRef<THREE.Group>(null), handle=useRef<ReturnType<typeof createRealms>|null>(null)
 useLayoutEffect(()=>{
   const parent=host.current!
   const realms=createRealms()
   realms.root.visible=false;parent.add(realms.root);handle.current=realms
   return ()=>{parent.remove(realms.root);realms.dispose();handle.current=null}
 },[])
 useFrame(({clock,pointer,gl,size})=>{
   handle.current?.tick(progress.current,motion?clock.elapsedTime:0,pointer,gl.getPixelRatio(),size.width/size.height)
 })
 return <group ref={host}/>
}


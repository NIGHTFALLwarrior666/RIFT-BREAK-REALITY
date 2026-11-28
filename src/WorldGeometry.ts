import * as THREE from 'three'

export function noiseSource(seed:number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

// Each island is an eroded stack of basalt shelves. Independent facet colors reveal the lower strata.
export function island(seed:number) {
  const rand=noiseSource(seed), sides=19, positions:number[]=[], colors:number[]=[]
  const outline=Array.from({length:sides},()=>.76+rand()*.32)
  const profile=[[.10,-1.68],[.30,-1.23],[.51,-.93],[.47,-.84],[.78,-.66],
                 [.82,-.48],[.72,-.425],[.92,-.39],[1.,-.14],[.96,.015],[.64,.105],[.02,.17]]
  const loops=profile.map(([r,h],level)=>outline.map((base,i)=>{
    const a=2*Math.PI*i/sides
    const bend=r*base*(.9+.11*rand())
    return new THREE.Vector3(Math.cos(a)*bend+.09*Math.sin(level*.43),h+(rand()-.5)*.055,
                            Math.sin(a)*bend)
  }))
  const triangle=(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,v:number)=>{
    positions.push(...a.toArray(),...b.toArray(),...c.toArray())
    const color=new THREE.Color().setRGB(v*.75,v*.70,v*.86)
    for(let k=0;k<3;k++) colors.push(color.r,color.g,color.b)
  }
  for(let l=1;l<loops.length;l++)for(let i=0;i<sides;i++){
    const j=(i+1)%sides, [a,b,c,d]=[loops[l-1][i],loops[l][i],loops[l][j],loops[l-1][j]]
    const v=(l===6?.12:l>8?.17:.085)*(.48+rand()*.8)
    triangle(a,b,c,v);triangle(a,c,d,v*(.82+.35*rand()))
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

export type Pose={p:THREE.Vector3; r:THREE.Euler; s:THREE.Vector3; seed:number}
export const pose=(x:number,y:number,z:number,sx:number,sy:number,sz:number,seed:number,rx=0,ry=0,rz=0):Pose=>({
  p:new THREE.Vector3(x,y,z),r:new THREE.Euler(rx,ry,rz),s:new THREE.Vector3(sx,sy,sz),seed,
})

export function instanced(geo:THREE.BufferGeometry,mat:THREE.Material,poses:Pose[],shadow=true) {
  const mesh=new THREE.InstancedMesh(geo,mat,poses.length)
  const work=new THREE.Object3D()
  mesh.frustumCulled=false
  mesh.castShadow=shadow
  mesh.receiveShadow=shadow
  let last=-1
  const collapse=(v:number)=>{
    if(last===v)return
    last=v
    poses.forEach(({p,r,s,seed},i)=>{
      work.position.copy(p);work.rotation.copy(r);work.scale.copy(s)
      if(v>0){
        const lift=v*v
        work.position.x+=Math.sin(seed*29.)*lift*4.-p.x*lift*.28
        work.position.y+=lift*(3.+seed*12.)+Math.sin(seed*31.+v*5.)*v*.68
        work.position.z-=lift*(4.+seed*6.)
        work.rotation.x+=lift*(seed-.5)*2.6
        work.rotation.z+=lift*Math.cos(seed*47.)*1.7
      }
      work.updateMatrix()
      mesh.setMatrixAt(i,work.matrix)
    })
    mesh.instanceMatrix.needsUpdate=true
  }
  collapse(0)
  return {mesh,collapse}
}

// Glyph silhouettes are polygonal by design so the logo has the same cut edges as the ruins.
const glyphs: number[][][]=[
  [[0,0],[.18,0],[.18,.42],[.36,.42],[.63,0],[.84,0],[.53,.46],[.72,.53],[.81,.66],[.81,.83],[.68,1],[0,1]],
  [[0,0],[.2,0],[.2,1],[0,1]],
  [[0,0],[.19,0],[.19,.42],[.61,.42],[.61,.59],[.19,.59],[.19,.82],[.73,.82],[.73,1],[0,1]],
  [[.29,0],[.48,0],[.48,.82],[.79,.82],[.79,1],[0,1],[0,.82],[.29,.82]],
]
const rCounter=[[.18,.59],[.55,.59],[.63,.66],[.63,.77],[.56,.82],[.18,.82]]
function inside(x:number,y:number,shape:number[][]) {
  let hit=false
  for(let i=0,j=shape.length-1;i<shape.length;j=i++){
    const a=shape[i],b=shape[j]
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit
  }
  return hit
}

export function rebirthParticles(){
 const rand=noiseSource(7321), n=11500, target=new Float32Array(n*3), from=new Float32Array(n*3),
       tint=new Float32Array(n), size=new Float32Array(n)
 const offsets=[0,.97,1.34,2.23]
 let i=0
 while(i<n){
   const x=rand()*3.04,y=rand(),ch=x>=offsets[3]?3:x>=offsets[2]?2:x>=offsets[1]?1:0
   const lx=x-offsets[ch]
   if(!inside(lx,y,glyphs[ch])||(ch===0&&inside(lx,y,rCounter)))continue
   target.set([(x-1.51+y*.075)*1.88,(y-.5)*1.88,(rand()-.5)*.17],i*3)
   const a=rand()*Math.PI*2,rad=Math.pow(rand(),.38)*12., h=rand()*2.-1.
   from.set([Math.cos(a)*rad*Math.sqrt(1-h*h),h*rad*.73,Math.sin(a)*rad*Math.sqrt(1-h*h)],i*3)
   tint[i]=rand();size[i]=.52+rand()*.88;i++
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(target,3))
 g.setAttribute('aFrom',new THREE.BufferAttribute(from,3))
 g.setAttribute('aTint',new THREE.BufferAttribute(tint,1))
 g.setAttribute('aSize',new THREE.BufferAttribute(size,1))
 const m=new THREE.ShaderMaterial({
   uniforms:{uForm:{value:0},uBurst:{value:0},uTime:{value:0},uDpr:{value:1},uAlpha:{value:0}},
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:`attribute vec3 aFrom;attribute float aTint,aSize;varying float vTint;
     uniform float uForm,uBurst,uTime,uDpr;
     void main(){
      float f=smoothstep(aTint*.14,.80+aTint*.20,uForm);
      vec3 p=mix(aFrom*uBurst,position,f);
      float theta=(1.-f)*(1.-uForm)*1.2;
      p.xz=mat2(cos(theta),-sin(theta),sin(theta),cos(theta))*p.xz;
      p.y+=sin(aTint*52.+uTime*.52)*.035*(1.-f);
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((13.+12.*f)*aSize*uDpr/max(.4,-mv.z),1.,7.*uDpr);vTint=aTint;
     }`,
   fragmentShader:`varying float vTint;uniform float uAlpha,uForm;
    void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
    vec3 col=mix(vec3(.31,.045,.92),vec3(1.,.85,1.),vTint*.8+uForm*.16);
    gl_FragColor=vec4(col,(1.-smoothstep(.12,.50,d))*uAlpha*.88);}`
 })
 const cloud=new THREE.Points(g,m)
 cloud.frustumCulled=false
 return cloud
}

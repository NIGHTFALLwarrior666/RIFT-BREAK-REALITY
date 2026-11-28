import * as THREE from 'three'

const surfaceVertex = `
varying vec2 vUv;
varying vec3 vLocal;
void main(){
  vUv=uv; vLocal=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const field = `
uniform float uTime,uPhase,uAlpha;
uniform vec2 uPointer;
varying vec2 vUv;
varying vec3 vLocal;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  mat2 spin=mat2(.8,.6,-.6,.8);float a=.5,s=0.;
  for(int i=0;i<4;i++){s+=a*noise(p);p=spin*p*2.05+3.7;a*=.5;}return s;
}`

// A toroidal energy current, viewed down its axis. The same current continues on the tunnel wall.
export const aperture = `
 vec2 p=(vUv-.5)*2.;p-=uPointer*.025*max(0.,1.-length(p));
 float a=atan(p.y,p.x),r=length(p),t=uTime*.12+uPhase*2.;
 vec2 arc=vec2(cos(a),sin(a));
 float warp=fbm(arc*3.2+vec2(r*2.4,-t))-.5;
 float rr=.655+warp*.12+sin(a*5.-t)*.012;
 float edge=r-rr;
 float plume=exp(-abs(edge)*11.);
 float core=exp(-abs(edge)*145.);
 float filament=pow(.5+.5*cos(edge*220.+warp*19.+a*8.-t*3.),9.)*plume;
 float rays=pow(fbm(arc*18.+t),3.)*exp(-abs(edge)*4.);
 float lens=fbm(p*5.+arc*(r+.1)*4.+t+warp)*smoothstep(.15,.8,r);
 vec3 color=vec3(.29,.045,.86)*plume*(1.2+2.4*lens)
           +vec3(.86,.64,1.)*(core*3.+filament*1.3)+vec3(.8,.12,.57)*rays;
 float alpha=clamp(plume+core+filament+rays+(1.-smoothstep(rr-.035,rr+.09,r))*.98,0.,1.);
 gl_FragColor=vec4(color,alpha*uAlpha);
`

export const tunnel = `
 float a=vUv.x*6.28318, z=vUv.y, t=uTime*.07+uPhase*3.;
 vec2 arc=vec2(cos(a),sin(a));
 float cells=fbm(arc*4.+vec2(z*8.,z*2.)+t);
 float helix=a*7.+z*22.+cells*7.-t*3.;
 float streak=pow(.5+.5*cos(helix),15.);
 float wisps=pow(.5+.5*cos(a*29.+z*20.+cells*10.+t),18.);
 float pulse=pow(.5+.5*cos(z*43.-t*5.+cells*3.),11.)*.4;
 float edge=smoothstep(0.,.16,z)*smoothstep(0.,.13,1.-z);
 vec3 color=vec3(.038,.015,.13)+vec3(.30,.04,.70)*cells
            +vec3(.59,.25,1.)*(streak+wisps*.7)+vec3(.79,.04,.27)*pulse;
 gl_FragColor=vec4(color,uAlpha*edge*(.4+.5*cells+.1*streak));
`

export const vapor = `
 vec2 p=vUv-.5;
 float n=fbm(vec2(p.x*4.+uPhase,p.y*5.+uTime*.019));
 float d=length(p*vec2(1.8,2.8))+(.5-n)*.46;
 float fog=(1.-smoothstep(.11,.96,d))*pow(n,2.1);
 vec3 col=mix(vec3(.05,.045,.13),vec3(.38,.27,.5),n);
 gl_FragColor=vec4(col,fog*uAlpha);
`

export const sunshaft = `
 float lane=pow(max(0.,1.-abs(vUv.x-.5)*2.),2.8);
 float end=smoothstep(0.,.20,vUv.y)*smoothstep(0.,.34,1.-vUv.y);
 float g=noise(vec2(vUv.x*12.,vUv.y+uTime*.018));
 gl_FragColor=vec4(.49,.38,.74,lane*end*(.18+.55*g)*uAlpha);
`

export const gasGiant = `
 vec3 n=normalize(vLocal);
 vec2 band=vec2(atan(n.z,n.x)*2.,n.y*11.);
 float storm=fbm(band+vec2(uTime*.008,fbm(band*1.6)*2.3));
 float strata=sin((n.y+storm*.051)*114.);
 float day=max(0.,dot(n,normalize(vec3(-.91,.51,.47))));
 float rim=pow(1.-max(n.z,0.),3.)*day;
 vec3 tint=mix(vec3(.034,.023,.065),vec3(.57,.40,.47),storm*.65+.18*strata+.15);
 gl_FragColor=vec4(tint*(.13+day*1.4)+rim*vec3(.68,.46,.70),uAlpha);
`

// The thin equatorial disk crosses the black photon sphere in front, while its lensed image arcs above it.
export const singularity = `
 vec2 p=(vUv-.5)*2.;p=mat2(.965,-.26,.26,.965)*p;
 float r=length(p),a=atan(p.y,p.x);
 float hole=.201, outer=smoothstep(0.,.025,r-hole);
 float lens=exp(-abs(r-(hole+.013))*91.)*(.7+.3*sin(a));
 float diskY=p.y+.021*sin(p.x*8.+uTime*.15);
 float flattened=length(vec2(p.x,diskY*6.));
 float disk=exp(-abs(diskY)*24.)*(1.-smoothstep(.56,1.,abs(p.x)))*
            smoothstep(.105,.235,flattened);
 float stream=fbm(vec2(flattened*28.-uTime*.2,3.*a+uPhase));
 float veins=sin(flattened*163.-stream*9.)*.5+.5;
 float ghost=exp(-abs(length(vec2(p.x,p.y*1.12))-.28)*30.)*smoothstep(-.06,.14,p.y);
 float atmosphere=exp(-r*5.)*.37*outer;
 float front=mix(outer,1.,1.-smoothstep(-.08,.01,p.y));
 vec3 color=vec3(.56,.05,.52)*atmosphere+
   vec3(1.,.37,.59)*(disk*front*(.32+stream*1.4+veins*.55)+ghost*.6)+
   vec3(1.,.71,.82)*lens*1.7;
 float alpha=clamp((1.-outer)+disk+ghost+lens+atmosphere,0.,1.);
 gl_FragColor=vec4(color,alpha*uAlpha);
`

export function surface(body:string, additive=false) {
 return new THREE.ShaderMaterial({
   uniforms:{uTime:{value:0},uPhase:{value:0},uAlpha:{value:1},uPointer:{value:new THREE.Vector2()}},
   vertexShader:surfaceVertex,
   fragmentShader:field+'\nvoid main(){\n'+body+'\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
   transparent:true,side:THREE.DoubleSide,depthWrite:false,
   blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
 })
}

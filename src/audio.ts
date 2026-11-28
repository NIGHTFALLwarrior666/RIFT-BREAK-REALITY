// Two low fundamentals, a filtered noise bed and a high resonant partial share a scene envelope.
export class RiftAudio {
 private ctx: AudioContext
 private gain: GainNode
 private filter: BiquadFilterNode
 private oscillators: OscillatorNode[]=[]
 private bed: AudioBufferSourceNode
 constructor(){
  this.ctx=new AudioContext()
  this.gain=this.ctx.createGain()
  this.gain.gain.value=0
  this.gain.connect(this.ctx.destination)
  this.filter=this.ctx.createBiquadFilter()
  this.filter.type='lowpass'
  this.filter.connect(this.gain)
  for(const [i,hz] of [43.65,65.41,131.16,219.3].entries()){
   const o=this.ctx.createOscillator(), level=this.ctx.createGain()
   o.type=i===1?'triangle':'sine'
   o.frequency.value=hz; level.gain.value=[.22,.07,.04,.018][i]
   o.connect(level);level.connect(this.filter);o.start();this.oscillators.push(o)
  }
  const b=this.ctx.createBuffer(1,this.ctx.sampleRate*3,this.ctx.sampleRate), a=b.getChannelData(0)
  let last=0
  for(let i=0;i<a.length;i++){ last=(last+.032*(Math.random()*2-1))/.999; last=Math.max(-.45,Math.min(.45,last))*.982; a[i]=last }
  this.bed=this.ctx.createBufferSource();this.bed.buffer=b;this.bed.loop=true;this.bed.connect(this.filter);this.bed.start()
 }
 async set(on:boolean){if(on)await this.ctx.resume();this.gain.gain.setTargetAtTime(on?.43:0,this.ctx.currentTime,.18)}
 seek(p:number){const t=this.ctx.currentTime, surge=Math.exp(-Math.pow((p-.37)/.065,2))+Math.exp(-Math.pow((p-.84)/.055,2));this.filter.frequency.setTargetAtTime(240+800*surge+190*p,t,.1);this.oscillators[2].frequency.setTargetAtTime(131.16+20*surge+14*p,t,.1)}
 close(){this.bed.stop();this.oscillators.forEach(x=>x.stop());void this.ctx.close()}
}

'use client'
import React,{Component, useCallback, useEffect, useRef, useState} from 'react'
import dynamic from 'next/dynamic'
import Lenis from 'lenis'
import gsap from 'gsap'
import {ScrollTrigger} from 'gsap/ScrollTrigger'
import {chapters,chapterAt,destination,pad,Quality} from './story'
import {Mark,Icon} from './Icons'
import {RiftAudio} from './audio'

const Stage=dynamic(()=>import('./Stage'),{ssr:false})
class Boundary extends Component<{children:React.ReactNode,onLost:()=>void},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true}}componentDidCatch(){this.props.onLost()}render(){return this.state.failed?null:this.props.children}}
type Panel='chapters'|'graphics'|null
function hasGL(){try{const c=document.createElement('canvas'),gl=c.getContext('webgl2',{powerPreference:'high-performance'});if(!gl)return false;gl.getExtension('WEBGL_lose_context')?.loseContext();return true}catch{return false}}
function readPref(k:string){try{return localStorage.getItem('rift-'+k)}catch{return null}}
function writePref(k:string,v:string){try{localStorage.setItem('rift-'+k,v)}catch{}}
export default function Experience(){
 const [view,setView]=useState({index:0,pct:0}),[panel,setPanel]=useState<Panel>(null),[quality,setQuality]=useState<Quality>('high'),[adaptive,setAdaptive]=useState(true),[motion,setMotion]=useState(false),[available,setAvailable]=useState<boolean|null>(null),[ready,setReady]=useState(false),[loaded,setLoaded]=useState(0),[sound,setSound]=useState(false),[notice,setNotice]=useState(''),[full,setFull]=useState(false)
 const progress=useRef(0),lenis=useRef<Lenis|null>(null),audio=useRef<RiftAudio|null>(null),rail=useRef<HTMLDivElement>(null),cursor=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDivElement>(null),trigger=useRef<HTMLElement|null>(null),panelRef=useRef<Panel>(null),raw=useRef<HTMLDivElement>(null)
 const {index,pct}=view,chapter=chapters[index]
 const lost=useCallback(()=>{setAvailable(false);setReady(true)},[]),onReady=useCallback(()=>setReady(true),[])
 useEffect(()=>{const mq=matchMedia('(prefers-reduced-motion: reduce)');const saved=readPref('motion');setMotion(saved===null?!mq.matches:saved==='on');const q=readPref('quality');if(q&&['low','medium','high','ultra'].includes(q))setQuality(q as Quality);else if(innerWidth<700)setQuality('medium');setAdaptive(readPref('adaptive')!=='off');const has=hasGL();setAvailable(has);if(!has)setReady(true);const sync=()=>{if(readPref('motion')===null)setMotion(!mq.matches)};mq.addEventListener('change',sync);return()=>{mq.removeEventListener('change',sync);audio.current?.close();audio.current=null}},[])
 useEffect(()=>{gsap.registerPlugin(ScrollTrigger);const scroller=new Lenis({lerp:motion?.12:1,smoothWheel:motion,anchors:false});lenis.current=scroller;if(panelRef.current)scroller.stop()
  const update=()=>{const p=Math.max(0,Math.min(1,window.scrollY/Math.max(1,document.documentElement.scrollHeight-window.innerHeight)));progress.current=p;const pct=Math.round(p*100),index=chapterAt(p);setView(v=>v.index===index&&v.pct===pct?v:{pct,index});rail.current?.style.setProperty('--progress',String(p));audio.current?.seek(p)}
  const st=ScrollTrigger.create({trigger:raw.current,start:'top top',end:'bottom bottom',onUpdate:update,onRefresh:update})
  scroller.on('scroll',ScrollTrigger.update);const tick=(t:number)=>scroller.raf(t*1000);gsap.ticker.add(tick);window.addEventListener('scroll',update,{passive:true});update()
  return()=>{window.removeEventListener('scroll',update);gsap.ticker.remove(tick);st.kill();scroller.destroy();lenis.current=null}},[motion])
 const go=useCallback((i:number)=>{setPanel(null);lenis.current?.start();const y=destination(i)*(document.documentElement.scrollHeight-innerHeight);if(lenis.current)lenis.current.scrollTo(y,{duration:motion?1.25:0,immediate:!motion,force:true});else scrollTo(0,y)},[motion])
 useEffect(()=>{panelRef.current=panel;if(!panel){lenis.current?.start();trigger.current?.focus({preventScroll:true});return}
  lenis.current?.stop();const frame=requestAnimationFrame(()=>dialog.current?.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true}))
  const trap=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();setPanel(null)}if(e.key==='Tab'){const buttons=Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);const first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}};window.addEventListener('keydown',trap)
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',trap)}},[panel])
 useEffect(()=>{const move=(e:PointerEvent)=>{if(e.pointerType!=='mouse'||!cursor.current)return;cursor.current.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)';cursor.current.dataset.visible=String(motion&&!panel&&!(e.target as HTMLElement)?.closest('button'))};const leave=()=>{if(cursor.current)cursor.current.dataset.visible='false'};const mx=()=>setFull(!!document.fullscreenElement);window.addEventListener('pointermove',move);document.addEventListener('pointerleave',leave);document.addEventListener('fullscreenchange',mx);return()=>{window.removeEventListener('pointermove',move);document.removeEventListener('pointerleave',leave);document.removeEventListener('fullscreenchange',mx)}},[motion,panel])
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),3600);return()=>clearTimeout(t)},[notice])
 const open=(v:Panel,e:React.MouseEvent<HTMLButtonElement>)=>{trigger.current=e.currentTarget;setPanel(v)}
 const toggleSound=async()=>{try{if(!audio.current)audio.current=new RiftAudio();await audio.current.set(!sound);audio.current.seek(progress.current);setSound(!sound)}catch{setNotice('Audio is unavailable in this browser.')}}
 const toggleScreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{setNotice('Fullscreen is unavailable in this window.')}}
 return <main ref={raw} className="scroll-space"><div className={'screen'+(motion?' moving':'')} data-scene={index+1}>
 <div className="still" aria-hidden style={{backgroundImage:'url(/stills/'+pad(index+1)+'.webp)'}}/>
 {available&&<div className={'stage'+(ready?' visible':'')}><Boundary onLost={lost}><Stage progress={progress} motion={motion} quality={quality} adaptive={adaptive} onReady={onReady} onLost={lost} onLoad={setLoaded}/></Boundary></div>}
 <div className="shade" aria-hidden/><div ref={cursor} className="custom-cursor" aria-hidden/>
 <header className="top"><button className="brand" aria-label="Rift, return to the beginning" onClick={()=>go(0)}><Mark/><span>RIFT</span></button>
 <nav aria-label="Experience controls"><button className="chapter-trigger" onClick={e=>open('chapters',e)} aria-haspopup="dialog"><Icon name="chapters"/><span>Chapters</span></button>
 <i className="separator"/><button className={'sound '+(sound?'on':'')} onClick={toggleSound} aria-pressed={sound} aria-label={sound?'Mute sound':'Enable sound'}><span className="wave" aria-hidden>{[2,5,11,7,14,6,3].map((h,i)=><b key={i} style={{height:h,animationDelay:i*-.12+'s'}}/>)}</span>Sound <span>{sound?'on':'off'}</span></button></nav></header>
 <div className="story" key={index}><div className="chapter-label"><span className="beacon"/><span>Chapter {pad(index+1)}</span><i/> <strong>{chapter.name}</strong></div>
 <h1 className={index===2&&available&&ready?'physical':''}>{chapter.lines.map((line,i)=><span key={line} className={i===1?'accent':''}>{line}</span>)}</h1>
 <p>{chapter.description}</p>
 <button className="descend" onClick={()=>go(index===6?0:index+1)}><span className="circle"><Icon name={index===6?'replay':'down'}/></span>{index===6?'Enter again':index===0?'Scroll to descend':'Continue descent'}</button></div>
 <nav className="scene-rail" aria-label="Jump to chapter">{chapters.map((c,i)=><button key={c.name} className={i===index?'selected':''} aria-label={'Chapter '+(i+1)+', '+c.name} aria-current={i===index?'step':undefined} onClick={()=>go(i)}><span>{pad(i+1)}</span><i/></button>)}</nav>
 <footer><div className="progress-unit"><div className="progress-title"><span>Journey progress</span><strong>{String(pct).padStart(3,'0')}<small>%</small></strong></div><div className="meter" ref={rail} role="progressbar" aria-label="Journey progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>{chapters.map((c,i)=><i key={c.name} style={{flex:c.stop-c.start}}><b style={{transform:'scaleX('+Math.max(0,Math.min(1,(progress.current-c.start)/(c.stop-c.start)))+')'}}/></i>)}</div></div>
 <div className="foot-actions"><button onClick={e=>open('graphics',e)} aria-haspopup="dialog"><Icon name="graphics"/><span>Graphics</span></button><i className="separator"/><button className="fullscreen" onClick={toggleScreen} aria-label={full?'Exit fullscreen':'Enter fullscreen'} title={full?'Exit fullscreen':'Enter fullscreen'}><Icon name="expand"/></button></div></footer>
 {!ready&&<div className="load-status" role="status"><i/> {loaded===100?'Preparing dimension':'Loading dimension '+loaded+'%'}</div>}
 {notice&&<div className="notice" role="status">{notice}</div>}
 {panel&&<div className="scrim" onClick={()=>setPanel(null)}><div className={'panel '+panel} ref={dialog} role="dialog" aria-modal="true" aria-labelledby="panel-title" onClick={e=>e.stopPropagation()} data-lenis-prevent><div className="panel-head"><h2 id="panel-title">{panel==='chapters'?'Chapter index':'Graphics'}</h2><button className="close" aria-label="Close panel" onClick={()=>setPanel(null)}><Icon name="close"/></button></div>
 {panel==='chapters'?<div className="entries">{chapters.map((c,i)=><button className={i===index?'active':''} key={c.name} onClick={()=>go(i)}><small>{pad(i+1)}</small><span>{c.name}</span><em>{Math.round(c.start*100)}%</em></button>)}</div>:<div className="settings">
 <fieldset disabled={available===false}><legend>Render quality</legend><div className="preset">{(['low','medium','high','ultra'] as Quality[]).map(q=><button key={q} aria-pressed={q===quality} onClick={()=>{setQuality(q);writePref('quality',q)}}>{q}</button>)}</div></fieldset>
 <button className="setting" disabled={available===false} onClick={()=>{setAdaptive(!adaptive);writePref('adaptive',adaptive?'off':'on')}} aria-pressed={adaptive}>Adaptive resolution<span>{adaptive?'ON':'OFF'}</span></button>
 <button className="setting" aria-pressed={!motion} onClick={()=>{setMotion(!motion);writePref('motion',motion?'off':'on')}}>Reduced motion<span>{motion?'OFF':'ON'}</span></button>
 <p>{available===false?'Illustrated mode · WebGL is unavailable.':'Real-time WebGL renderer'}</p></div>}</div></div>}
 </div></main>
}


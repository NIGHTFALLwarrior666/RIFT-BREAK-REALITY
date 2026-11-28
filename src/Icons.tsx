import React from 'react'
export function Mark(){return <svg aria-hidden="true" viewBox="0 0 48 44" fill="currentColor"><path d="M1 39 17 6h8L9 39zm12 0L29 6h8L21 39zm12 0 7-15 13 15z"/></svg>}
export function Icon({name}:{name:string}){
 const paths:Record<string,React.ReactNode>={
 sound:<><path d="M3 10v4m4-7v10m4-13v16m4-13v10m4-7v4"/></>,
 down:<><path d="M12 4v15m-6-6 6 6 6-6"/></>,
 chapters:<><path d="M3 5h5v5H3zm10 0h5v5h-5zM3 14h5v5H3zm10 0h5v5h-5z"/></>,
 close:<path d="m5 5 14 14M19 5 5 19"/>,
 graphics:<><path d="M3 7h10m4 0h4M3 17h4m4 0h10"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></>,
 expand:<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>,
 replay:<><path d="M5 8a8 8 0 1 1-1 7M4 3v6h6"/></>,
 check:<path d="m4 12 5 5L20 6"/>,chevron:<path d="m8 4 8 8-8 8"/>}
 return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter">{paths[name]}</svg>
}

import type { Metadata, Viewport } from 'next'
import './style.css'
export const metadata: Metadata = { title: 'RIFT — BREAK REALITY', description: 'Follow a fractured celestial object through seven interactive chapters. An original real-time 3D scroll experience.', icons: { icon: '/rift.svg' } }
export const viewport: Viewport = {width:'device-width', initialScale:1, themeColor:'#090910'}
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>}

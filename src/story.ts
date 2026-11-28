export const chapters = [
 {name:'The Void',lines:['REALITY IS','FRAGILE.'],start:0,stop:.15,description:'A fractured sphere hangs in the silence. Move closer.'},
 {name:'The Awakening',lines:['SOMETHING','IS BREAKING.'],start:.15,stop:.30,description:'Light leaks through the seams. The shell begins to give.'},
 {name:'The Breach',lines:['BREAK','REALITY.'],start:.30,stop:.45,description:'The shell gives way. Each fragment carries a piece of the void.'},
 {name:'Enter the Rift',lines:['ENTER','THE RIFT.'],start:.45,stop:.60,description:'Beyond the event horizon, distance loses its meaning.'},
 {name:'The Forgotten World',lines:['BEYOND','THE KNOWN.'],start:.60,stop:.75,description:'Ancient towers drift above the clouds of a world long gone.'},
 {name:'The Collapse',lines:['NOTHING IS','PERMANENT.'],start:.75,stop:.90,description:'Gravity turns inward. Even the mountains begin to fall.'},
 {name:'The Rebirth',lines:['REALITY IS YOURS','TO REBUILD.'],start:.90,stop:1,description:'The dust remembers its shape. A new dimension takes form.'}
]
export type Quality = 'low' | 'medium' | 'high' | 'ultra'
export const pad = (n:number) => String(n).padStart(2,'0')
export const chapterAt = (p:number) => Math.min(6,Math.floor((p+.000001)/.15))
export const destination = (i:number) => i===0?0:i===6?1:chapters[i].start+.047

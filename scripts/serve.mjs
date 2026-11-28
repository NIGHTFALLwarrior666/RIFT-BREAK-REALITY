import http from 'node:http'
import {createReadStream,existsSync,statSync} from 'node:fs'
import {resolve,extname,sep} from 'node:path'
const root=resolve('out')
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain','.json':'application/json'}
http.createServer((req,res)=>{let file;try{file=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname))}catch{res.writeHead(400).end();return}if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return}if(existsSync(file)&&statSync(file).isDirectory())file=resolve(file,'index.html');if(!existsSync(file)){res.writeHead(404).end();return}res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');createReadStream(file).pipe(res)}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+(process.env.PORT||4173)))

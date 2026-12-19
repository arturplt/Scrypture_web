import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'

const {outputFiles} = await build({
  stdin:{contents:"import {createRoot} from 'react-dom/client';import {Studio} from './src/fireworks/Studio';createRoot(document.getElementById('root')).render(<Studio/>)",resolveDir:process.cwd(),loader:'tsx'},
  external:['/assets/frames/*'],jsx:'automatic',bundle:true,minify:true,write:false,outfile:'studio.js',define:{'process.env.NODE_ENV':'"production"'}
})
const uri=(file,mime)=>'data:'+mime+';base64,'+readFileSync('public/assets/'+file).toString('base64')
const files={}
for(const path of ['lake.png','audio/manifest.json','audio/fireworks.wav']){
  files[path]=uri('Fireworks/'+path,path.endsWith('.png')?'image/png':path.endsWith('.wav')?'audio/wav':'application/json')
}
const css=outputFiles.find(f=>f.path.endsWith('.css')).text.replace(/\/assets\/(frames\/[a-z_]+\.png)/g,(_,name)=>uri(name,'image/png'))
writeFileSync('Pyrorite.html' ,`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pyrorite · Scrypture</title><style>body{margin:0;background:#23211a}@font-face{font-family:'Press Start 2P';src:url(${uri('fonts/press_start_2p.ttf','font/ttf')})}${css}</style><div id="root"></div><script>window.fireworkFiles=${JSON.stringify(files)};</script><script>${outputFiles.find(f=>f.path.endsWith('.js')).text.replace(/<\/script/gi,'<\\/script')}</script></html>`)

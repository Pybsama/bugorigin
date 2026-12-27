import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
createServer((req,res)=>{
 if(!['/','/price.js','/catalog.json'].includes(req.url)){res.writeHead(404);res.end();return}
 res.setHeader('content-type',req.url==='/'?'text/html; charset=utf-8':req.url.endsWith('js')?'text/javascript':'application/json')
 res.end(readFileSync(req.url==='/'?'index.html':req.url.slice(1)))
}).listen(Number(process.argv[2]||4179),'127.0.0.1')

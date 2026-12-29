import http from 'node:http';
import worker from '../worker/index.js';
import {db} from './local-db.mjs';
const env={DB:db()};
const idx=process.argv.indexOf('--port'); const port=Number(idx>=0?process.argv[idx+1]:process.env.PORT||4173);
http.createServer(async(req,res)=>{
 try{let chunks=[];for await(const chunk of req)chunks.push(chunk);let data=Buffer.concat(chunks);let r=await worker.fetch(new Request('http://127.0.0.1:'+port+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch(e){res.writeHead(500);res.end(String(e))}
}).listen(port,'0.0.0.0',()=>console.log('Preview listening',port));

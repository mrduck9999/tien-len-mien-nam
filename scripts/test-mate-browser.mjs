// Optional real Chrome smoke. Uses a fresh profile and in-memory SQLite only.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import worker from '../worker/index.js';
import {db} from './local-db.mjs';
import {Chess} from '../worker/games/chess.js';
import {Xiangqi} from '../worker/games/xiangqi.js';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const env={DB:db()},server=http.createServer(async(req,res)=>{try{const chunks=[];for await(const x of req)chunks.push(x);const data=Buffer.concat(chunks),r=await worker.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'hub-mate-chrome-'));
const chrome=spawn(process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'google-chrome'),['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let spawnError;chrome.on('error',err=>spawnError=err);
const sockets=[];
try{
 let port;for(let i=0;i<100&&!port;i++){if(spawnError)throw spawnError;try{port=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0])}catch{}if(!port)await delay(100)}assert.ok(port,'DevTools available');
 const dev='http://127.0.0.1:'+port;
 async function newTab(game,room){const target=await (await fetch(dev+'/json/new?'+encodeURIComponent(origin+'/'+game),{method:'PUT'})).json();const ws=new WebSocket(target.webSocketDebuggerUrl);sockets.push(ws);await new Promise((ok,err)=>{ws.onopen=ok;ws.onerror=err});let id=0;const pending=new Map();ws.onmessage=e=>{const x=JSON.parse(e.data),p=pending.get(x.id);if(p){pending.delete(x.id);x.error?p.reject(Error(x.error.message)):p.resolve(x.result)}};
  const rpc=(method,params={})=>new Promise((resolve,reject)=>{const k=++id;pending.set(k,{resolve,reject});ws.send(JSON.stringify({id:k,method,params}))});
  const ev=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+': '+r.exceptionDetails.exception?.description);return r.result.value};
  const active=async()=>{await fetch(dev+'/json/activate/'+target.id)};
  const wait=async(expression)=>{await active();for(let i=0;i<50;i++){try{if(await ev(expression))return}catch{}await delay(100)}throw Error('Timeout: '+expression+' | '+await ev('document.body.innerText.slice(0,1000)'))};
  await wait("document.readyState==='complete'&&!!document.getElementById('practice')");
  if(room){await ev('sessionStorage.setItem('+JSON.stringify('hub.v7.'+game)+','+JSON.stringify(JSON.stringify(room))+')');await rpc('Page.reload');await wait("document.querySelector('#board button')!==null")}
  return {ev,rpc,wait,active};
 }
 const call=async(game,op,body,token='')=>{const r=await fetch(origin+'/board/api/'+game+'/'+op,{method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
 const setup=async(game,fixture)=>{const a=await call(game,'create',{name:'Người Đỏ/Trắng',capacity:2}),b=await call(game,'join',{name:'Người Đen',code:a.code});await call(game,'start',{code:a.code},a.token);if(fixture){const k='board:'+game+':'+a.code,row=await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(k).first(),s=JSON.parse(row.state);s.g=fixture;await env.DB.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(s),k).run()}return [a,b].map(x=>({code:x.code,token:x.token}))};
 const click=async(tab,game,a,b)=>{await tab.wait("document.getElementById('phase').textContent==='Đến lượt bạn'");const sel=game==='chess'?s=>'#board button[aria-label^="'+s+' "]':s=>'#board button[data-square="'+s+'"]';await tab.ev('document.querySelector('+JSON.stringify(sel(a))+').click()');await tab.ev('document.querySelector('+JSON.stringify(sel(b))+').click()')};
 const check=async(tab,game,winner,loser,kind='mate')=>{await tab.wait("!document.getElementById('resultBanner').hidden&&document.getElementById('resultBanner').dataset.kind==="+JSON.stringify(kind));const r=await tab.ev("({title:resultTitle.textContent,detail:resultDetail.textContent,marked:board.querySelectorAll('.ch-checked,.xq-checked').length,visible:board.getBoundingClientRect().width>0,targets:board.querySelectorAll('.ch-target,.xq-go').length})");assert.match(r.title,/Chiếu bí/);assert.ok(r.detail.includes(winner)&&r.detail.includes(loser));assert.equal(r.marked,1);assert.equal(r.visible,true);assert.equal(r.targets,0);await tab.rpc('Page.reload');await tab.wait("!document.getElementById('resultBanner').hidden&&document.getElementById('resultBanner').dataset.kind==='mate'");assert.equal(await tab.ev("resultDetail.textContent"),r.detail);await tab.rpc('Emulation.setDeviceMetricsOverride',{width:375,height:780,deviceScaleFactor:1,mobile:true});assert.ok(await tab.ev("document.documentElement.scrollWidth<=window.innerWidth"));};
 const [w,b]=await setup('chess'),white=await newTab('chess',w),black=await newTab('chess',b);
 await click(white,'chess','f2','f3');await click(black,'chess','e7','e5');await click(white,'chess','g2','g4');await click(black,'chess','d8','h4');
 await check(white,'chess','Người Đen','Người Đỏ/Trắng');await check(black,'chess','Người Đen','Người Đỏ/Trắng');console.log('Chrome chess: 4 actual UI moves, both clients see mate and highlight; rejoin + mobile pass.');
 const X=Xiangqi(),x=X.start(2);x.board.fill('.');for(const [a,b,p] of [[4,0,'k'],[3,9,'K'],[5,9,'R'],[0,2,'R'],[0,1,'R']])x.board[a+9*b]=p;x.history=[x.board.join('')+'0'];
 const [r,k]=await setup('xiangqi',x),red=await newTab('xiangqi',r),dark=await newTab('xiangqi',k);
 await click(red,'xiangqi','a7','e7');await check(red,'xiangqi','Người Đỏ/Trắng','Người Đen');await check(dark,'xiangqi','Người Đỏ/Trắng','Người Đen');console.log('Chrome xiangqi: actual final UI move, both clients see mate + highlight; rejoin + mobile pass.');
 const solo=await newTab('xiangqi');await solo.ev("document.getElementById('practice').click()");await solo.wait("document.querySelector('#board button')!==null");await solo.ev("(()=>{let v=JSON.parse(sessionStorage.getItem('hub.v7.xiangqi.solo'));v.g="+JSON.stringify(x)+";sessionStorage.setItem('hub.v7.xiangqi.solo',JSON.stringify(v))})()");await solo.rpc('Page.reload');await solo.wait("document.querySelector('#board button')!==null");await click(solo,'xiangqi','a7','e7');await check(solo,'xiangqi','Bạn','Máy 1');console.log('Chrome solo: real final UI move, result persists on refresh; mobile pass.');
}finally{
 for(const socket of sockets)socket.close();
 chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(1500)]);server.closeAllConnections();await new Promise(r=>server.close(r));
 if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('hub-mate-chrome-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});
}

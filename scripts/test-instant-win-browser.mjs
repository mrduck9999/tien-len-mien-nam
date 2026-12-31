// Optional real Chrome smoke. Uses a fresh profile and in-memory SQLite only.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import worker from '../worker/index.js';
import {db} from './local-db.mjs';
import {Engine} from '../worker/index.js';
import {withDeck,ordinaryDeck} from './test-deal.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const E=Engine(),four=[48,49,50,51,0,4,8,12,16,20,24,28,32],six=[2,3,10,11,18,19,26,27,34,35,42,43,44];
function oneWinner(hand,i){for(;;){const rest=ordinaryDeck().filter(c=>!hand.includes(c)),d=rest.slice(0,i*13).concat(hand,rest.slice(i*13));if([0,1,2,3].every(j=>i===j||!E.instantReason(d.slice(j*13,j*13+13))))return d}}
const decks=[oneWinner(four,2),oneWinner(six,0)],env={DB:db()},server=http.createServer(async(req,res)=>{try{const chunks=[];for await(const x of req)chunks.push(x);const data=Buffer.concat(chunks),run=()=>worker.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env),r=req.url==='/api/start'&&decks.length?await withDeck(decks.shift(),run):await run();res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'hub-instant-chrome-'));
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
  await wait("document.readyState==='complete'&&!!document.getElementById('solo')");
  if(room){await ev('sessionStorage.setItem('+JSON.stringify('tlroom')+','+JSON.stringify(JSON.stringify(room))+')');await rpc('Page.reload');await wait("!document.getElementById('waiting').hidden")}
  return {ev,rpc,wait,active};
 }
 const call=async(op,b,t='')=>{const r=await fetch(origin+'/api/'+op,{method:'POST',headers:{authorization:'Bearer '+t},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json()};
 const a=await call('create',{name:'Host',timeoutSeconds:10,showOpponentCounts:false}),b=await call('join',{name:'Guest',code:a.code});
 for(let i=0;i<2;i++)await call('slots',{code:a.code,action:'addBot'},a.token);
 const host=await newTab('',{code:a.code,token:a.token}),guest=await newTab('',{code:b.code,token:b.token});
 async function check(tab,needle,round){await tab.wait("!document.getElementById('winner').hidden&&document.getElementById('winnerReason').textContent.includes("+JSON.stringify(needle)+")");const out=await tab.ev("({title:winnerName.textContent,reason:winnerReason.textContent,rows:[...resultList.children].map(x=>x.textContent),clock:clock.hidden,play:play.disabled,pass:pass.disabled,ledger:roundScoreBody.textContent})");assert.ok(out.title.includes('tới trắng'));assert.equal(out.rows.length,4);assert.ok(out.rows.some(s=>s.includes('+6')));assert.equal(out.rows.filter(s=>s.includes('-2')).length,3);assert.ok(out.rows.every(s=>!s.includes('-4')));assert.ok(out.clock&&out.play&&out.pass);assert.ok(out.ledger.includes('Ván '+round+' · Tới trắng'));return out}
 await host.active();await host.ev("document.getElementById('start').click()");await check(host,'4 heo',1);await check(guest,'4 heo',1);await guest.rpc('Page.reload');await check(guest,'4 heo',1);
 await host.active();await host.ev("document.getElementById('next').click()");await check(host,'6 đôi',2);await check(guest,'6 đôi',2);console.log('Chrome two online players: bot four heo, host six pairs next round, scores, disabled turns, reconnect pass.');
 const solo=await newTab('');const d=oneWinner(six,0),src=Array.from({length:52},(_,i)=>i),js=[];for(let i=51;i>0;i--){const j=src.indexOf(d[i]);js.push(j);[src[i],src[j]]=[src[j],src[i]]}
 await solo.ev("(()=>{const vals="+JSON.stringify(js)+",orig=crypto.getRandomValues;crypto.getRandomValues=function(b){if(b instanceof Uint32Array&&b.length===1&&vals.length){b[0]=vals.shift();return b}return orig.call(this,b)};document.getElementById('solo').click();crypto.getRandomValues=orig})()");
 await check(solo,'6 đôi',1);console.log('Chrome solo: actual start button, six-pairs automatic win before turns, scores +6/-2 and no timer.');
}finally{
 for(const socket of sockets)socket.close();
 chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(1500)]);server.closeAllConnections();await new Promise(r=>server.close(r));
 if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('hub-instant-chrome-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});
}


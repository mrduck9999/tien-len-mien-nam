// Real offline Chrome rank reaction smoke, isolated in-memory server only.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import worker from '../worker/index.js';
import {db} from './local-db.mjs';
import {withDeck,deckWith} from './test-deal.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const four=[48,49,50,51,0,4,8,12,16,20,24,28,32],decks=[deckWith([four])],env={DB:db()};
const server=http.createServer(async(req,res)=>{try{
 const chunks=[];for await(const x of req)chunks.push(x);
 const data=Buffer.concat(chunks),run=()=>worker.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env);
 const r=req.url==='/api/start'&&decks.length?await (async()=>{const old=Math.random;Math.random=()=>.9;try{return await withDeck(decks.shift(),run)}finally{Math.random=old}})():await run();
 let bytes=Buffer.from(await r.arrayBuffer());
 if(req.url==='/\u003fqaRankSolo=1'){
  const html=bytes.toString('utf8'),tag=';(function Client';
  assert.ok(html.includes(tag),'serialized Client entry');
  bytes=Buffer.from(html.replace(tag,";const RealEngine=Engine;Engine=function(){const e=RealEngine();return {...e,start:(players)=>{const g=e.start(players);return Object.assign(g,{hands:[[0],[4],[8],[12]],table:[],first:false,last:-1,turn:0,winner:null,firstWinner:null,instantWin:null,placements:[null,null,null,null],rankPoints:[0,0,0,0],chopPoints:[0,0,0,0],rotPoints:[0,0,0,0],scoreAdjustment:[0,0,0,0],scoreHistory:[],passed:[],extra:[],seq:0,chop:null,reaction:null,rankReactions:[],history:[]})}}};(function Client"));
 }
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(bytes);
}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'hub-rank-chrome-'));
const chrome=spawn(process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'google-chrome'),['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let spawnError;chrome.on('error',err=>spawnError=err);const sockets=[];
try{
 let port;for(let i=0;i<100&&!port;i++){if(spawnError)throw spawnError;try{port=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0])}catch{}if(!port)await delay(100)}assert.ok(port,'DevTools available');
 const dev='http://127.0.0.1:'+port;
 async function tab(url,room,mobile=false){
  const target=await (await fetch(dev+'/json/new?'+encodeURIComponent(origin+'/'+url),{method:'PUT'})).json(),ws=new WebSocket(target.webSocketDebuggerUrl);sockets.push(ws);await new Promise((ok,err)=>{ws.onopen=ok;ws.onerror=err});let id=0;const pending=new Map();
  ws.onmessage=e=>{const x=JSON.parse(e.data),p=pending.get(x.id);if(p){pending.delete(x.id);x.error?p.reject(Error(x.error.message)):p.resolve(x.result)}};
  const rpc=(method,params={})=>new Promise((resolve,reject)=>{const k=++id;pending.set(k,{resolve,reject});ws.send(JSON.stringify({id:k,method,params}))});
  const ev=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+': '+r.exceptionDetails.exception?.description);return r.result.value};
  const active=async()=>{await fetch(dev+'/json/activate/'+target.id)};
  const wait=async(expression)=>{await active();for(let i=0;i<100;i++){try{if(await ev(expression))return}catch{}await delay(80)}throw Error('Timeout: '+expression+' | '+await ev('document.body.innerText.slice(0,800)'))};
  await wait("document.readyState==='complete'&&!!document.getElementById('solo')");
  if(mobile)await rpc('Emulation.setDeviceMetricsOverride',{width:412,height:840,deviceScaleFactor:1,mobile:true});
  if(room){await ev('sessionStorage.setItem('+JSON.stringify('tlroom')+','+JSON.stringify(JSON.stringify(room))+')');await rpc('Page.reload');await wait("!document.getElementById('waiting').hidden||!document.getElementById('game').hidden")}
  return {rpc,ev,wait,active};
 }
 const call=async(op,b=null,t='')=>{const r=await fetch(origin+'/api/'+op,{method:b?'POST':'GET',headers:{authorization:'Bearer '+t,...(b?{'content-type':'application/json'}:{})},...(b?{body:JSON.stringify(b)}:{})});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j};
 const h=await call('create',{name:'Winner',timeoutSeconds:0,showOpponentCounts:false}),j=await call('join',{code:h.code,name:'Last'});
 for(let i=0;i<2;i++)await call('slots',{code:h.code,action:'close'},h.token);
 const host=await tab('',{code:h.code,token:h.token}),guest=await tab('',{code:h.code,token:j.token},true);
 const v=await call('start',{code:h.code},h.token);assert.equal(v.game.instantWin,'four-twos');assert.equal(v.game.rankReactions.find(x=>x.seat===0).image,'smile_2');
 const visible=(i,file)=>"(()=>{const x=document.getElementById('rankReaction"+i+"');return !!x&&!x.hidden&&x.querySelector('img').src.endsWith('/"+file+"')&&x.querySelector('img').naturalWidth>0})()";
 async function checkPosition(t,seat,you,n){
  const expr="(()=>{const el=document.getElementById('rankReaction"+seat+"'),parent=document.getElementById('seatReactionLayer'),self="+you+",n="+n+",seat="+seat+",mapping=n===2?[null,1,null]:n===3?[1,null,2]:[1,2,3],anchor=seat===self?document.querySelector('#handArea .handtop'):document.getElementById('op'+(mapping.indexOf((seat-self+n)%n)+1)),a=anchor.getBoundingClientRect(),layer=parent.getBoundingClientRect();return {x:parseFloat(el.style.left),y:parseFloat(el.style.top),ex:Math.min(layer.width-40,Math.max(40,a.left-layer.left+a.width/2)),ey:a.top-layer.top+a.height/2+(seat===self?-25:0),kind:el.dataset.rankKind,seat:el.dataset.seat,visible:getComputedStyle(el).visibility}})()";
  const pos=await t.ev(expr);assert.equal(pos.seat,String(seat));assert.equal(pos.visible,'visible');assert.ok(Math.abs(pos.x-pos.ex)<1.5&&Math.abs(pos.y-pos.ey)<1.5,JSON.stringify(pos));return pos.kind;
 }
 for(const [t,you] of [[host,0],[guest,1]]){
  await t.wait(visible(0,'smile_2.png')+'&&'+visible(1,'sos_1.jpg'));
  assert.equal(await checkPosition(t,0,you,2),'rank-win');assert.equal(await checkPosition(t,1,you,2),'rank-last');
  assert.ok(await t.ev("!winner.hidden&&chopCinema.hidden"));
 }
 // Expire, then refresh: persisted event must not reappear.
 await delay(Math.max(0,Math.max(...v.game.rankReactions.map(x=>x.until))-Date.now()+400));
 await guest.wait("document.querySelectorAll('.rank-reaction:not([hidden])').length===0");await guest.rpc('Page.reload');
 await guest.wait("!winner.hidden&&document.querySelectorAll('.rank-reaction:not([hidden])').length===0");
 console.log('Real Chrome online desktop/mobile: smile_2 & SOS loaded, exact seat positions for both perspectives, expired refresh no replay.');
 const solo=await tab('?qaRankSolo=1');
 await solo.ev("Math.random=()=>.1;document.getElementById('solo').click();document.getElementById('hint').click();document.getElementById('play').click()");
 await solo.wait(visible(0,'smile_1.jpg'));assert.equal(await checkPosition(solo,0,0,4),'rank-win');
 await solo.wait(visible(3,'sos_1.jpg'));assert.equal(await checkPosition(solo,3,0,4),'rank-last');
 console.log('Real Chrome solo: actual deal/hint/play yields smile_1 on first seat and SOS on last bot seat.');
}finally{
 for(const socket of sockets)socket.close();
 chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(1500)]);server.closeAllConnections();await new Promise(r=>server.close(r));
 if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('hub-rank-chrome-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});
}

import {HUB_VERSION} from '../worker/shared/release.js';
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
import {withDeck,deckWith} from './test-deal.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const E=Engine(),pairs=[4,5,8,9,12,13],hostHand=[0,2,6,10,14,18,22,26,32,33,34,35,50],guestHand=[...pairs,1,7,15,19,23,27,31];
const decks=[deckWith([hostHand,guestHand]),deckWith([[48,49,50,51,0,4,8,12,16,20,24,28,32],[1,5,9,13,17,21,25,29,33,37,41,45,2]])],env={DB:db()},server=http.createServer(async(req,res)=>{try{const chunks=[];for await(const x of req)chunks.push(x);const data=Buffer.concat(chunks),run=()=>worker.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env),r=req.url==='/api/start'&&decks.length?await withDeck(decks.shift(),run):await run();const bytes=Buffer.from(await r.arrayBuffer());if(req.url==='/\u003fqaSolo=1'||req.url==='/\u003fqaExtra=1'){const extra=req.url.includes('qaExtra');let html=bytes.toString('utf8').replace(';(function Client',";const RealEngine=Engine;Engine=function(){const e=RealEngine();return {...e,start:(players)=>{const g=e.start(players);return Object.assign(g,{hands:[[0,1,4,5,8,9,47],[46],[42],[38]],table:[50],last:3,turn:0,first:false,winner:null,firstWinner:null,instantWin:null,placements:[null,null,null,null],rankPoints:[0,0,0,0],chopPoints:[0,0,0,0],scoreHistory:[],passed:[],seq:0,chop:null,history:[]})}}};(function Client");if(extra)html=html.replace("hands:[[0,1,4,5,8,9,47],[46],[42],[38]],table:[50],last:3,turn:0","hands:[[12,13,16,17,20,21,24,25,47],[46],[42],[38]],table:[0,1,4,5,8,9],last:3,turn:0").replace("passed:[],seq:0,chop:null,history:[]","passed:[0],extra:[0],seq:0,chop:null,history:[]");res.writeHead(r.status,Object.fromEntries(r.headers));res.end(html);}else{res.writeHead(r.status,Object.fromEntries(r.headers));res.end(bytes);}}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'hub-chop-chrome-'));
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
  const wait=async(expression)=>{await active();for(let i=0;i<120;i++){try{if(await ev(expression))return}catch{}await delay(100)}throw Error('Timeout: '+expression+' | '+await ev('document.body.innerText.slice(0,1000)'))};
  await wait("document.readyState==='complete'&&!!document.getElementById('solo')");
  if(room){await ev('sessionStorage.setItem('+JSON.stringify('tlroom')+','+JSON.stringify(JSON.stringify(room))+')');await rpc('Page.reload');await wait("!document.getElementById('waiting').hidden||!document.getElementById('game').hidden")}
  return {ev,rpc,wait,active};
 }
 const call=async(op,b,t='')=>{const r=await fetch(origin+'/api/'+op,{method:'POST',headers:{authorization:'Bearer '+t},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json()};
 const a=await call('create',{name:'Host',timeoutSeconds:30,showOpponentCounts:false}),b=await call('join',{name:'Guest',code:a.code});
 for(let i=0;i<2;i++)await call('slots',{code:a.code,action:'close'},a.token);
 const host=await newTab('',{code:a.code,token:a.token}),guest=await newTab('',{code:b.code,token:b.token});
 await call('start',{code:a.code},a.token);
 const move=async(token,cards,pass=false)=>{const state=await (await fetch(origin+'/api/state?code='+a.code,{headers:{authorization:'Bearer '+token}})).json();return call('move',{code:a.code,cards,pass,gameRev:state.gameRev},token)};
 await move(a.token,[0]);await move(b.token,[],true);await move(a.token,[50]);
 const res=await move(b.token,pairs);assert.equal(res.game.chop.kind,'three-pairs');assert.equal(res.game.chop.points,2);
 assert.equal(res.game.chop.cinemaStart-res.game.chop.at,1100);assert.equal(res.game.chop.cinemaEnd-res.game.chop.cinemaStart,8000);
 const end=res.game.chop.cinemaEnd,rev=res.gameRev;assert.equal(res.deadline,end+30000);
 for(const t of [host,guest]){
  await t.wait("!chopCinema.hidden && document.querySelector('main').inert && !threePairsVfx.hidden && threePairsVfx.currentTime>0.05 && threePairsVfx.videoWidth===640");
  assert.ok(await t.ev("getComputedStyle(document.querySelector('main')).visibility==='hidden' && play.disabled && pass.disabled && hint.disabled"));
  const bounds=await t.ev("({overlay:chopCinema.getBoundingClientRect().width,stage:threePairsVfx.getBoundingClientRect().height,screen:innerWidth,h:innerHeight})");assert.equal(bounds.overlay,bounds.screen);assert.ok(bounds.stage>bounds.h*.6);
 }
 const blocked=await fetch(origin+'/api/move',{method:'POST',headers:{authorization:'Bearer '+a.token},body:JSON.stringify({code:a.code,cards:[],pass:true,gameRev:rev})});assert.equal(blocked.status,400);
 const frozen=await (await fetch(origin+'/api/state?code='+a.code,{headers:{authorization:'Bearer '+a.token}})).json();assert.equal(frozen.gameRev,rev);assert.equal(frozen.deadline,end+30000);assert.equal(frozen.game.chopPoints[0],-2);
 // Reconnect during the event: seek into the shared timeline, not play from zero.
 await guest.active();await guest.rpc('Page.reload');await guest.wait("!chopCinema.hidden && document.querySelector('main').inert && threePairsVfx.currentTime>0.2");
 await guest.rpc('Emulation.setDeviceMetricsOverride',{width:412,height:840,deviceScaleFactor:1,mobile:true});
 const mobile=await guest.ev("({w:chopCinema.getBoundingClientRect().width,h:chopCinema.getBoundingClientRect().height,iw:innerWidth,ih:innerHeight})");assert.equal(mobile.w,mobile.iw);assert.equal(mobile.h,mobile.ih);
 await delay(Math.max(0,end-Date.now()+150));
 for(const t of [host,guest])await t.wait("chopCinema.hidden && !document.querySelector('main').inert && getComputedStyle(document.querySelector('main')).visibility!=='hidden'");
 for(const t of [host,guest]){
  await t.wait("!actorReaction.hidden&&!targetReaction.hidden&&actorReaction.dataset.seat==='1'&&targetReaction.dataset.seat==='0'&&actorReaction.querySelector('img').naturalWidth>0");
  assert.ok(await t.ev("actorReaction.querySelector('img').src.includes('smile_1.jpg') && targetReaction.querySelector('img').src.includes('cry_')"));
 }
 await host.wait("targetReaction.querySelector('img').src.includes('cry_2.jpg')&&!targetReaction.hidden");
 // Original pig victim counters using a valid quad. Stacked settlement reverses previous 2 and charges 4B.
 const revenge=await move(a.token,[32,33,34,35]);assert.equal(revenge.game.reaction.kind,'counter');assert.equal(revenge.game.reaction.actor,0);assert.deepEqual(revenge.game.chopPoints,[4,-4]);
 await delay(Math.max(0,revenge.game.chop.cinemaEnd-Date.now()+100));
 for(const t of [host,guest]){await t.wait("!actorReaction.hidden&&actorReaction.dataset.seat==='0'&&actorReaction.querySelector('img').src.includes('supr_1.jpg')&&actorReaction.querySelector('img').naturalWidth>0");assert.ok(await t.ev("!targetReaction.hidden&&targetReaction.dataset.seat==='1'"))}
 console.log('Seat reactions: smile/cry at correct seats, cry1→cry2, revenge quad supr_1, stacked points +4/-4.');
 console.log('Chrome two clients: opaque full-screen cinema, shared 9.1s pause with 8s video, all cards concealed/inert, blocked API, reconnect seeks, mobile viewport, resume score intact.');
 const solo=await newTab('?qaSolo=1');
 await solo.rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await solo.ev("document.getElementById('solo').click();document.getElementById('hint').click();document.getElementById('play').click()");
 await solo.wait("!chopCinema.hidden && !cinemaFallback.hidden && threePairsVfx.hidden && document.querySelector('main').inert");
 const initial=await solo.ev("document.getElementById('history').textContent");
 await delay(1800);
 assert.equal(await solo.ev("document.getElementById('history').textContent"),initial,'solo bots do not advance under cinema');
 assert.ok(await solo.ev("play.disabled&&pass.disabled"));
 await solo.wait("chopCinema.hidden && !document.querySelector('main').inert");
 await solo.wait("document.getElementById('history').textContent!=="+JSON.stringify(initial));
 console.log('Chrome solo: reduced-motion fallback stays black, actual Hint/Play triggers pause; bots do not progress until cinematic ends.');
 const extra=await newTab('?qaExtra=1');await extra.ev("document.getElementById('solo').click()");
 await extra.wait("!clock.hidden && clockTime.textContent.includes('15') && document.querySelectorAll('#hand .chosen').length===8 && !play.disabled");
 assert.equal(await extra.ev("document.querySelector('.hub-version').textContent"),HUB_VERSION);
 await extra.ev("window.__realNow=Date.now;Date.now=()=>window.__realNow()+16000");
 await extra.wait("document.getElementById('history').textContent.includes('hết giờ') || document.getElementById('history').textContent.includes('tự bỏ lượt')");
 await extra.ev("Date.now=window.__realNow");
 console.log('Chrome solo extra: auto-select legal 4 pairs, 15s fixed countdown and actual timeout pass; version visible.');

 // Score editing: actual host controls, invalid total, saved audit, guest visibility.
 const h=await call('create',{name:'Score host',timeoutSeconds:0,blackPoints:3,redPoints:99,rot:false,stackChops:false,pairTwoChop:true}),j=await call('join',{code:h.code,name:'Score guest'});
 assert.equal(h.rules.red,6);assert.equal(h.rules.rot,false);assert.equal(h.rules.stackChops,false);assert.equal(h.rules.pairTwoChop,true);
 for(let i=0;i<2;i++)await call('slots',{code:h.code,action:'close'},h.token);
 const ht=await newTab('',{code:h.code,token:h.token}),gt=await newTab('',{code:h.code,token:j.token});
 const win=await call('start',{code:h.code},h.token);assert.equal(win.game.instantWin,'four-twos');assert.deepEqual(win.game.scores,[6,-6]);
 await ht.wait("!winner.hidden && roundScoreBody.querySelector('button')");
 await ht.ev("roundScoreBody.querySelector('button').click()");await ht.wait("scoreEditDialog.open");
 await ht.ev("(()=>{const vals=scoreEditFields.querySelectorAll('input');vals[0].value=9;vals[1].value=-8;scoreEditForm.requestSubmit()})()");
 assert.ok(await ht.ev("scoreEditError.textContent.includes('0')"));
 await ht.ev("scoreEditFields.querySelectorAll('input')[1].value=-9;scoreEditForm.requestSubmit()");
 await ht.wait("!scoreEditDialog.open && roundScoreBody.querySelector('.edited-row') && roundScoreFoot.textContent.includes('+9')");
 await gt.wait("roundScoreBody.querySelector('.edited-row') && roundScoreFoot.textContent.includes('+9')");
 await gt.ev("roundScoreBody.querySelector('button').click()");await gt.wait("scoreAuditDialog.open && scoreAuditList.textContent.includes('+6') && scoreAuditList.textContent.includes('+9')");
 console.log('Score editing actual Chrome: host only, reject sum nonzero, edited yellow, audit visible to guest, totals update.');



}finally{
 for(const socket of sockets)socket.close();
 chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(1500)]);server.closeAllConnections();await new Promise(r=>server.close(r));
 if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('hub-chop-chrome-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});
}


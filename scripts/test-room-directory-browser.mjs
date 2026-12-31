// Optional real Chrome browser smoke, test-only in-memory SQLite rooms.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import worker from '../worker/index.js';
import {db} from './local-db.mjs';
import {ordinaryDeck,withDeck} from './test-deal.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms)),DB=db(),env={DB};
const server=http.createServer(async(req,res)=>{try{
 const chunks=[];for await(const x of req)chunks.push(x);
 const data=Buffer.concat(chunks),run=()=>worker.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env);
 const r=req.url==='/api/start'?await withDeck(ordinaryDeck(),run):await run();res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'hub-room-directory-'));
const chrome=spawn(process.env.CHROME_PATH||(process.platform==='win32'?'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe':'google-chrome'),['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let spawnError;chrome.on('error',e=>spawnError=e);const sockets=[];
try{
 let port;for(let i=0;i<100&&!port;i++){if(spawnError)throw spawnError;try{port=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0])}catch{}if(!port)await delay(100)}assert.ok(port);
 const dev='http://127.0.0.1:'+port;
 async function tab(room){
  const target=await(await fetch(dev+'/json/new?'+encodeURIComponent(origin+'/'),{method:'PUT'})).json(),ws=new WebSocket(target.webSocketDebuggerUrl);sockets.push(ws);
  await new Promise((ok,err)=>{ws.onopen=ok;ws.onerror=err});
  let id=0;const pending=new Map();ws.onmessage=e=>{const x=JSON.parse(e.data),p=pending.get(x.id);if(p){pending.delete(x.id);x.error?p.reject(Error(x.error.message)):p.resolve(x.result)}};
  const rpc=(method,params={})=>new Promise((resolve,reject)=>{const k=++id;pending.set(k,{resolve,reject});ws.send(JSON.stringify({id:k,method,params}))});
  const ev=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+': '+r.exceptionDetails.exception?.description);return r.result.value};
  const active=async()=>{await fetch(dev+'/json/activate/'+target.id)};
  const wait=async expression=>{await active();for(let i=0;i<100;i++){try{if(await ev(expression))return}catch{}await delay(100)}throw Error('Timeout: '+expression+' | '+await ev('document.body.innerText.slice(0,1800)'))};
  await wait("document.readyState==='complete'&&!!document.getElementById('refreshRooms')");
  if(room){await ev('sessionStorage.setItem("tlroom",'+JSON.stringify(JSON.stringify(room))+')');await rpc('Page.reload')}
  return {ev,rpc,wait,active};
 }
 const call=async(op,b,t='')=>{const r=await fetch(origin+'/api/'+op,{method:'POST',headers:{authorization:'Bearer '+t},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json()};
 const pub=await call('create',{name:'Host',timeoutSeconds:0,listed:true});
 const locked=await call('create',{name:'Other',password:'1234',listed:true});
 for(let i=0;i<3;i++)await call('slots',{code:pub.code,action:'addBot'},pub.token);
 await call('start',{code:pub.code},pub.token);
 const host=await tab({code:pub.code,token:pub.token}),guest=await tab();
 await guest.wait('roomDirectory.children.length===2');
 // Verify the actual responsive create-room layout at desktop, laptop and phone widths.
 const layout=await tab();
 for(const [width,height] of [[1440,900],[1024,768],[820,900],[390,844],[320,720]]){
  await layout.rpc('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=820});
  await layout.wait('innerWidth==='+width);
  const b=await layout.ev("(()=>{const rect=s=>{const {x,y,right,bottom,width,height}=document.querySelector(s).getBoundingClientRect();return {x,y,right,bottom,width,height}};return {intro:rect('.room-intro'),opts:rect('.room-options'),action:rect('.room-actions'),practice:rect('.room-practice'),dir:rect('.directory-panel'),overflow:document.documentElement.scrollWidth-innerWidth}})()");
  assert.ok(b.overflow<=1,'No page horizontal clipping @'+width);
  if(width>820){assert.ok(b.opts.x>b.intro.right&&Math.abs(b.opts.y-b.intro.y)<2&&b.opts.x>b.action.right,'Options must be in right column @'+width);}
  else{assert.ok(b.opts.y>=b.intro.bottom&&b.action.y>=b.opts.bottom&&b.practice.y>=b.action.bottom,'Mobile reading order @'+width);assert.ok(Math.abs(b.opts.x-b.intro.x)<2);}
  assert.ok(b.dir.y>=Math.max(b.opts.bottom,b.practice.bottom),'Directory must follow setup');
  if(process.env.LOBBY_LAYOUT_SCREENSHOT_DIR&&[1440,390].includes(width)){const ss=await layout.rpc('Page.captureScreenshot',{format:'png'});await writeFile(path.join(process.env.LOBBY_LAYOUT_SCREENSHOT_DIR,'tienlen-lobby-'+width+'.png'),Buffer.from(ss.data,'base64'))}
  console.log('Responsive lobby geometry passed:',width+'x'+height);
 }
 await layout.ev('playerName.value="Layout QA";timeoutSeconds.value="45";blackPoints.value="3";blackPoints.dispatchEvent(new Event("input"));rotEnabled.checked=false;stackChops.checked=false;pairTwoChop.checked=true;showOpponentCounts.checked=false;listedRoom.checked=false;createPassword.value="QA-room";create.click()');
 await layout.wait("!waiting.hidden");
 const created=await layout.ev("JSON.parse(sessionStorage.getItem('tlroom'))");
 const cv=await(await fetch(origin+'/api/state?code='+created.code,{headers:{authorization:'Bearer '+created.token}})).json();
 assert.equal(cv.timeoutSeconds,45);assert.deepEqual(cv.rules,{black:3,red:6,rot:false,stackChops:false,pairTwoChop:true,showOpponentCounts:false});
 assert.equal(cv.listed,false);assert.equal(cv.locked,true);
 await layout.ev('leave.click()');await layout.wait('!lobbyActions.hidden&&waiting.hidden');console.log('Create via rearranged options + leave: PASS.');
 const row=code=>'[...roomDirectory.children].find(x=>x.textContent.includes('+JSON.stringify(code)+'))';
 assert.equal(await guest.ev(row(locked.code)+'.querySelector("button").disabled'),false);
 await guest.ev(row(locked.code)+'.querySelector("button").click()');await guest.wait('joinPasswordDialog.open');
 assert.equal(await guest.ev('joinPasswordCode.textContent'),locked.code);
 await guest.ev('joinPasswordInput.value="bad";joinPasswordSubmit.click()');await guest.wait('joinPasswordError.textContent.length>0');
 assert.ok(await guest.ev('joinPasswordDialog.open&&waiting.hidden&&game.hidden'));
 await guest.ev('joinPasswordCancel.click()');await guest.wait('!joinPasswordDialog.open');
 assert.equal(await guest.ev('joinPasswordInput.value'),"");assert.equal(await guest.ev("sessionStorage.getItem('tlroom')"),null);
 await guest.ev(row(locked.code)+'.querySelector("button").click()');await guest.wait('joinPasswordDialog.open');
 await guest.ev('joinPasswordInput.value="1234";joinPasswordSubmit.click()');await guest.wait('!waiting.hidden&&!joinPasswordDialog.open');
 await guest.ev('leave.click()');await guest.wait('!lobbyActions.hidden&&waiting.hidden');await guest.wait('roomDirectory.children.length===2');
 assert.equal(await guest.ev(row(pub.code)+'.querySelector("button").disabled'),false);
 await guest.ev('playerName.value="Queued guest";'+row(pub.code)+'.querySelector("button").click()');
 await guest.wait("!queueWaiting.hidden&&queuePosition.textContent.includes('1 / 1')");
 assert.equal(await guest.ev('game.hidden&&waiting.hidden&&lobbyActions.hidden'),true);
 const token1=await guest.ev("JSON.parse(sessionStorage.getItem('tlroom')).token");
 await guest.rpc('Page.reload');await guest.wait("!queueWaiting.hidden");assert.equal(await guest.ev("JSON.parse(sessionStorage.getItem('tlroom')).token"),token1);
 await guest.ev('queueCancel.click()');await guest.wait("queueWaiting.hidden&&!lobbyActions.hidden");
 assert.equal(await guest.ev("sessionStorage.getItem('tlroom')"),null);
 await guest.wait('roomDirectory.children.length===2');
 await guest.ev('playerName.value="Queued guest";'+row(pub.code)+'.querySelector("button").click()');await guest.wait("!queueWaiting.hidden");
 const token2=await guest.ev("JSON.parse(sessionStorage.getItem('tlroom')).token");assert.notEqual(token1,token2);
 // Seed an already-finished test-only round to exercise the real host next-round
 // control quickly. Real match progression and actual scoring are tested by API suite.
 async function finish(points){
  const raw=await DB.prepare('SELECT state,rev FROM rooms WHERE code=?').bind(pub.code).first(),s=JSON.parse(raw.state),g=s.g;
  g.winner=0;g.firstWinner=0;g.turn=0;g.first=false;g.table=[];g.last=-1;g.passed=[];g.extra=[];g.chop=null;g.reaction=null;g.rankReactions=[];
  g.placements=points.map((points,i)=>({rank:i+1,white:false,points}));g.rankPoints=points.slice();g.chopPoints=[0,0,0,0];g.rotPoints=[0,0,0,0];g.scoreAdjustment=[0,0,0,0];g.scoreHistory=[{round:g.round,points:points.slice(),rankPoints:points.slice(),chopPoints:[0,0,0,0],rotPoints:[0,0,0,0],placements:g.placements}];
  s.botDueAt=null;s.deadline=null;s.gameRev++;await DB.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(s),Date.now(),pub.code,raw.rev).run();
 }
 await finish([20,10,-10,-20]);await host.wait("!winner.hidden&&!next.disabled&&next.textContent.includes('reset')");
 await host.ev('next.click()');
 await guest.wait("!game.hidden&&queueWaiting.hidden&&!rosterResetNotice.hidden&&hand.children.length===13");
 assert.equal(await guest.ev("JSON.parse(sessionStorage.getItem('tlroom')).token"),token2);
 const seated=await(await fetch(origin+'/api/state?code='+pub.code,{headers:{authorization:'Bearer '+token2}})).json();
 assert.equal(seated.you,1);assert.equal(seated.game.round,1);assert.deepEqual(seated.game.scores,[0,0,0,0]);assert.deepEqual(seated.game.scoreHistory,[]);assert.equal(seated.players[1].name,'Queued guest');
 // Same-roster rematch has no reset and carries its existing score.
 await finish([2,1,-1,-2]);await host.wait("!winner.hidden&&!next.disabled&&!next.textContent.includes('reset')");await host.ev('next.click()');
 await guest.wait("rosterResetNotice.hidden&&round.textContent.includes('2')");
 const carried=await(await fetch(origin+'/api/state?code='+pub.code,{headers:{authorization:'Bearer '+token2}})).json();assert.deepEqual(carried.game.scores,[2,1,-1,-2]);assert.equal(carried.rosterReset,null);
 const direct=await tab();await direct.ev('joinCode.value='+JSON.stringify(locked.code)+';join.click()');
 await direct.wait('joinPasswordDialog.open');assert.ok(await direct.ev('game.hidden&&waiting.hidden'));
 await direct.ev('joinPasswordInput.value="1234";joinPasswordSubmit.click()');await direct.wait("!waiting.hidden&&!joinPasswordDialog.open");
 console.log('Chrome directory: password modal, wrong rejected, cancel clears, correct joins; queue status/reload/cancel/rejoin; actual host next replaces bot, zero score; same roster carries score; direct password validated.');
}finally{
 for(const socket of sockets)socket.close();chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(1500)]);server.closeAllConnections();await new Promise(r=>server.close(r));
 if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('hub-room-directory-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});
}

import {motoCommit,motoSha256,motoHTML} from '../worker/games/moto-release.js';
import {HUB_VERSION,GAME_RELEASES} from '../worker/shared/release.js';
import {createHash} from 'node:crypto';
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
const E=Engine(),pairs=[4,5,8,9,12,13],hostHand=[0,2,6,10,14,18,22,26,30,34,38,42,50],guestHand=[...pairs,1,7,15,19,23,27,31];
const decks=[deckWith([hostHand,guestHand])],env={DB:db()},server=http.createServer(async(req,res)=>{try{const chunks=[];for await(const x of req)chunks.push(x);const data=Buffer.concat(chunks),run=()=>worker.fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(data.length?{body:data}:{})}),env),r=req.url==='/api/start'&&decks.length?await withDeck(decks.shift(),run):await run();res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'hub-moto-chrome-'));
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
  await wait("document.readyState==='complete'&&!!document.getElementById('race')");
  if(room){await ev('sessionStorage.setItem('+JSON.stringify('tlroom')+','+JSON.stringify(JSON.stringify(room))+')');await rpc('Page.reload');await wait("!document.getElementById('waiting').hidden")}
  return {ev,rpc,wait,active};
 }
 const call=async(op,b,t='')=>{const r=await fetch(origin+'/api/'+op,{method:'POST',headers:{authorization:'Bearer '+t},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json()};
 const t=await newTab('moto');
 await t.wait("document.querySelector('nav a[aria-current=page]').getAttribute('href')==='/moto' && track.options.length===4 && race.width>100 && typeof MotoRace==='object'");
 assert.equal(await t.ev("document.querySelectorAll('nav a').length"),5);
 assert.equal(await t.ev("document.querySelector('meta[name=moto-source-commit]').content"),motoCommit);
 assert.equal(await t.ev("document.querySelector('.hub-version').textContent"),HUB_VERSION);
 assert.equal(await t.ev("document.querySelector('nav a[aria-current=page] .game-version').textContent"),GAME_RELEASES['/moto'].version);
 assert.equal(createHash('sha256').update(motoHTML).digest('hex'),motoSha256);
 assert.ok(motoHTML.includes('sceneryTravel=meters=>meters*4'));
 await t.ev("document.getElementById('sound').click();document.getElementById('setup').requestSubmit()");
 await t.wait("!hud.hidden && count.hidden");
 await t.rpc('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w',windowsVirtualKeyCode:87});
 await delay(2200);
 const fpsSpeed=await t.ev("Number(speed.textContent)");assert.ok(fpsSpeed>20,'actual keyboard acceleration '+fpsSpeed);
 const sample=await t.ev("({speed:Number(speed.textContent),time:document.getElementById('time').textContent,gear:document.getElementById('rpm').textContent})");console.log('Live UI acceleration at ~2.2s full throttle',sample);

 await t.rpc('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w',windowsVirtualKeyCode:87});
 await t.rpc('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyP',key:'p',windowsVirtualKeyCode:80});await t.rpc('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyP',key:'p',windowsVirtualKeyCode:80});await t.wait("!pausePanel.hidden");
 await t.rpc('Emulation.setDeviceMetricsOverride',{width:412,height:840,deviceScaleFactor:1,mobile:true});await t.rpc('Page.reload');await t.wait("!menu.hidden&&race.clientWidth>300");
 assert.ok(await t.ev("document.documentElement.scrollWidth<=innerWidth+1"));
 await t.ev("document.getElementById('sound').click();document.getElementById('setup').requestSubmit()");
 await t.wait("!touch.hidden&&!!document.querySelector('[data-key=gas]')");
 console.log('Integrated /moto actual Chrome: five tabs, exact source commit, four tracks, desktop acceleration/pause, mobile fits and touch UI.');

}finally{
 for(const socket of sockets)socket.close();
 chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(1500)]);server.closeAllConnections();await new Promise(r=>server.close(r));
 if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('hub-moto-chrome-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});
}


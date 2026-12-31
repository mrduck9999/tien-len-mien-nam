import assert from 'node:assert/strict';
import test from 'node:test';
import worker,{Engine} from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
import {withDeck} from '../scripts/test-deal.mjs';
const E=Engine();
function local(){const env={DB:db()};async function req(op,b=null,t=''){const r=await worker.fetch(new Request('https://qa.local/api/'+op,{method:b===null?'GET':'POST',headers:{...(t?{authorization:'Bearer '+t}:{}),...(b!==null?{'content-type':'application/json'}:{})},...(b!==null?{body:JSON.stringify(b)}:{})}),env);return {status:r.status,v:await r.json()}}async function call(op,b=null,t='',status=200){const r=await req(op,b,t);assert.equal(r.status,status,op+' '+JSON.stringify(r.v));return r.v}return {env,req,call}}
let seed=0x19471a53;
function ordinary(n){for(;;){const d=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[d[i],d[j]]=[d[j],d[i]]}if(Array.from({length:n},(_,i)=>d.slice(i*13,i*13+13)).every(h=>!E.instantReason(h)))return d}}
const roomFrom=(list,code)=>list.rooms.find(x=>x.code===code);
test('public directory exact metadata only, hidden code joins, password salt/hash and direct join enforcement',async()=>{
 const {env,call}=local();
 const a=await call('create',{name:'private-owner-alias',listed:true}),b=await call('create',{name:'hidden-owner-alias',listed:false}),c=await call('create',{name:'locked-owner-alias',listed:true,password:'secret-A'}),d=await call('create',{name:'locked-2',listed:true,password:'secret-A'});
 const list=await call('rooms');
 assert.ok(roomFrom(list,a.code));assert.equal(roomFrom(list,a.code).action,'join');
 assert.equal(roomFrom(list,b.code),undefined);assert.equal(roomFrom(list,c.code).locked,true);assert.equal(roomFrom(list,c.code).action,'locked');
 for(const r of list.rooms)assert.deepEqual(Object.keys(r).sort(),['action','bots','code','locked','open','queued','seats','status'].sort());
 const serialized=JSON.stringify(list);for(const secret of [a.token,b.token,c.token,d.token,'secret-A','private-owner-alias','hidden-owner-alias','locked-owner-alias','passwordKey'])assert.ok(!serialized.includes(secret));
 await call('join',{code:b.code,name:'X',directory:true},'',403);
 assert.ok((await call('join',{code:b.code,name:'X'})).token);
 await call('join',{code:c.code,name:'X'},'',403);
 await call('join',{code:c.code,name:'X',password:'bad'},'',403);
 const missing=await call('join',{code:c.code,name:'X',directory:true},'',403);assert.equal(missing.reason,'password_required');
 const wrong=await call('join',{code:c.code,name:'X',password:'wrong',directory:true},'',403);assert.equal(wrong.reason,'password_invalid');
 const lockedJoin=await call('join',{code:c.code,name:'X',password:'secret-A',directory:true});assert.ok(lockedJoin.token);assert.equal(lockedJoin.locked,true);
 const join=await call('join',{code:c.code,name:'X',password:'secret-A'});assert.ok(join.token);assert.equal(join.locked,true);
 const r1=JSON.parse((await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(c.code).first()).state),r2=JSON.parse((await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(d.code).first()).state);
 assert.ok(r1.passwordKey.salt&&r1.passwordKey.hash);assert.notEqual(r1.passwordKey.salt,r2.passwordKey.salt);assert.notEqual(r1.passwordKey.hash,r2.passwordKey.hash);assert.ok(!JSON.stringify(r1).includes('secret-A'));
 assert.ok(!JSON.stringify(join).includes(r1.passwordKey.hash));assert.ok(!JSON.stringify(join).includes(c.token));
 await call('create',{name:'Bad',listed:'false'},'',400);await call('create',{name:'Bad',password:'x'.repeat(65)},'',400);
});
test('public playing room queue FIFO/capacity, wait-only privacy, heartbeat/expiry, cancel, replacement next round only',async()=>{
 const restore=Date.now;let now=restore();Date.now=()=>now;
 try{
 const {env,req,call}=local(),h=await call('create',{name:'Host',listed:true,timeoutSeconds:0,showOpponentCounts:false}),b={code:h.code},guest=await call('join',{...b,name:'Guest'});
 await call('slots',{...b,action:'addBot'},h.token);await call('slots',{...b,action:'addBot'},h.token);
 const start=await withDeck(ordinary(4),()=>call('start',b,h.token));assert.equal(start.game.winner,null);
 assert.equal(roomFrom(await call('rooms'),b.code).status,'playing');assert.equal(roomFrom(await call('rooms'),b.code).action,'queue');
 const q1=await call('join',{...b,name:'Wait1',directory:true}),q2=await call('join',{...b,name:'Wait2',directory:true});
 assert.equal(q1.queuePosition,1);assert.equal(q2.queuePosition,2);assert.equal(q2.queueCount,2);
 for(const q of [q1,q2]){
  assert.equal(q.waiting,true);assert.ok(q.token);assert.ok(!q.game&&!q.players&&!q.chat&&!q.rules);
  assert.ok(!JSON.stringify(q).includes(h.token));
  for(const op of ['move','score','start','chat','slots'])await call(op,{...b,gameRev:start.gameRev,cards:[],pass:true,text:'no',action:'addBot'},q.token,400);
 }
 await call('join',{...b,name:'Overflow'},'',400);assert.equal(roomFrom(await call('rooms'),b.code).action,'full');
 const repeat=await call('join',{...b,name:'Ignored'},q1.token);assert.equal(repeat.token,q1.token);assert.equal(repeat.queueCount,2);
 await call('start',b,h.token,400);
 // Heartbeat refresh at 15s keeps Wait1 alive, Wait2 expires.
 now+=16000;const renewed=await call('state?code='+b.code,null,q1.token);assert.ok(renewed.expiresAt>q1.expiresAt);
 now=q2.expiresAt+1;await call('state?code='+b.code,null,q2.token,403);
 const visible=roomFrom(await call('rooms'),b.code);assert.equal(visible.queued,1);assert.equal(visible.action,'queue');
 const q3=await call('join',{...b,name:'Wait3'});assert.equal(q3.queuePosition,2);
 const cancel=await call('leave',b,q1.token);assert.equal(cancel.ok,true);await call('state?code='+b.code,null,q1.token,403);
 assert.equal((await call('state?code='+b.code,null,q3.token)).queuePosition,1);
 // Race for final queue position: only one new waiter, CAS rejects the other.
 const raced=await Promise.all([4,5].map(i=>req('join',{...b,name:'Wait'+i})));
 assert.deepEqual(raced.map(r=>r.status).sort(),[200,400]);const q4=raced.find(r=>r.status===200).v;assert.equal(q4.queuePosition,2);
 const beforeHostPoll=JSON.parse((await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(b.code).first()).state);assert.equal(beforeHostPoll.gameRev,start.gameRev); const during=await call('state?code='+b.code,null,h.token);assert.ok(during.game.players.some(p=>p.bot));assert.ok(during.gameRev===start.gameRev||during.gameRev===start.gameRev+1);
 // Complete current actual round through normal endpoints, never give waiting users a hand.
 let v=during,steps=0;
 while(v.game.winner===null&&steps++<300){
  const stored=JSON.parse((await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(b.code).first()).state),g=stored.g,i=g.turn;
  now=Math.max(now,g.chop?.cinemaEnd||0);
  if(stored.players[i].bot){now=Math.max(now,stored.botDueAt||0);v=await call('state?code='+b.code,null,h.token);}
  else{const t=i===0?h.token:guest.token,cards=E.suggest(g,i);v=await call('move',{...b,gameRev:v.gameRev,cards:cards||[],pass:!cards},t);}
  await call('state?code='+b.code,null,q3.token);await call('state?code='+b.code,null,q4.token);
 }
 assert.notEqual(v.game.winner,null);assert.ok(v.game.scoreHistory.length===1);const finalGameRev=v.gameRev;
 now=Math.max(now,v.game.chop?.cinemaEnd||0);await call('state?code='+b.code,null,q3.token);await call('state?code='+b.code,null,q4.token);
 const boundary=await withDeck(ordinary(4),()=>call('start',b,h.token));
 assert.equal(boundary.gameRev,finalGameRev+1);assert.equal(boundary.rosterReset.replaced,2);assert.equal(boundary.game.round,1);
 assert.deepEqual(boundary.game.scores,[0,0,0,0]);assert.deepEqual(boundary.game.scoreHistory,[]);
 const q3Seat=await call('state?code='+b.code,null,q3.token),q4Seat=await call('state?code='+b.code,null,q4.token);
 assert.equal(q3Seat.waiting,undefined);assert.equal(q4Seat.waiting,undefined);assert.equal(q3Seat.you,2);assert.equal(q4Seat.you,3);
 assert.ok(q3Seat.game.hands.every((h,i)=>i===2?h.length===13:h.length===0));assert.ok(q4Seat.game.hands.every((h,i)=>i===3?h.length===13:h.length===0));
 assert.equal(roomFrom(await call('rooms'),b.code).bots,0);assert.equal(roomFrom(await call('rooms'),b.code).action,'full');await call('join',{...b,name:'No bots'},'',400);
 const saved=JSON.parse((await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(b.code).first()).state);
 assert.equal(saved.lastRoster.rounds,1);assert.equal(saved.lastRoster.scoreHistory.length,1);assert.ok(!JSON.stringify(boundary).includes('lastRoster'));assert.ok(!JSON.stringify(saved.lastRoster).includes(q3.token));
 console.log('Queue reviewer: actual played round completed in',steps,'moves, FIFO replaced two bot seats.');
 }finally{Date.now=restore;}
});
test('password/hidden playing rooms cannot queue; public list stale host heartbeat expires (code still valid)',async()=>{
 const restore=Date.now;let now=restore();Date.now=()=>now;
 try{
 const {call}=local();
 for(const opts of [{listed:false},{listed:true,password:'lock'}]){
  const h=await call('create',{name:'Owner',...opts,timeoutSeconds:0}),b={code:h.code};
  await call('slots',{...b,action:'addBot'},h.token);await call('slots',{...b,action:'close'},h.token);await call('slots',{...b,action:'close'},h.token);
  await withDeck(ordinary(2),()=>call('start',b,h.token));await call('join',{...b,name:'Wait',password:opts.password},'',400);
 }
 const h=await call('create',{name:'Heartbeat',listed:true});const b={code:h.code};now+=290000;
 assert.ok(roomFrom(await call('rooms'),b.code));await call('state?code='+b.code,null,h.token);
 now+=290000;assert.ok(roomFrom(await call('rooms'),b.code));
 now+=10001;assert.equal(roomFrom(await call('rooms'),b.code),undefined);
 assert.ok((await call('join',{...b,name:'Invited by code'})).token);
 }finally{Date.now=restore}
});

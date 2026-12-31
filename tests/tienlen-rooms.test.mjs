import assert from 'node:assert/strict';
import test from 'node:test';
import worker,{Engine} from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
import {ordinaryDeck,withDeck} from '../scripts/test-deal.mjs';
const E=Engine();
const api=(DB)=>async(op,body=null,token='')=>{
 const r=await worker.fetch(new Request('https://local.test/api/'+op,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB});
 return {status:r.status,body:await r.json()};
};
const state=(call,code,token)=>call('state?code='+code,null,token);
const raw=async(DB,code)=>JSON.parse((await DB.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state);
async function create(call,params={}){const v=await call('create',{name:'Host',...params});assert.equal(v.status,200);return v.body}
async function start(call,host){const v=await withDeck(ordinaryDeck(),()=>call('start',{code:host.code},host.token));assert.equal(v.status,200);return v.body}
async function slot(call,host,action='addBot'){const v=await call('slots',{code:host.code,action},host.token);assert.equal(v.status,200);return v.body}

test('directory only lists recent explicitly public six-character Tiến Lên metadata, protected rooms use direct password, legacy and hidden room codes still work',async()=>{
 const DB=db(),call=api(DB),clock=Date.now;let now=clock();Date.now=()=>now;
 try{
  const pub=await create(call,{name:'Secret user name'});
  const hidden=await create(call,{listed:false});
  const locked=await create(call,{name:'Hidden password holder',password:'abc123!'});
  const stale=await create(call),legacy=await create(call);
  const old=await raw(DB,legacy.code);delete old.listed;delete old.passwordKey;await DB.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(old),legacy.code).run();
  await DB.prepare('UPDATE rooms SET updated=? WHERE code=?').bind(now-301000,stale.code).run();
  await DB.prepare('INSERT INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind('board:chess:ABCD22',JSON.stringify({...old,listed:true,hostSeen:now}),now).run();
  const d=await call('rooms');assert.equal(d.status,200);const rooms=d.body.rooms;assert.deepEqual(new Set(rooms.map(r=>r.code)),new Set([pub.code,locked.code]));
  assert.deepEqual(Object.keys(rooms[0]).sort(),['action','bots','code','locked','open','queued','seats','status'].sort());
  assert.equal(rooms.find(r=>r.code===pub.code).action,'join');assert.equal(rooms.find(r=>r.code===locked.code).action,'locked');
  const payload=JSON.stringify(d.body);for(const val of [pub.token,locked.token,'Secret user name','Hidden password holder','abc123!','passwordKey','hands','hash','salt'])assert.ok(!payload.includes(val));
  const sec=await raw(DB,locked.code);assert.equal(typeof sec.passwordKey.hash,'string');assert.equal(sec.passwordKey.hash.length,64);assert.equal(sec.passwordKey.salt.length,32);assert.ok(!JSON.stringify(sec).includes('abc123!'));
  const locked2=await create(call,{password:'abc123!'});const sec2=await raw(DB,locked2.code);assert.notEqual(sec.passwordKey.salt,sec2.passwordKey.salt);assert.notEqual(sec.passwordKey.hash,sec2.passwordKey.hash);
  for(const password of [undefined,'wrong','abc123! '])assert.equal((await call('join',{code:locked.code,name:'No access',password})).status,403);
  const missing=await call('join',{code:locked.code,name:'Directory',directory:true});assert.equal(missing.status,403);assert.equal(missing.body.reason,'password_required');
  const wrong=await call('join',{code:locked.code,name:'Directory',password:'incorrect',directory:true});assert.equal(wrong.status,403);assert.equal(wrong.body.reason,'password_invalid');
  assert.equal((await call('join',{code:locked.code,name:'Directory',password:'abc123!',directory:true})).status,200);
  assert.equal((await call('join',{code:locked.code,name:'Direct',password:'abc123!'})).status,200);
  assert.equal((await call('join',{code:hidden.code,name:'Directory',directory:true})).status,403);
  assert.equal((await call('join',{code:hidden.code,name:'Direct'})).status,200);
  assert.equal((await call('join',{code:legacy.code,name:'Old direct'})).status,200);
  assert.equal((await call('create',{name:'x',password:'p'.repeat(65)})).status,400);
  assert.equal((await call('create',{name:'x',listed:'false'})).status,400);
  const direct=await call('join',{code:pub.code,name:'Public',directory:true});assert.equal(direct.status,200);assert.equal(direct.body.you,1);
  assert.equal((await call('state?code=board:chess:ABCD22',null,pub.token)).status,400);
 }finally{Date.now=clock}
});

test('queue FIFO tokens are private; reservations, cancellation, stale heartbeat, CAS contention and replacement boundary',async()=>{
 const DB=db(),call=api(DB),clock=Date.now;let now=clock();Date.now=()=>now;
 try{
  const host=await create(call,{timeoutSeconds:0}),c=host.code;
  const mate=(await call('join',{code:c,name:'Mate',directory:true})).body;
  await slot(call,host);await slot(call,host);let game=await start(call,host);
  const snapshot=await raw(DB,c);assert.equal(snapshot.players.filter(p=>p.bot).length,2);
  const one=await call('join',{code:c,name:'First waiter',directory:true}),two=await call('join',{code:c,name:'Second waiter',directory:true});
  for(const q of [one,two]){assert.equal(q.status,200);assert.ok(q.body.waiting);assert.equal(q.body.game,undefined);assert.equal(q.body.players,undefined);assert.equal(q.body.chat,undefined)}
  assert.equal(one.body.queuePosition,1);assert.equal(two.body.queuePosition,2);
  assert.equal((await call('join',{code:c,name:'Over capacity',directory:true})).status,400);
  const rawAfter=await raw(DB,c);assert.deepEqual(rawAfter.g,snapshot.g);assert.deepEqual(rawAfter.players,snapshot.players);assert.equal(rawAfter.gameRev,snapshot.gameRev);
  const waitingToken=one.body.token;const rejoin=await call('join',{code:c,name:'Retry',directory:true},waitingToken);assert.equal(rejoin.body.token,waitingToken);assert.equal(rejoin.body.queuePosition,1);
  assert.equal((await call('move',{code:c,cards:[0],gameRev:game.gameRev},waitingToken)).status,400);
  assert.equal((await call('chat',{code:c,text:'No access'},waitingToken)).status,400);
  assert.equal((await call('start',{code:c},waitingToken)).status,400);
  assert.equal((await call('start',{code:c},host.token)).status,400);
  const roster=await state(call,c,host.token);assert.equal(roster.body.queueCount,2);assert.ok(!JSON.stringify(roster.body).includes(waitingToken));assert.ok(!JSON.stringify(roster.body).includes(two.body.token));
  assert.equal((await call('leave',{code:c},waitingToken)).status,200);assert.equal((await state(call,c,waitingToken)).status,403);
  assert.equal((await state(call,c,two.body.token)).body.queuePosition,1);
  now+=16000;const heartbeat=await state(call,c,two.body.token);assert.equal(heartbeat.body.expiresAt,now+90000);
  const concurrent=await Promise.all([call('join',{code:c,name:'Contest A',directory:true}),call('join',{code:c,name:'Contest B',directory:true})]);
  assert.equal(concurrent.filter(r=>r.status===200).length,1);assert.equal(concurrent.filter(r=>r.status===400).length,1);
  const winner=concurrent.find(r=>r.status===200).body;
  now+=90001;assert.equal((await state(call,c,two.body.token)).status,403);assert.equal((await state(call,c,winner.token)).status,403);
  const first=(await call('join',{code:c,name:'New first',directory:true})).body,second=(await call('join',{code:c,name:'New second',directory:true})).body;
  assert.equal(first.queuePosition,1);assert.equal(second.queuePosition,2);
  // Play the actual active game through the authoritative room API. Pending tokens only poll waiting status.
  const humans=[host.token,mate.token];
  let guard=0;
  while(game.game.winner===null&&guard++<500){
   now=Math.max(now,game.game.chop?.cinemaEnd||0);await state(call,c,first.token);await state(call,c,second.token);
   const i=game.game.turn;
   if(i>=2){now+=1000;game=(await state(call,c,host.token)).body;continue}
   const v=(await state(call,c,humans[i])).body,cs=E.suggest(v.game,i)||[];
   const move=await call('move',{code:c,gameRev:v.gameRev,cards:cs,pass:!cs.length},humans[i]);assert.equal(move.status,200);game=move.body;
  }
  assert.ok(guard<500);assert.notEqual(game.game.winner,null);
  assert.equal(game.game.scoreHistory.length,1);const finalScores=game.game.scores.slice();
  // An artificial late cinematic boundary in the test room verifies that even a completed round cannot be substituted early.
  const terminal=await raw(DB,c);terminal.g.chop={...terminal.g.chop,round:terminal.g.round,cinemaEnd:now+2000};await DB.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(terminal),c).run();
  assert.equal((await call('start',{code:c},host.token)).status,400);assert.equal((await raw(DB,c)).players.filter(p=>p.bot).length,2);
  now+=2000;const next=await start(call,host);
  assert.equal(next.game.round,1);assert.equal(next.rosterReset.replaced,2);assert.deepEqual(next.game.scores,[0,0,0,0]);assert.deepEqual(next.game.scoreHistory,[]);
  assert.equal(next.players[0].name,'Host');assert.equal(next.players[1].name,'Mate');assert.equal(next.players[2].name,'New first');assert.equal(next.players[3].name,'New second');
  for(const [q,i] of [[first,2],[second,3]]){const v=await state(call,c,q.token);assert.equal(v.status,200);assert.equal(v.body.you,i);assert.equal(v.body.waiting,undefined);assert.equal(v.body.game.hands[i].length,13);assert.ok(v.body.game.hands.every((h,j)=>j===i||!h.length));assert.equal(v.body.lastRoster,undefined)}
  const archive=(await raw(DB,c)).lastRoster;assert.deepEqual(archive.scores,finalScores);assert.equal(archive.rounds,1);assert.ok(archive.players[2].bot);assert.equal(archive.scoreHistory.length,1);
  assert.equal((await call('join',{code:c,name:'No bot',directory:true})).status,400);
  const listed=(await call('rooms')).body.rooms.find(r=>r.code===c);assert.equal(listed.action,'full');assert.equal(listed.bots,0);
  // Same roster starts another round normally and keeps scores (even after reset match).
  game=next;guard=0;const tokens=[host.token,mate.token,first.token,second.token];
  while(game.game.winner===null&&guard++<500){now=Math.max(now,game.game.chop?.cinemaEnd||0);const i=game.game.turn,v=(await state(call,c,tokens[i])).body,cs=E.suggest(v.game,i)||[];const move=await call('move',{code:c,gameRev:v.gameRev,cards:cs,pass:!cs.length},tokens[i]);assert.equal(move.status,200);game=move.body}
  assert.ok(guard<500);now=Math.max(now,game.game.chop?.cinemaEnd||0);
  const continued=await start(call,host);assert.equal(continued.game.round,2);assert.equal(continued.rosterReset,null);assert.deepEqual(continued.game.scores,game.game.scores);assert.deepEqual(continued.game.scoreHistory,game.game.scoreHistory);
 }finally{Date.now=clock}
});

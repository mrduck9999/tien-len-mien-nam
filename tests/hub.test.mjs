import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
import {smokePages} from '../scripts/smoke-pages.mjs';
import {Chess} from '../worker/games/chess.js';
import {Xiangqi} from '../worker/games/xiangqi.js';
import {Ludo} from '../worker/games/ludo.js';
test('Four tabs deliver standalone playable clients',()=>smokePages(worker));
const make=(id,env)=>async(op,b={},t='',expect=200)=>{
 const state=op==='state';const r=await worker.fetch(new Request('https://test.local/board/api/'+id+'/'+op+(state?'?code='+b.code:''),{method:state?'GET':'POST',headers:{authorization:'Bearer '+t,...(!state?{'content-type':'application/json'}:{})},...(!state?{body:JSON.stringify(b)}:{})}),env);
 const out=await r.json();assert.equal(r.status,expect,JSON.stringify({op,id,expect,msg:out.error}));return out;
};
for(const factory of [Chess,Xiangqi,Ludo]){
 const game=factory();
 test(game.id+' | two seats, chat, authenticated turns, conflict and bot takeover',async()=>{
  const env={DB:db()},call=make(game.id,env),h=await call('create',{name:'Chủ',capacity:2}),b={code:h.code};assert.equal(h.game,game.id);assert.match(h.code,/^[A-Z2-9]{6}$/);assert.ok(h.token);
  const p=await call('join',{...b,name:'Khách'});assert.equal(p.you,1);assert.ok(!JSON.stringify(p).includes(h.token));
  await call('state',b,'x',403);await call('join',b,'',409);await call('start',b,p.token,400);
  const started=await call('start',b,h.token);assert.equal(started.g.turn,0);const rev=started.gameRev;
  const chat=await call('chat',{...b,text:'<img> câu chào'},p.token);assert.equal(chat.gameRev,rev);assert.ok(chat.rev>started.rev);assert.equal(chat.chat.at(-1).text,'<img> câu chào');
  const turn={...b,action:game.legal(started.g)[0],gameRev:rev};
  await call('move',turn,p.token,409);const g=await call('move',turn,h.token);assert.equal(g.gameRev,rev+1);await call('move',turn,h.token,409);
  const other=await call('state',b,p.token);assert.deepEqual(other.g,g.g);assert.ok(!JSON.stringify(other).includes('token'));assert.equal(other.you,1);
  const wrong=make(game.id==='chess'?'ludo':'chess',env);await wrong('state',b,h.token,404);
  await call('leave',b,p.token);await call('state',b,p.token,403);const old=await call('state',b,h.token);assert.equal(old.players[1].bot,true);
 });
 test(game.id+' | lobby bot and server driven bot action',async()=>{
  const env={DB:db()},c=make(game.id,env),h=await c('create',{capacity:game.maxPlayers}),b={code:h.code},t=h.token;
  assert.equal((await c('bot',b,t)).players.length,2);assert.equal((await c('bot',{...b,remove:true},t)).players.length,1);
  await c('bot',b,t);let v=await c('start',b,t);
  for(let i=0;i<24&&v.g.turn===0;i++)v=await c('move',{...b,gameRev:v.gameRev,action:game.legal(v.g)[0]},t);
  assert.equal(v.g.turn,1);const key='board:'+game.id+':'+h.code,raw=await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(key).first(),s=JSON.parse(raw.state);s.due=Date.now()-1;await env.DB.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(s),key).run();
  const n=await c('state',b,t);assert.equal(n.gameRev,v.gameRev+1);
  const again=await c('state',b,t);assert.equal(again.gameRev,n.gameRev);
 });
}

test('Ludo: host migration, four seats, reject client die; concurrent moves commit once',async()=>{
 const env={DB:db()},c=make('ludo',env),h=await c('create',{capacity:4}),b={code:h.code};
 await c('bot',b,h.token);const n=await c('join',{...b,name:'Host kế tiếp'});await c('leave',b,h.token);
 const lobby=await c('state',b,n.token);assert.equal(lobby.host,1);assert.equal(lobby.you,1);
 const trimmed=await c('bot',{...b,remove:true},n.token);assert.equal(trimmed.you,0);assert.equal(trimmed.host,0);
 const rest=[];for(let i=1;i<4;i++)rest.push(await c('join',{...b,name:'Bạn '+i}));const start=await c('start',b,n.token);assert.equal(start.players.length,4);
 await c('move',{...b,gameRev:start.gameRev,action:{type:'roll',die:6}},n.token,400);
 const req=()=>worker.fetch(new Request('https://test.local/board/api/ludo/move',{method:'POST',headers:{authorization:'Bearer '+n.token},body:JSON.stringify({...b,gameRev:start.gameRev,action:{type:'roll'}})}),env);
 const result=await Promise.all([req(),req()]);assert.deepEqual(result.map(r=>r.status).sort(),[200,409]);
 const snapshot=await c('state',b,rest[2].token);assert.equal(snapshot.gameRev,start.gameRev+1);assert.ok(snapshot.g.lastRoll>=1&&snapshot.g.lastRoll<=6);
});
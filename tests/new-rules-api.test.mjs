import assert from 'node:assert/strict';
import test from 'node:test';
import worker,{Engine} from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
import {deckWith,withDeck} from '../scripts/test-deal.mjs';
const E=Engine(),sum=a=>a.reduce((s,x)=>s+x,0);
const P3=[0,1,4,5,8,9],P4=[12,13,16,17,20,21,24,25],Q=[32,33,34,35];
const FOUR=[48,49,50,51,0,5,10,15,20,25,30,35,40];
const rule=(B=1,opts={})=>({black:B,red:2*B,rot:true,stackChops:true,pairTwoChop:false,showOpponentCounts:true,...opts});
function local(){const env={DB:db()};async function call(op,b=null,t='',expected=200){
 const r=await worker.fetch(new Request('https://local.qa/api/'+op,{method:b===null?'GET':'POST',headers:{...(t?{authorization:'Bearer '+t}:{}),...(b!==null?{'content-type':'application/json'}:{})},...(b!==null?{body:JSON.stringify(b)}:{})}),env);
 const data=await r.json();assert.equal(r.status,expected,op+' '+JSON.stringify(data));return data;
 }return {env,call}}
async function room(call,n,opts={}){
 const a=await call('create',{name:'Host',...opts}),b={code:a.code},tokens=[a.token];
 for(let i=1;i<n;i++)tokens.push((await call('join',{...b,name:'P'+i})).token);
 for(let i=n;i<4;i++)await call('slots',{...b,action:'close'},a.token);
 return {b,tokens,read:(i=0)=>call('state?code='+b.code,null,tokens[i])};
}
function game(players,hands,props={}){
 const n=players.length;
 return Object.assign({players:players.map(({name,bot})=>({name,bot})),hands:hands.map(h=>h.slice()),turn:0,first:false,firstCard:0,table:[],last:-1,passed:[],extra:[],winner:null,firstWinner:null,history:[],round:1,seq:0,chop:null,reaction:null,instantWin:null,scoreHistory:[],placements:Array(n).fill(null),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0),rotPoints:Array(n).fill(0),scoreAdjustment:Array(n).fill(0),baseScores:Array(n).fill(0),rules:rule(),trickValue:0,trickChops:[]},props);
}
async function seedRoom(env,hands,gProps,timeoutSeconds,now){
 const n=hands.length,players=Array.from({length:n},(_,i)=>({name:String.fromCharCode(65+i),token:'tok'+i,bot:false})),g=game(players,hands,gProps),code='QATEST';
 const state={code,players,g,timeoutSeconds,rules:g.rules,deadline:timeoutSeconds?now+timeoutSeconds*1000:null,gameRev:1,closedSlots:4-n,chat:[]};
 await env.DB.prepare('INSERT INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind(code,JSON.stringify(state),now).run();
 return {code,tokens:players.map(p=>p.token),players};
}
function noPrivate(view,seat,show,own){
 assert.equal(view.you,seat);
 assert.equal(view.game.hands[seat].length,own);
 assert.ok(view.game.hands.every((h,i)=>i===seat||h.length===0),'opponent identities hidden');
 assert.ok(view.game.counts.every((n,i)=>i===seat?n===own:show?Number.isInteger(n):n===null));
 assert.ok(view.players.every(p=>!Object.hasOwn(p,'token')));
 assert.ok(view.game.players.every(p=>!Object.hasOwn(p,'token')));
}
let rng=0x1349b2a7;
function nonInstantDeck(n){for(;;){const d=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){rng=(Math.imul(rng,1664525)+1013904223)>>>0;const j=rng%(i+1);[d[i],d[j]]=[d[j],d[i]];}if(Array.from({length:n},(_,i)=>d.slice(i*13,i*13+13)).every(h=>!E.instantReason(h)))return d;}}
test('real API new room options defaults, strict boolean values, fixed red 2B and private seat view',async()=>{
 const {call}=local();
 const d=await call('create',{name:'Default'});
 assert.deepEqual(d.rules,rule());assert.equal(d.timeoutSeconds,30);
 for(const [key,val] of [['blackPoints',-1],['blackPoints',101],['blackPoints',2.5],['rot','false'],['rot',null],['stackChops',0],['pairTwoChop','true'],['showOpponentCounts',0],['timeoutSeconds',3]])await call('create',{name:'Bad',[key]:val},'',400);
 for(const n of [2,3,4])for(const B of [0,1,3,100]){
  const {b,tokens,read}=await room(call,n,{blackPoints:B,redPoints:99,rot:false,stackChops:false,pairTwoChop:true,showOpponentCounts:false,timeoutSeconds:0});
  const v=await withDeck(deckWith([FOUR]),()=>call('start',b,tokens[0]));
  assert.equal(v.game.instantWin,'four-twos');assert.equal(v.game.winner,0);assert.equal(v.deadline,null);
  assert.deepEqual(v.rules,rule(B,{rot:false,stackChops:false,pairTwoChop:true,showOpponentCounts:false}));
  assert.deepEqual(v.game.rules,v.rules);assert.deepEqual(v.game.rotPoints,Array(n).fill(0));assert.equal(sum(v.game.roundPoints),0);
  assert.deepEqual(v.game.scores,Array.from({length:n},(_,i)=>i===0?2*B*(n-1):-2*B||0));
  for(let i=0;i<n;i++){const w=await read(i);noPrivate(w,i,false,13);assert.deepEqual(w.game.scores,v.game.scores);assert.equal(w.gameRev,v.gameRev);}
 }
});
test('extra turn fixed 15 seconds after cinema and auto-pass once, even when normal timer disabled; view redaction',async()=>{
 const clock=Date.now;let now=clock();Date.now=()=>now;
 try{
  for(const B of [0,3])for(const timeout of [0,30]){
   const {env,call}=local();
   const {code,tokens:t}=await seedRoom(env,[[40],[...P4,...Q,41],[...P3,44],[42]],{rules:rule(B,{showOpponentCounts:false}),table:[48],last:0,turn:2,passed:[1,3],history:[{i:0,cards:[48],chop:null}],trickValue:B},timeout,now);
   const v=await call('move',{code,cards:P3,gameRev:1},t[2]);assert.equal(v.game.turn,3);assert.equal(v.game.extraTurn,true);
   assert.equal(v.turnSeconds,15);const end=v.game.chop.cinemaEnd,deadline=end+15000;assert.equal(v.deadline,deadline);
   assert.equal(v.game.chop.kind,'three-pairs');assert.equal(v.game.reaction.actor,2);assert.equal(v.game.reaction.target,0);assert.equal(v.game.reaction.at,end);
   assert.equal(v.game.chopPoints[2],B);assert.equal(sum(v.game.chopPoints),0);
   for(let i=0;i<t.length;i++){const w=await call('state?code='+code,null,t[i]);noPrivate(w,i,false,[1,13,1,1][i]);assert.equal(w.deadline,deadline);assert.equal(w.gameRev,2);assert.deepEqual(w.game.reaction,v.game.reaction);}
   await call('move',{code,cards:[],pass:true,gameRev:2},t[3],400); // cinema
   now=end;await call('move',{code,cards:[42],gameRev:2},t[3],400); // invalid extra
   now=deadline-1;const pre=await call('state?code='+code,null,t[1]);assert.equal(pre.gameRev,2);assert.equal(pre.game.turn,3);
   now=deadline;const post=await call('state?code='+code,null,t[0]);assert.equal(post.gameRev,3);assert.equal(post.game.turn,0);assert.equal(post.game.extraTurn,false);assert.equal(post.turnSeconds,timeout);
   assert.equal(post.deadline,timeout?deadline+timeout*1000:null);assert.ok(post.game.history.at(-1).auto);assert.ok(post.game.history.at(-1).extra);assert.ok(post.game.history.at(-1).pass);
   const again=await call('state?code='+code,null,t[2]);assert.equal(again.gameRev,3);assert.deepEqual(again.game.chopPoints,v.game.chopPoints);
   now+=10000;
  }
 }finally{Date.now=clock;}
});
test('API direct counter reaction is server authoritative, cinema sync and stack scores; cannot chop during effect',async()=>{
 const clock=Date.now;let now=clock();Date.now=()=>now;
 try{
  for(const counter of [Q,[12,13,16,17,20,21],P4]){
   const {env,call}=local(),{code,tokens:t}=await seedRoom(env,[[...counter,40],[...P3,44]],{rules:rule(3),table:[48],last:0,turn:1,history:[{i:0,cards:[48],chop:null}],trickValue:3},30,now);
   const v=await call('move',{code,cards:P3,gameRev:1},t[1]);
   assert.equal(v.game.chop.kind,'three-pairs');assert.equal(v.game.reaction.kind,'chop');
   await call('move',{code,cards:counter,gameRev:v.gameRev},t[0],400);
   now=v.game.chop.cinemaEnd;const c=await call('move',{code,cards:counter,gameRev:v.gameRev},t[0]);assert.equal(c.game.reaction.kind,'counter');
   assert.equal(c.game.reaction.actor,0);assert.equal(c.game.reaction.target,1);
   assert.equal(c.game.reaction.at,c.game.chop.cinemaEnd);assert.notEqual(c.game.chop.kind,'three-pairs');
   assert.deepEqual(c.game.chopPoints,[9,-9]);assert.equal(c.gameRev,v.gameRev+1);
   const a=await call('state?code='+code,null,t[0]),b=await call('state?code='+code,null,t[1]);assert.deepEqual(a.game.reaction,b.game.reaction);
   noPrivate(a,0,true,1);noPrivate(b,1,true,1);now+=10000;
  }
 }finally{Date.now=clock;}
});
test('host-only score edit: completed row, zero-sum, expected concurrency, audit, old/current totals and carryover',async()=>{
 const {env,call}=local(),{b,tokens:[host,guest],read}=await room(call,2,{blackPoints:3,timeoutSeconds:0});
 const v=await withDeck(deckWith([FOUR]),()=>call('start',b,host));assert.deepEqual(v.game.roundPoints,[6,-6]);
 const req=(round,expected,points,t=host,status=200)=>call('score',{...b,round,expected,points},t,status);
 const initial=v.game.scoreHistory[0].points;
 for(const [round,expected,points,t] of [[1,initial,[8,-8],guest],[1,initial,[8,-8],'wrong'],[1,initial,[8,-7],host],[1,initial,[.2,-.2],host],[1,initial,[1000001,-1000001],host],[1,initial,[8],host],[1,null,[8,-8],host],[1,[1,-1],[8,-8],host],[99,initial,[8,-8],host]])await req(round,expected,points,t,400);
 const pre=await read();assert.equal(pre.rev,v.rev);assert.equal(pre.gameRev,v.gameRev);assert.equal(pre.game.scoreHistory[0].edits,undefined);
 const a=await req(1,initial,[8,-8]);assert.equal(a.gameRev,v.gameRev);assert.deepEqual(a.game.scores,[8,-8]);assert.deepEqual(a.game.roundPoints,[8,-8]);assert.deepEqual(a.game.scoreAdjustment,[2,-2]);
 let row=a.game.scoreHistory[0];assert.equal(row.edited,true);assert.deepEqual(row.originalPoints,initial);assert.equal(row.edits.length,1);assert.deepEqual(row.edits[0].before,initial);assert.deepEqual(row.edits[0].after,[8,-8]);assert.equal(row.edits[0].by,'Host');assert.ok(Number.isFinite(row.edits[0].at));
 await req(1,initial,[9,-9],host,400); // stale expected
 const q=await req(1,[8,-8],[10,-10]);assert.equal(q.gameRev,v.gameRev);assert.deepEqual(q.game.scores,[10,-10]);assert.deepEqual(q.game.scoreAdjustment,[4,-4]);assert.equal(q.game.scoreHistory[0].edits.length,2);
 const x=await req(1,[10,-10],[10,-10]);assert.equal(x.game.scoreHistory[0].edits.length,2,'no-op not audited');
 const next=await withDeck(nonInstantDeck(2),()=>call('start',b,host));
 assert.equal(next.game.round,2);assert.equal(next.game.winner,null);assert.deepEqual(next.game.scores,[10,-10]);assert.deepEqual(next.game.roundPoints,[0,0]);
 await req(2,[0,0],[2,-2],host,400);
 const old=await req(1,[10,-10],[7,-7]);assert.equal(old.gameRev,next.gameRev);assert.deepEqual(old.game.scores,[7,-7]);assert.deepEqual(old.game.roundPoints,[0,0]);
 row=old.game.scoreHistory[0];assert.deepEqual(row.points,[7,-7]);assert.deepEqual(row.originalPoints,[6,-6]);assert.deepEqual(row.scoreAdjustment,[1,-1]);assert.equal(row.edits.length,3);
 const other=await read(1);assert.deepEqual(other.game.scores,[7,-7]);assert.deepEqual(other.game.scoreHistory,old.game.scoreHistory);
 // A genuine race against the same expected points can succeed only once.
 const parallel=await Promise.all([9,12].map(n=>worker.fetch(new Request('https://local.qa/api/score',{method:'POST',headers:{authorization:'Bearer '+host,'content-type':'application/json'},body:JSON.stringify({...b,round:1,expected:[7,-7],points:[n,-n]})}),env)));
 assert.deepEqual(parallel.map(r=>r.status).sort(),[200,400]);const done=await read();assert.equal(done.gameRev,next.gameRev);assert.ok([9,12].includes(done.game.scores[0]));assert.equal(done.game.scoreHistory[0].edits.length,4);assert.equal(sum(done.game.scores),0);
});


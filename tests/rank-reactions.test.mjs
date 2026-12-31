import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import worker,{Engine} from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
import {deckWith,withDeck} from '../scripts/test-deal.mjs';
const FOUR=[48,49,50,51,0,5,10,15,20,25,30,35,40],P3=[0,1,4,5,8,9];
const rules={black:1,red:2,rot:true,stackChops:true,pairTwoChop:false,showOpponentCounts:false};
function game(hands,props={}){
 const n=hands.length;
 return Object.assign({players:players(n),hands:hands.map(h=>h.slice()),turn:0,first:false,firstCard:0,table:[],last:-1,passed:[],extra:[],winner:null,firstWinner:null,history:[],round:1,seq:0,chop:null,reaction:null,instantWin:null,scoreHistory:[],placements:Array(n).fill(null),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0),rotPoints:Array(n).fill(0),scoreAdjustment:Array(n).fill(0),baseScores:Array(n).fill(0),rules:{...rules},trickValue:0,trickChops:[]},props);
}
function players(n){return Array.from({length:n},(_,i)=>({name:'P'+i,bot:false}))}
function verify(g,win,losers,image){
 const r=g.rankReactions;assert.equal(r.length,1+losers.length);
 const wr=r.find(x=>x.seat===win);assert.equal(wr.kind,'rank-win');assert.equal(wr.image,image);
 assert.deepEqual(Array.from(r.filter(x=>x.kind==='rank-last'),x=>x.seat).sort(),losers.slice().sort());
 assert.ok(r.filter(x=>x.kind==='rank-last').every(x=>x.image==='sos_1'));
 assert.ok(r.every(x=>x.round===g.round&&x.until>x.at&&Number.isInteger(x.seq)));
}
test('normal rank reaction generated once, both random images, terminal last and B=0; browser-serialized Engine parity',()=>{
 const restore=Math.random;
 try{
  for(const [random,image] of [[.1,'smile_1'],[.9,'smile_2']])for(const E of [Engine(),vm.runInNewContext('('+Engine.toString()+')()',{Math:Object.assign(Object.create(Math),{random:()=>random})})]){
   // Browser VM has a distinct Math object, use explicit browser context to force its random choice.
   const e=E;Math.random=()=>random;
   const g=game([[0],[4],[8],[12]],{rules:{...rules,black:0,red:0}});
   e.move(g,0,[0]);assert.equal(g.rankReactions.length,1);assert.equal(g.rankReactions[0].seat,0);
   const awarded=g.rankReactions[0].image;assert.equal(awarded,image);
   e.move(g,1,[4]);assert.equal(g.rankReactions.length,1);
   e.move(g,2,[8]);verify(g,0,[3],awarded);
   const clone=JSON.parse(JSON.stringify(g));e.scoreState(clone);assert.deepEqual(JSON.parse(JSON.stringify(clone.rankReactions)),JSON.parse(JSON.stringify(g.rankReactions)));
  }
  const e=Engine();for(const [random,image] of [[.1,'smile_1'],[.9,'smile_2']]){
   Math.random=()=>random;const g=game([[0],[4]]);e.move(g,0,[0]);verify(g,0,[1],image);
  }
 }finally{Math.random=restore}
});
test('all tied last seats at instant win and white-outs receive SOS; non-last nonwhite gets no SOS',()=>{
 const E=Engine(),restore=Math.random;Math.random=()=>.8;
 try{
  for(const n of [2,3,4]){
   const g=withDeck(deckWith([FOUR]),()=>E.start(players(n),null,null,rules));
   assert.equal(g.instantWin,'four-twos');verify(g,0,Array.from({length:n-1},(_,i)=>i+1),'smile_2');
  }
  const white=Array.from({length:13},(_,i)=>i+24),g=game([[0],[4],white]);E.move(g,0,[0]);verify(g,0,[2],'smile_2');
  assert.equal(g.placements[1].rank,2);assert.equal(g.placements[2].white,true);
  const next=withDeck(deckWith([FOUR]),()=>E.start(players(3),g.winner,E.totals(g),rules,g.scoreHistory));
  assert.equal(next.round,g.round+1);assert.ok(next.rankReactions.every(x=>x.round===next.round));
 }finally{Math.random=restore;}
});
test('rank event waits for actual chop cinema and existing seat reaction; interrupted existing rank retains remaining display time',()=>{
 const E=Engine(),restore=Date.now;let t=restore();Date.now=()=>t;
 try{
  const g=game([[40],P3],{table:[48],last:0,turn:1,history:[{i:0,cards:[48],chop:null}],trickValue:1});
  E.move(g,1,P3);assert.equal(g.chop.kind,'three-pairs');assert.equal(g.reaction.kind,'chop');
  assert.ok(g.rankReactions.every(r=>r.at===g.reaction.until&&r.until-r.at===3400));assert.equal(g.rankReactions.length,2);
  const h=game([[0],[48,40],[...P3.map(c=>c===0?2:c),44]]);
  E.move(h,0,[0]);const prior=h.rankReactions[0];assert.equal(prior.at,t);t+=1000;
  E.move(h,1,[48]);E.move(h,2,P3.map(c=>c===0?2:c));
  assert.equal(prior.at,h.reaction.until);assert.equal(prior.until-prior.at,2400,'do not restart already displayed portion');
  const settled=h.rankReactions[0].until;t=settled+1;assert.ok(!h.rankReactions.some(r=>r.at<=t&&t<r.until),'expired event cannot replay on poll');
 }finally{Date.now=restore;}
});
test('media routes return correct optimized images; MIME and bytes, HEAD, cache; wrong extension rejected',async()=>{
 for(const [file,mime,size,prefix] of [['sos_1.jpg','image/jpeg',11003,'ffd8'],['smile_2.png','image/png',86108,'89504e470d0a1a0a']]){
  const url='https://local.qa/effects/reaction-v1/'+file,r=await worker.fetch(new Request(url),{});
  assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),mime);
  const b=Buffer.from(await r.arrayBuffer());assert.equal(b.length,size);assert.equal(b.subarray(0,prefix.length/2).toString('hex'),prefix);
  assert.ok(r.headers.get('cache-control').includes('immutable'));
  const head=await worker.fetch(new Request(url,{method:'HEAD'}),{});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(size));assert.equal((await head.arrayBuffer()).byteLength,0);
  const etag=await worker.fetch(new Request(url,{headers:{'if-none-match':r.headers.get('etag')}}),{});assert.equal(etag.status,304);
  assert.equal((await worker.fetch(new Request(url,{method:'POST'}),{})).status,405);
 }
 assert.equal((await worker.fetch(new Request('https://local.qa/effects/reaction-v1/smile_2.jpg'),{})).status,404);
 assert.equal((await worker.fetch(new Request('https://local.qa/effects/reaction-v1/sos_1.png'),{})).status,404);
 assert.equal((await worker.fetch(new Request('https://local.qa/effects/reaction-v1/smile_1.jpg'),{})).status,200);
});
test('real Worker online rank events are persisted across clients/polls, never reveal opponent hands',async()=>{
 const env={DB:db()},clock=Date.now,random=Math.random;let now=clock();Date.now=()=>now;Math.random=()=>.9;
 try{
  const call=async(op,b=null,t='')=>{const r=await worker.fetch(new Request('https://local.qa/api/'+op,{method:b?'POST':'GET',headers:{authorization:'Bearer '+t,...(b?{'content-type':'application/json'}:{})},...(b?{body:JSON.stringify(b)}:{})}),env);const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));return v};
  const h=await call('create',{name:'Host',showOpponentCounts:false,timeoutSeconds:0}),b={code:h.code},tokens=[h.token];
  for(let i=1;i<4;i++)tokens.push((await call('join',{...b,name:'P'+i})).token);
  const v=await withDeck(deckWith([FOUR]),()=>call('start',b,tokens[0]));
  verify(v.game,0,[1,2,3],'smile_2');const snapshot=JSON.stringify(v.game.rankReactions);Math.random=()=>.1;
  for(let i=0;i<4;i++){const s=await call('state?code='+b.code,null,tokens[i]);assert.equal(JSON.stringify(s.game.rankReactions),snapshot);assert.ok(s.game.hands.every((cards,j)=>j===i?cards.length===13:cards.length===0));assert.ok(s.game.counts.every((n,j)=>j===i?n===13:n===null));}
  now+=10000;const refreshed=await call('state?code='+b.code,null,tokens[0]);assert.equal(JSON.stringify(refreshed.game.rankReactions),snapshot);
  assert.ok(refreshed.game.rankReactions.every(r=>r.until<refreshed.serverNow),'all persisted events expired and UI should not replay');
 }finally{Date.now=clock;Math.random=random;}
});

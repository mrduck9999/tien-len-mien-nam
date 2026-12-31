import assert from 'node:assert/strict';
import test from 'node:test';
import worker,{Engine} from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
import {withDeck,ordinaryDeck,deckWith} from '../scripts/test-deal.mjs';
const E=Engine(),players=n=>Array.from({length:n},(_,i)=>({name:'P'+i,bot:i>0}));
const four=[48,49,50,51,0,4,8,12,16,20,24,28,32];
const six=[2,3,10,11,18,19,26,27,34,35,42,43,44];
const dragon=Array.from({length:13},(_,i)=>4*i);
const five=[2,3,6,7,10,11,14,15,18,19,31,39,47];
const fiveWithQuad=[0,1,2,3,8,9,16,17,24,25,32,33,40];
function oneWinner(hand,seat){
 for(;;){const rest=ordinaryDeck().filter(c=>!hand.includes(c)),d=rest.slice(0,seat*13).concat(hand,rest.slice(seat*13));if([0,1,2,3].every(i=>i===seat||!E.instantReason(d.slice(i*13,i*13+13))))return d;}
}
function verify(g,n,i,reason,round=1){
 assert.equal(g.instantWin,reason);assert.equal(g.winner,i);assert.equal(g.firstWinner,i);assert.equal(g.turn,i);assert.equal(g.round,round);
 assert.ok(g.hands.every(h=>h.length===13));assert.equal(new Set(g.hands.flat()).size,n*13);
 const B=g.rules.black,want=Array.from({length:n},(_,j)=>B===0?0:2*B*(j===i?n-1:-1));assert.deepEqual(E.deltas(g),want);assert.equal(want.reduce((a,b)=>a+b),0);assert.ok(g.chopPoints.every(x=>x===0));assert.ok(g.rotPoints.every(x=>x===0));
 assert.ok(g.placements.every((p,j)=>p.instant&&!p.white&&p.points===want[j]&&p.rank===(j===i?1:n)));
 const row=g.scoreHistory.at(-1);assert.equal(row.round,round);assert.equal(row.instantWin,reason);assert.equal(row.winner,i);assert.deepEqual(row.points,want);
 assert.deepEqual(g.table,[]);assert.deepEqual(g.passed,[]);assert.equal(g.seq,0);assert.equal(g.chop,null);assert.equal(E.suggest(g,i,true),null);assert.throws(()=>E.move(g,i,[] ,true),/kết thúc/);assert.ok(g.history.every(h=>!h.cards));
}
test('recognizes all four instant-win patterns, distinguishes six pairs from split quads, 2-4 seats',()=>{
 assert.equal(E.instantReason(four),'four-twos');assert.equal(E.instantReason(dragon),'dragon-straight');assert.equal(E.instantReason(five),'five-consecutive-pairs');assert.equal(E.instantReason(six),'six-pairs');assert.equal(E.instantReason(fiveWithQuad),null);assert.equal(E.instantReason(six.slice(1)),null);
 assert.equal(E.instantReason([48,49,50,0,4,8,12,16,20,24,28,32,36]),null);
 for(const n of [2,3,4])for(const [h,reason] of [[four,'four-twos'],[dragon,'dragon-straight'],[five,'five-consecutive-pairs'],[six,'six-pairs']])for(let i=0;i<n;i++){
  const d=oneWinner(h,i),g=withDeck(d,()=>E.start(players(n)));verify(g,n,i,reason);assert.equal(g.scoreHistory.length,1);
 }
});
test('multiple candidates are prioritized in actual opening order and scored once',()=>{
 const a=[0,1,8,9,16,17,24,25,32,33,40,41,45],b=six,d=deckWith([a,b]);
 const first=withDeck(d,()=>E.start(players(2)));verify(first,2,0,'six-pairs');
 const prev=withDeck(d,()=>E.start(players(2),1,[10,-10],{black:7,red:9},[{round:1,points:[10,-10]}],2));verify(prev,2,1,'six-pairs',2);assert.deepEqual(E.totals(prev),[-4,4]);assert.equal(prev.scoreHistory.length,2);
 const next=withDeck(ordinaryDeck(),()=>E.start(prev.players,prev.winner,E.totals(prev),prev.rules,prev.scoreHistory,3));assert.equal(next.instantWin,null);assert.equal(next.winner,null);assert.equal(next.turn,1);assert.equal(next.round,3);assert.deepEqual(E.totals(next),[-4,4]);assert.equal(next.scoreHistory.length,2);
 const priorityDeck=deckWith([five,four]);const priority=withDeck(priorityDeck,()=>E.start(players(2),0));verify(priority,2,1,'four-twos');
 const zeros=withDeck(deckWith([five,four]),()=>E.start(players(2),0,null,{black:0}));verify(zeros,2,1,'four-twos');
});
test('negative deck with split quad remains playable (six pairs requires six distinct ranks)',()=>{
 const g=withDeck(oneWinner(fiveWithQuad,0),()=>E.start(players(4)));assert.equal(g.winner,null);assert.equal(g.instantWin,null);assert.equal(g.scoreHistory.length,0);assert.equal(g.turn,0);E.move(g,0,[0]);assert.equal(g.history.length,1);
});
test('authoritative room API awards instant win once, preserves private cards, disables turns/clock, allows next ván',async()=>{
 for(const n of [2,3,4]){
  const env={DB:db()};
  async function call(op,b,t='',expected=200){const state=op==='state',r=await worker.fetch(new Request('http://t/api/'+op+(state?'?code='+b.code:''),{method:state?'GET':'POST',headers:{authorization:'Bearer '+t},...(!state?{body:JSON.stringify(b)}:{})}),env);assert.equal(r.status,expected);return r.json();}
  const a=await call('create',{name:'Host',timeoutSeconds:10,showOpponentCounts:false}),room={code:a.code},tokens=[a.token];for(let j=1;j<n;j++)tokens.push((await call('join',{...room,name:'P'+j})).token);for(let j=n;j<4;j++)await call('slots',{...room,action:'close'},a.token);
  const deck=oneWinner(four,n-1),v=await withDeck(deck,()=>call('start',room,a.token));assert.equal(v.game.instantWin,'four-twos');assert.equal(v.game.winner,n-1);assert.equal(v.deadline,null);assert.equal(v.game.scoreHistory.length,1);
  for(let j=0;j<n;j++){
   const p=await call('state',room,tokens[j]);assert.equal(p.game.winner,n-1);assert.equal(p.game.instantWin,'four-twos');assert.deepEqual(p.game.roundPoints,v.game.roundPoints);assert.deepEqual(p.game.scoreHistory,v.game.scoreHistory);
   assert.deepEqual(p.game.hands[j].slice(),E.sort(deck.slice(j*13,j*13+13)));assert.ok(p.game.hands.every((h,i)=>i===j||h.length===0));assert.ok(p.game.counts.every((k,i)=>i===j?k===13:k===null));assert.ok(p.game.history.every(h=>!h.cards));
   await call('move',{...room,gameRev:p.gameRev,cards:[p.game.hands[j][0]]},tokens[j],400);
  }
  const next=await withDeck(oneWinner(six,0),()=>call('start',room,a.token));assert.equal(next.game.instantWin,'six-pairs');assert.equal(next.game.winner,0);assert.equal(next.game.round,2);assert.equal(next.deadline,null);assert.deepEqual(next.game.scoreHistory.map(r=>r.round),[1,2]);assert.deepEqual(next.game.scores,next.game.scoreHistory[0].points.map((p,j)=>p+next.game.scoreHistory[1].points[j]));
  const regular=await withDeck(ordinaryDeck(),()=>call('start',room,a.token));assert.equal(regular.game.round,3);assert.equal(regular.game.winner,null);assert.equal(regular.game.turn,0);assert.ok(regular.deadline);assert.equal(regular.game.scoreHistory.length,2);assert.deepEqual(regular.game.scores,next.game.scores);
 }
});
test('online bot can win on deal, no timeout/poll score duplication',async()=>{
 const env={DB:db()};const req=async(op,b,t='')=>{const state=op==='state',r=await worker.fetch(new Request('http://t/api/'+op+(state?'?code='+b.code:''),{method:state?'GET':'POST',headers:{authorization:'Bearer '+t},...(!state?{body:JSON.stringify(b)}:{})}),env);assert.equal(r.status,200);return r.json()};
 const a=await req('create',{name:'Host',timeoutSeconds:10}),b={code:a.code};for(let i=0;i<3;i++)await req('slots',{...b,action:'addBot'},a.token);
 const v=await withDeck(oneWinner(six,2),()=>req('start',b,a.token));assert.equal(v.game.winner,2);assert.equal(v.deadline,null);const now=Date.now;try{Date.now=()=>now()+99999;for(let i=0;i<3;i++){const w=await req('state',b,a.token);assert.equal(w.gameRev,v.gameRev);assert.equal(w.game.scoreHistory.length,1);assert.equal(w.game.winner,2)}}finally{Date.now=now}
});

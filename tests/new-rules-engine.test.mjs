import assert from 'node:assert/strict';
import test from 'node:test';
import {Engine} from '../worker/games/tien-len/engine.js';
import {deckWith,withDeck} from '../scripts/test-deal.mjs';
const E=Engine(), sum=a=>a.reduce((s,x)=>s+x,0), C=cards=>E.classify(cards);
const players=n=>Array.from({length:n},(_,i)=>({name:String.fromCharCode(65+i),bot:false}));
const rule=(black=1,extra={})=>({black,red:black*2,rot:true,stackChops:true,pairTwoChop:false,...extra});
function game(hands,props={}){
 const n=hands.length;
 return Object.assign({players:players(n),hands:hands.map(h=>h.slice()),turn:0,first:false,firstCard:0,table:[],last:-1,passed:[],extra:[],winner:null,firstWinner:null,history:[],round:1,seq:0,chop:null,reaction:null,instantWin:null,scoreHistory:[],placements:Array(n).fill(null),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0),rotPoints:Array(n).fill(0),baseScores:Array(n).fill(0),rules:rule(),trickValue:0,trickChops:[]},props);
}
function assertSettled(g,rank,rot=Array(rank.length).fill(0),chop=Array(rank.length).fill(0)){
 assert.notEqual(g.winner,null);
 assert.equal(g.scoreHistory.length,1,'ledger once on end');
 assert.deepEqual(g.rankPoints,rank,'rank transfer');
 assert.deepEqual(g.rotPoints,rot,'rot transfer');
 assert.deepEqual(g.chopPoints,chop,'chop transfer');
 const points=rank.map((r,i)=>r+rot[i]+chop[i]);
 assert.deepEqual(E.deltas(g),points);
 assert.equal(sum(points),0,'round zero sum');
 assert.deepEqual(E.totals(g),g.baseScores.map((s,i)=>s+points[i]));
 assert.deepEqual(g.scoreHistory[0].points,points);
 assert.deepEqual(g.scoreHistory[0].rankPoints,rank);
 assert.deepEqual(g.scoreHistory[0].rotPoints,rot);
 assert.deepEqual(g.scoreHistory[0].chopPoints,chop);
}
const P3=[0,1,4,5,8,9], P4=[12,13,16,17,20,21,24,25], Q=[32,33,34,35];
const HI3=[12,13,16,17,20,21];
const RANKS=Array.from({length:13},(_,r)=>r);
const WHITE=[1,2,3,5,6,7,9,10,11,13,14,15,48]; // 13 cards, no other seats use them
const WHITE2=[17,18,19,21,22,23,25,26,27,29,30,31,50];
const WHITE3=[33,34,35,37,38,39,41,42,43,45,46,47,51];
test('legal chops and higher same count combinations; no 2 in sequence',()=>{
 assert.ok(E.beats(C(Q),C([48])));
 assert.ok(E.beats(C(Q),C([48,50])),'new rule: quad can chop pair twos');
 assert.ok(E.beats(C(P3),C([51])));
 assert.ok(E.beats(C(P4),C([48,49])));
 assert.ok(E.beats(C(Q),C(P3)));
 assert.ok(E.beats(C(HI3),C(P3)));
 assert.ok(E.beats(C(P4),C(P3)));
 assert.ok(E.beats(C(P4),C(Q)));
 assert.equal(E.beats(C(P3),C([48,50])),false);
 assert.equal(E.beats(C(P3),C(HI3)),false);
 assert.equal(E.beats(C(Q),C(P4)),false);
 assert.equal(C([44,45,48,49,40,41]),null);
});
test('ordinary 2/3/4 seat rankings scaled by B, including zero base',()=>{
 const cases=[[2,[2,-2]],[3,[3,-1,-2]],[4,[2,1,-1,-2]]];
 for(const B of [0,1,3,100])for(const [n,points] of cases){
  const g=game(players(n).map((_,i)=>[4*i]),{rules:rule(B,{rot:false}),baseScores:players(n).map((_,i)=>i*10)});
  for(let i=0;i<n-1;i++)E.move(g,i,[4*i]);
  assertSettled(g,points.map(x=>x===0?0:B*x||0));
  assert.deepEqual(g.placements.map(p=>p.rank),Array.from({length:n},(_,i)=>i+1));
 }
});
test('all white-out tables, one-to-three whites; first receives only white points, remnant second zero',()=>{
 const cases=[
  [[[0],[4],[8],WHITE3],[4,1,-1,-4],[3]],
  [[[0],[4],WHITE2,WHITE3],[8,0,-4,-4],[2,3]],
  [[[0],WHITE,WHITE2,WHITE3],[12,-4,-4,-4],[1,2,3]],
  [[[0],[4],WHITE2],[4,0,-4],[2]],
  [[[0],WHITE],[4,-4],[1]],
 ];
 for(const B of [0,1,3])for(const [hands,pts,whites] of cases){
  const g=game(hands,{rules:rule(B,{rot:false})});E.move(g,0,[0]);
  for(const i of whites)assert.ok(g.placements[i]?.white,'white marked immediately');
  for(let i=1;g.winner===null&&i<hands.length;i++)if(!whites.includes(i))E.move(g,i,[4*i]);
  assertSettled(g,pts.map(x=>B*x||0));
  assert.deepEqual(g.placements.flatMap((p,i)=>p.white?[i]:[]),whites);
 }
});
test('rot accumulated from heos + longest pair run once + non-2 quads; no rot on special second or option off',()=>{
 for(const B of [0,1,3]){
  const last=[48,50,4,5,8,9,12,13,16,17,24,25]; // pig 3B + four pairs 4B
  for(const enabled of [true,false]){
   const g=game([[0],last],{rules:rule(B,{rot:enabled})});
   E.move(g,0,[0]);assertSettled(g,[2*B||0,-2*B||0],enabled?[7*B||0,-7*B||0]:[0,0]);
  }
  const last2=[48,50,4,5,8,9,12,13,24,25,26,27]; // pig 3B + 3 pairs2B + quad3B
  const h=game([[0],last2],{rules:rule(B)});E.move(h,0,[0]);
  assertSettled(h,[2*B||0,-2*B||0],[8*B||0,-8*B||0]);
  const long=game([[0],[4,5,8,9,12,13,16,17,20,21]],{rules:rule(B)});E.move(long,0,[0]);assertSettled(long,[2*B||0,-2*B||0],[4*B||0,-4*B||0]);
  const multi=game([[0],[4,5,6,7,8,9,12,13,24,25,26,27]],{rules:rule(B)});E.move(multi,0,[0]);assertSettled(multi,[2*B||0,-2*B||0],[8*B||0,-8*B||0]);
  const q=game([[0],[48,49,50,51,4,5,8,9,12,13]],{rules:rule(B)});E.move(q,0,[0]); // quad2 excluded, four pigs6B, pair run2B
  assertSettled(q,[2*B||0,-2*B||0],[8*B||0,-8*B||0]);
  const whiteHand=[49,51,4,5,8,9,12,13,24,25,26,27,36]; // white rot 3+2+3
  const w=game([[0],[48,50],whiteHand],{rules:rule(B)});E.move(w,0,[0]);
  assertSettled(w,[4*B||0,0,-4*B||0],[8*B||0,0,-8*B||0]); // second no rot
 }
});
test('stacked example: pig black, pig red, 3 pairs, 4 pairs; previous chop reversed, no points invented',()=>{
 for(const B of [0,1,3])for(const stackChops of [true,false]){
  const g=game([[48,...P4,40],[50,42],[...P3,44]],{rules:rule(B,{stackChops})});
  E.move(g,0,[48]);assert.equal(g.chop,null);
  E.move(g,1,[50]);assert.equal(g.chop,null,'single pig beats single pig: no chop');
  E.move(g,2,P3);
  assert.deepEqual(g.chopPoints,[0,-(stackChops?3:2)*B||0,(stackChops?3:2)*B||0]);
  assert.equal(g.chop.kind,'three-pairs');assert.equal(g.reaction.kind,'chop');
  assert.equal(g.reaction.actor,2);assert.equal(g.reaction.target,1);
  E.move(g,0,P4);
  assert.deepEqual(g.chopPoints,stackChops?[5*B||0,0,-5*B||0]:[2*B||0,-2*B||0,0]);
  assert.equal(sum(g.chopPoints),0);
  assert.ok(g.chop,'B=0 still event');assert.equal(g.reaction.kind,'chop','A is not the original pig victim B');
 }
});
test('ordinary and pair-twos optional chop, pair2 can be chopped by a quad; fixed 2B red',()=>{
 for(const B of [0,1,3]){
  for(const pairTwoChop of [false,true]){
   const g=game([[48,49,40],[50,51,44]],{rules:rule(B,{pairTwoChop,stackChops:false})});
   E.move(g,0,[48,49]);E.move(g,1,[50,51]);
   assert.equal(!!g.chop,pairTwoChop);
   assert.deepEqual(g.chopPoints,pairTwoChop?[-2*B||0,2*B||0]:[0,0]);
  }
  const g=game([[48,50,40],[...Q,44]],{rules:rule(B,{red:99,stackChops:false})});E.move(g,0,[48,50]);E.move(g,1,Q);
  assert.deepEqual(g.chopPoints,[-3*B||0,3*B||0],'cannot override fixed red=2B');
  assert.equal(g.chop.kind,'quad');
 }
});
test('former victim direct counter against 3 pairs: exactly quad, larger three, and four; invalid lower rejected',()=>{
 for(const counter of [Q,HI3,P4]){
  const g=game([[48,...counter,40],[...P3,44]],{rules:rule(1)});
  E.move(g,0,[48]);E.move(g,1,P3);
  assert.equal(g.reaction.kind,'chop');assert.equal(g.reaction.actor,1);assert.equal(g.reaction.target,0);
  assert.equal(g.reaction.at,g.chop.cinemaEnd);assert.ok(g.reaction.until>g.reaction.at);
  E.move(g,0,counter);
  assert.equal(g.reaction.kind,'counter');assert.equal(g.reaction.actor,0);assert.equal(g.reaction.target,1);
  assert.notEqual(g.chop.kind,'three-pairs','counter is generic, not pig cinema');
  assert.equal(g.reaction.at,g.chop.cinemaEnd);assert.equal(sum(g.chopPoints),0);
 }
 const low=game([[48,...P3,40],[...HI3,44]]);E.move(low,0,[48]);E.move(low,1,HI3);
 const before=JSON.stringify(low.reaction);assert.throws(()=>E.move(low,0,P3));assert.equal(JSON.stringify(low.reaction),before);
});
test('stale revenge must not trigger across trick reset or ordinary play',()=>{
 const g=game([[48,...P4,40],[...P3,44],[...HI3.filter(c=>!P4.includes(c)),45]]); // use separately constructed history for stale case
 // Model the next trick: former victim and same chopper identities but the table is an ordinary lead.
 g.table=P3.slice();g.last=1;g.turn=0;
 g.chop={round:1,seq:1,i:1,victim:0,kind:'three-pairs',text:'old',cinemaEnd:100};
 g.history=[{reset:true,i:1},{i:1,cards:P3.slice(),chop:null}];g.seq=5;g.trickValue=2;
 E.move(g,0,P4);
 assert.equal(g.reaction.kind,'chop','not revenge across reset');
});
test('passed seats regained extra opportunity after chop; only >=4 pairs allowed or pass, no false normal turns',()=>{
 for(const B of [0,1,3]){
 const g=game([[48,40],[...Q,...P4,41],[...P3,44],[42]],{rules:rule(B),table:[48],last:0,turn:2,passed:[1,3],history:[{i:0,cards:[48],chop:null}],trickValue:B});
 E.move(g,2,P3);
 assert.equal(g.turn,3);assert.ok(E.isExtra(g,3));assert.ok(g.extra.includes(1));assert.ok(g.extra.includes(3));
 assert.equal(E.canPlay(g,3,[42]),false);
 assert.equal(E.suggest(g,3),null);
 E.move(g,3,[],true);
 assert.equal(g.turn,0);
 E.move(g,0,[],true);
 assert.equal(g.turn,1);assert.ok(E.isExtra(g,1));
 assert.equal(E.canPlay(g,1,Q),false,'extra turn cannot use quad');
 assert.throws(()=>E.move(g,1,Q));
 assert.ok(E.canPlay(g,1,P4));const suggested=E.suggest(g,1);assert.ok(C(suggested)?.type==='pairs'&&suggested.length>=8);
 E.move(g,1,P4);assert.ok(g.chop);assert.equal(sum(g.chopPoints),0);
 assert.ok(g.extra.includes(0),'new chop grants passed active seat another extra chance');
 }
});
test('instant reasons, four types priority, distinct rank pair count, dragon includes 2',()=>{
 const four=[48,49,50,51,0,5,10,15,20,25,30,35,40];
 const dragon=RANKS.map(r=>4*r);
 const five=[0,1,4,5,8,9,12,13,16,17,36,42,48];
 const six=[0,1,8,9,16,17,24,25,32,33,40,41,50];
 assert.equal(E.instantReason(four),'four-twos');
 assert.equal(E.instantReason(dragon),'dragon-straight');
 assert.equal(E.instantReason(five),'five-consecutive-pairs');
 assert.equal(E.instantReason(six),'six-pairs');
 assert.equal(E.instantReason([0,1,2,3,8,9,16,17,24,25,32,33,50]),null,'quad counts as one distinct pair');
 assert.equal(E.instantReason(dragon.slice(1)),null);
 // dragon first over five, five first over six, four first over six, same type closest opener.
 const dragon2=RANKS.map(r=>4*r+1);
 const fiveOther=[1,2,5,6,9,10,13,14,17,18,25,33,45];
 const sixOther=[2,3,10,11,18,19,26,27,34,35,40,41,49];
 const cases=[[dragon,fiveOther,0,'dragon-straight',1],[five,sixOther,0,'five-consecutive-pairs',1],[four,[1,2,8,9,17,18,26,27,33,34,41,42,47],0,'four-twos',1],[dragon,dragon2,1,'dragon-straight',1]];
 for(const B of [0,1,3])for(const [a,b,winner,reason,opener] of cases){
   assert.equal(new Set([...a,...b]).size,26,'fixture unique');
   const g=withDeck(deckWith([a,b]),()=>E.start(players(2),opener,null,rule(B)));
   assert.equal(g.winner,winner);assert.equal(g.instantWin,reason);
   assertSettled(g,winner===0?[2*B||0,-2*B||0]:[-2*B||0,2*B||0]);
 }
 for(const n of [3,4]){
  const a=dragon,b=dragon2,c=RANKS.map(r=>4*r+2),d=RANKS.map(r=>4*r+3),decks=[a,b,c,d].slice(0,n);
  const g=withDeck(deckWith(decks),()=>E.start(players(n),n-1,null,rule(3)));
  assert.equal(g.winner,n-1);assertSettled(g,Array.from({length:n},(_,i)=>i===n-1?6*(n-1):-6));
 }
});


test('deterministic complete-game regressions: 192 matches across room options, valid bot moves and zero-sum ledgers',()=>{
 let seed=0x7a21beef,completed=0,steps=0;
 function deck(){const d=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[d[i],d[j]]=[d[j],d[i]];}return d}
 for(const n of [2,3,4])for(const B of [0,1,3,100])for(const rot of [false,true])for(const stackChops of [false,true])for(const pairTwoChop of [false,true])for(let k=0;k<2;k++){
  const ps=players(n);for(let i=1;i<n;i++)ps[i].bot=true;
  const g=withDeck(deck(),()=>E.start(ps,k%n,null,rule(B,{rot,stackChops,pairTwoChop})));
  let step=0;
  while(g.winner===null&&step++<300){
   const i=g.turn,choice=E.suggest(g,i,true);
   assert.ok(E.active(g,i),'turn belongs to active seat');
   if(choice){assert.ok(E.canPlay(g,i,choice),'engine suggested legal action');if(E.isExtra(g,i)){assert.equal(C(choice).type,'pairs');assert.ok(choice.length>=8);}}
   else assert.ok(g.table.length,'pass only with active table');
   E.move(g,i,choice||[],!choice);
   assert.equal(sum(g.chopPoints),0);
   assert.equal(sum(g.rotPoints),0);
   assert.equal(new Set(g.hands.flat()).size,g.hands.flat().length,'no duplicate cards in hands');
  }
  assert.notEqual(g.winner,null,'game finishes');
  assert.equal(sum(E.deltas(g)),0,'final score zero sum');
  assert.equal(sum(g.rankPoints),0);
  assert.equal(g.scoreHistory.length,1);
  assert.deepEqual(g.scoreHistory[0].points,E.deltas(g));for(const arr of [g.rankPoints,g.chopPoints,g.rotPoints])for(const p of arr)assert.equal(B===0?p:Math.abs(p)%B,0);
  completed++;steps+=step;
 }
 assert.equal(completed,192);console.log('New rules deterministic simulations:',completed,'games,',steps,'moves');
});



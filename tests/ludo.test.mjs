import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ludo} from '../worker/games/ludo.js';

const E=Ludo();
const roll=(g,d)=>E.apply(g,{type:'roll'},()=> (d-.5)/6);
const move=(g,i)=>E.apply(g,{type:'move',horse:i},()=>{throw new Error('movement cannot sample RNG');});
const unchanged=(g,fn)=>{const s=JSON.stringify(g);assert.throws(fn);assert.equal(JSON.stringify(g),s);};
test('standalone browser factory and serializable state, all supported tables',()=>{
 const F=Function('return ('+Ludo.toString()+')')()();
 for(const n of [2,3,4]){const g=F.start(n);assert.deepEqual(g,JSON.parse(JSON.stringify(g)));assert.equal(g.horses.flat().length,n*4);assert.deepEqual(F.legal(g),[{type:'roll'}]);}
 for(const n of [0,1,5,'2',3.1])assert.throws(()=>E.start(n));
});
test('server owns die; extras, malformed RNG, off-phase and stale moves cannot mutate state',()=>{
 const g=E.start(2);
 for(const a of [null,[],{},{type:'roll',dice:6},{type:'roll',die:5},{type:'move',horse:0},{type:'move',horse:'0'},{type:'pass'}])unchanged(g,()=>E.apply(g,a,()=>0.95));
 for(const u of [-1,1,NaN,Infinity,'0.1'])unchanged(g,()=>E.apply(g,{type:'roll'},()=>u));
 let calls=0;E.apply(g,{type:'roll'},()=>{calls++;return .99999;});assert.equal(calls,1);assert.equal(g.die,6);
 unchanged(g,()=>roll(g,2));unchanged(g,()=>E.apply(g,{type:'move',horse:0,die:3}));unchanged(g,()=>move(g,4));
 move(g,0);assert.equal(g.turn,0);unchanged(g,()=>move(g,0));assert.equal(g.lastRoll,6);
});
test('spawn on one/six, not on other numbers; no move passes even on six',()=>{
 for(const n of [1,2,3,4,5,6]){const g=E.start(2);roll(g,n);
 if(n===1||n===6){assert.equal(E.legal(g).length,4);move(g,3);assert.equal(g.horses[0][3],0);assert.equal(g.turn,n===6?0:1);}
 else{assert.equal(g.turn,1);assert.equal(g.phase,'roll');assert.match(g.message,/không có nước đi/);}}
 const g=E.start(2);g.horses[0]=[0,51,52,55];g.horses[1][0]=27; // opponent at relative 1, final lane piece may legally go 6
 g.horses[0][3]=56;roll(g,6);assert.equal(g.phase,'roll');assert.equal(g.turn,1);
});
test('opponent on starting tile captured; own horse blocks landing, any horse blocks jumping',()=>{
 const g=E.start(2);g.horses[1][2]=26;roll(g,1);move(g,0);assert.equal(g.horses[1][2],-1);
 g.turn=0;roll(g,6);assert.deepEqual(E.legal(g),[{type:'move',horse:0}]);unchanged(g,()=>move(g,1));
 const h=E.start(2);h.horses[0][0]=10;h.horses[1][0]=38; // global index12
 roll(h,3);assert.equal(h.turn,1);assert.equal(h.horses[0][0],10);
 h.turn=0;roll(h,2);move(h,0);assert.equal(h.horses[1][0],-1);assert.equal(h.horses[0][0],12);
});
test('stop at exact gate; home private and cannot jump; advance only on next rung die; 3–6 victory',()=>{
 const g=E.start(2);g.horses[0]=[48,51,53,54];roll(g,3);assert.equal(g.turn,1);g.turn=0;roll(g,2);
 move(g,0);assert.equal(g.horses[0][0],50);g.turn=0;roll(g,5);assert.ok(!E.legal(g).some(a=>a.horse===0)); // home blockage
 const f=E.start(2);f.horses[0]=[50,53,54,55];roll(f,6);assert.ok(!E.legal(f).some(a=>a.horse===0));move(f,3);assert.equal(f.horses[0][3],56);
 roll(f,5);move(f,2);f.turn=0;roll(f,4);move(f,1);f.turn=0;roll(f,3);move(f,0);
 assert.deepEqual(f.horses[0],[53,54,55,56]);assert.ok(f.ended);assert.equal(f.winner,0);assert.deepEqual(E.legal(f),[]);assert.equal(E.bot(f),null);unchanged(f,()=>roll(f,6));
 const z=E.start(2);z.horses[0][0]=52;z.horses[1][0]=53;roll(z,3);move(z,0);assert.equal(z.horses[0][0],53);assert.equal(z.horses[1][0],53);
});
test('seat mapping: opposite in a 2-seat game, cardinal quarters with 3–4',()=>{
 for(const n of [2,3,4]){const g=E.start(n);g.horses[0][0]=1;g.horses[1][0]=n===2?28:41;roll(g,1);move(g,0);assert.equal(g.horses[1][0],-1);}
});
test('seeded legal bot tournaments terminate, do not stack, keep four horses per seat',()=>{
 for(const n of [2,3,4])for(let seed=1;seed<=4;seed++){let x=seed;const random=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
 let g=E.start(n),t=0;while(!g.ended&&t++<20000){
 const a=E.bot(g);assert.ok(E.legal(g).some(v=>JSON.stringify(a)===JSON.stringify(v)));E.apply(g,a,random);
 const occupied=new Set();g.horses.forEach((row,s)=>{assert.equal(row.length,4);for(const p of row)if(p>=0){
 assert.ok(p<=56);const key=p<=50?'r'+(((n===2?s*2:s)*13+p)%52):s+':'+p;assert.ok(!occupied.has(key));occupied.add(key);}});
 if(t%127===0)g=JSON.parse(JSON.stringify(g));}
 assert.ok(g.ended,'table '+n+' seed '+seed);assert.deepEqual(g.horses[g.winner].slice().sort((a,b)=>a-b),[53,54,55,56]);}
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {Xiangqi} from '../worker/games/xiangqi.js';
const X=Xiangqi(),at=(x,y)=>y*9+x, move=(x,y,a,b)=>({type:'move',from:at(x,y),to:at(a,b)}), has=(g,m)=>X.legal(g).some(a=>a.from===m.from&&a.to===m.to);
function pos(parts,turn=0){const g=X.start(2);g.board.fill('.');for(const [x,y,p] of parts)g.board[at(x,y)]=p;g.turn=turn;g.history=[g.board.join('')+turn];return g;}
const kings=[[3,9,'K'],[4,0,'k']];
test('ordered side, portable browser factory, opening perft 1–3',()=>{
  assert.throws(()=>X.start(4));const g=X.start(2),copy=structuredClone(g);const embedded=Function('return ('+Xiangqi.toString()+')')()();assert.deepEqual(embedded.legal(g),X.legal(g));
  function perft(g,n){const ms=X.legal(g);if(n===1)return ms.length;let sum=0;for(const m of ms){const b=g.board.slice();b[m.to]=b[m.from];b[m.from]='.';sum+=perft({...g,board:b,turn:1-g.turn},n-1);}return sum;}
  assert.deepEqual([1,2,3].map(n=>perft(g,n)),[44,1920,79666]);assert.deepEqual(copy,g);
});
test('horse leg, elephant eye & river, palace, pawn direction',()=>{
 let g=pos([...kings,[3,5,'H'],[4,5,'P']]);assert(!has(g,move(3,5,5,6)));assert(has(g,move(3,5,2,3)));
 g=pos([...kings,[2,5,'E'],[1,6,'P']]);assert(!has(g,move(2,5,0,7)));assert(!has(g,move(2,5,4,3)));assert(has(g,move(2,5,4,7)));
 g=pos([...kings,[4,8,'A']]);assert(has(g,move(4,8,5,7)));assert(!has(g,move(3,9,2,9)));
 for(const s of [0,1]){const y=s?4:5,f=s?1:-1;g=pos([...kings,[0,y,s?'p':'P']],s);assert(has(g,move(0,y,0,y+f)));assert(!has(g,move(0,y,1,y)));g=pos([...kings,[0,y+f,s?'p':'P']],s);assert(has(g,move(0,y+f,1,y+f)));assert(!has(g,move(0,y+f,0,y)));}
});
test('cannon requires exactly one screen; cannot jump into an empty square',()=>{
 const base=[...kings,[0,6,'C'],[0,1,'r']];assert(!has(pos(base),move(0,6,0,1)));
 let g=pos([...base,[0,4,'P']]);assert(has(g,move(0,6,0,1)));assert(!has(g,move(0,6,0,3)));assert(has(g,move(0,6,0,5)));
 assert(!has(pos([...base,[0,4,'p'],[0,2,'p']]),move(0,6,0,1)));
});
test('flying generals, pinned blocker and horse check',()=>{
 let g=pos([[4,9,'K'],[4,0,'k'],[4,5,'R']]);assert(!has(g,move(4,5,3,5)));assert(has(g,move(4,5,4,4)));
 g=pos([...kings,[0,7,'R'],[2,7,'h']]);assert(!has(g,move(0,7,0,6)));assert(has(g,move(0,7,2,7)));
});
test('checkmate and stalemate both lose',()=>{
 let g=pos([[4,0,'k'],[3,9,'K'],[5,9,'R'],[0,2,'R']]);X.apply(g,move(0,2,0,1));assert(g.ended);assert.equal(g.winner,0);assert.equal(g.check,false);assert.equal(X.bot(g),null);
 g=pos([[4,0,'k'],[3,9,'K'],[5,9,'R'],[0,2,'R'],[0,1,'R']]);X.apply(g,move(0,2,4,2));assert(g.ended);assert(g.check);assert.equal(g.winner,0);
});
test('atomic validation, legal bot and threefold repetition',()=>{
 const g=X.start(2),copy=structuredClone(g);for(const a of [null,move(0,0,0,1),{type:'move',from:81,to:'72'},{type:'other',from:81,to:72}])assert.throws(()=>X.apply(g,a));assert.deepEqual(copy,g);
 for(let j=0;j<2;j++)for(const m of [move(1,9,2,7),move(1,0,2,2),move(2,7,1,9),move(2,2,1,0)])X.apply(g,m);
 assert(g.ended);assert.equal(g.winner,null);assert.match(g.message,/lặp/);
 const h=X.start(2);for(let i=0;i<120&&!h.ended;i++){const b=X.bot(h);assert(has(h,b));X.apply(h,b);}
});

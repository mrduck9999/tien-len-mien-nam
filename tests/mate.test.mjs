import assert from 'node:assert/strict';
import test from 'node:test';
import {Chess} from '../worker/games/chess.js';
import {Xiangqi} from '../worker/games/xiangqi.js';
import worker from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';

const C=Chess(),X=Xiangqi(),sq=s=>'abcdefgh'.indexOf(s[0])+8*(Number(s[1])-1);
const cm=(a,b)=>({from:sq(a),to:sq(b)}),xm=(a,b,c,d)=>({type:'move',from:a+9*b,to:c+9*d});
const chessPos=(parts,turn=0)=>{const g=C.start(2);g.board.fill('');for(const [s,p] of parts)g.board[sq(s)]=p;return Object.assign(g,{turn,castle:'',repeats:{}})};
const xiangqiPos=(parts,turn=0)=>{const g=X.start(2);g.board.fill('.');for(const [x,y,p] of parts)g.board[x+9*y]=p;return Object.assign(g,{turn,history:[g.board.join('')+turn]})};
test('chess real check, escape, mate, existing snapshots, stalemate and immutability',()=>{
 const g=C.start(2);assert.equal(C.status(g).kind,'');
 for(const a of [cm('e2','e4'),cm('e7','e5'),cm('d1','h5'),cm('b8','c6'),cm('h5','f7')])C.apply(g,a);
 assert.equal(C.status(g).kind,'check');assert.equal(C.status(g).checkedIndex,sq('e8'));C.apply(g,cm('e8','f7'));assert.equal(C.status(g).kind,'');
 const m=C.start(2);for(const a of [cm('f2','f3'),cm('e7','e5'),cm('g2','g4'),cm('d8','h4')])C.apply(m,a);
 assert.equal(m.result,'mate');assert.equal(m.winner,1);assert.equal(C.status(m).kind,'mate');assert.equal(C.status(m).checkedIndex,sq('e1'));const old=structuredClone(m);delete old.result;assert.deepEqual(C.status(old),C.status(m));assert.deepEqual(C.legal(m),[]);assert.throws(()=>C.apply(m,cm('a2','a3')));assert.equal(C.bot(m),null);
 const d=chessPos([['a8','k'],['c6','K'],['b5','Q']]);C.apply(d,cm('b5','b6'));assert.equal(d.result,'stalemate');assert.equal(C.status(d).kind,'draw');assert.equal(C.status(d).checkedIndex,-1);
});
test('xiangqi check vs mate vs blocked, escape, existing snapshots',()=>{
 let g=xiangqiPos([[4,0,'k'],[3,9,'K'],[0,2,'R']]);X.apply(g,xm(0,2,4,2));assert.equal(X.status(g).kind,'check');assert.equal(X.status(g).checkedIndex,4);X.apply(g,xm(4,0,5,0));assert.equal(X.status(g).kind,'');
 g=xiangqiPos([[4,0,'k'],[3,9,'K'],[5,9,'R'],[0,2,'R'],[0,1,'R']]);X.apply(g,xm(0,2,4,2));assert.equal(g.result,'mate');assert.equal(X.status(g).kind,'mate');assert.equal(g.winner,0);assert.deepEqual(X.legal(g),[]);assert.throws(()=>X.apply(g,xm(4,0,5,0)));assert.equal(X.bot(g),null);
 const prev=structuredClone(g);delete prev.result;assert.deepEqual(X.status(prev),X.status(g));
 g=xiangqiPos([[4,0,'k'],[3,9,'K'],[5,9,'R'],[0,2,'R']]);X.apply(g,xm(0,2,0,1));assert.equal(g.result,'blocked');assert.equal(X.status(g).kind,'blocked');assert.equal(X.status(g).checkedIndex,-1);assert.equal(g.winner,0);
});
test('both room players see persisted mate; no post-terminal movement; next game clears outcome',async()=>{
 for(const [id,game,fixture,moves] of [['chess',C,null,[cm('f2','f3'),cm('e7','e5'),cm('g2','g4'),cm('d8','h4')]],['xiangqi',X,xiangqiPos([[4,0,'k'],[3,9,'K'],[5,9,'R'],[0,2,'R'],[0,1,'R']]),[xm(0,2,4,2)]]]){
  const env={DB:db()};const call=async(op,b,t='',status=200)=>{const state=op==='state',r=await worker.fetch(new Request('http://local/board/api/'+id+'/'+op+(state?'?code='+b.code:''),{method:state?'GET':'POST',headers:{authorization:'Bearer '+t},...(!state?{body:JSON.stringify(b)}:{})}),env);assert.equal(r.status,status);return r.json()};
  const a=await call('create',{name:'A',capacity:2}),room={code:a.code},b=await call('join',{...room,name:'B'}),ts=[a.token,b.token];let v=await call('start',room,a.token);
  if(fixture){const k='board:'+id+':'+a.code,row=await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(k).first(),s=JSON.parse(row.state);s.g=fixture;await env.DB.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(s),k).run();v=await call('state',room,a.token)}
  for(const action of moves)v=await call('move',{...room,gameRev:v.gameRev,action},ts[v.g.turn]);assert.equal(v.g.result,'mate');
  for(const t of ts){const r=await call('state',room,t);assert.deepEqual(r.g,v.g);assert.equal(game.status(r.g).kind,'mate');await call('move',{...room,gameRev:r.gameRev,action:moves[0]},t,409);}
  const next=await call('start',room,a.token);assert.equal(next.g.ended,false);assert.equal(game.status(next.g).kind,'');
 }
});

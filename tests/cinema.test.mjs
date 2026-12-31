import assert from 'node:assert/strict';
import test from 'node:test';
import worker,{Engine} from '../worker/index.js';
import {db} from '../scripts/local-db.mjs';
const E=Engine(),pairs=[0,1,4,5,8,9],quad=[0,1,2,3],four=[0,1,4,5,8,9,12,13];
test('cinema atomically freezes human, bot and rematch timelines; no duplicate points or deadline drift',async()=>{
 const clock=Date.now;let now=clock();Date.now=()=>now;
 try{
  for(const [combo,prev,kind,ms] of [[pairs,[50],'three-pairs',9100],[quad,[50],'quad',3400],[four,[48,50],'other-pairs',3400]])for(const bot of [false,true])for(const timeout of [0,10])for(const extra of [false,true]){
   const env={DB:db()},code='QATEST',players=[{name:'A',token:'a',bot:false},{name:'B',token:bot?undefined:'b',bot},{name:'C',token:'c',bot:false}];
   const hand0=[...combo,44],g=E.start(players.map(({name,bot})=>({name,bot})));
   Object.assign(g,{hands:[hand0,[46,47],[41,42]],table:prev,last:1,turn:0,first:false,winner:null,firstWinner:null,instantWin:null,placements:[null,null,null],rankPoints:[0,0,0],chopPoints:[0,0,0],scoreHistory:[],passed:[],seq:0,chop:null,history:[]});
   // Seat B is next; if previously passed it receives a 15-second restricted extra turn.
   g.passed=extra?[1]:[];
   const s={code,players,g,timeoutSeconds:timeout,rules:g.rules,deadline:timeout?now+timeout*1000:null,gameRev:1,closedSlots:1,chat:[]};
   await env.DB.prepare('INSERT INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind(code,JSON.stringify(s),now).run();
   const call=async(path,token,body)=>{const r=await worker.fetch(new Request('https://t/api/'+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token},...(body?{body:JSON.stringify(body)}:{})}),env);return {status:r.status,body:await r.json()}};
   const move=await call('move','a',{code,cards:combo,gameRev:1});assert.equal(move.status,200);const v=move.body,c=v.game.chop;
   assert.equal(c.kind,kind);assert.equal(c.cinemaEnd-now,ms);assert.equal(v.game.turn,1);assert.equal(v.game.extraTurn,extra);assert.equal(v.gameRev,2);
   const seconds=extra?15:timeout;assert.equal(v.deadline,!bot&&seconds?c.cinemaEnd+seconds*1000:null);
   const score=v.game.chopPoints.slice();let state=await call('state?code='+code,'a');assert.deepEqual(state.body.game.chopPoints,score);
   now=c.cinemaEnd-1;for(const token of ['a','c',...(bot?[]:['b'])]){state=await call('state?code='+code,token);assert.equal(state.body.gameRev,2);assert.equal(state.body.game.chop.cinemaEnd,c.cinemaEnd);assert.deepEqual(state.body.game.chopPoints,score);}
   assert.equal((await call('move',bot?'a':'b',{code,cards:[],pass:true,gameRev:2})).status,400);
   assert.equal((await call('start','a',{code})).status,400);
   now=c.cinemaEnd;
   if(bot){state=await call('state?code='+code,'a');assert.equal(state.body.gameRev,2);now+=799;assert.equal((await call('state?code='+code,'a')).body.gameRev,2);now++;assert.equal((await call('state?code='+code,'a')).body.gameRev,3);}
   else{state=await call('move','b',{code,cards:[],pass:true,gameRev:2});assert.equal(state.status,200);assert.equal(state.body.gameRev,3);assert.deepEqual(state.body.game.chopPoints,score);}
   now+=10000;
  }
 }finally{Date.now=clock}
});

import assert from 'node:assert/strict';
import worker,{Engine,view} from '../worker/index.js';
import {db} from './local-db.mjs';
import {ordinaryDeck,withDeck} from './test-deal.mjs';
const E=Engine();
// Simulate waiting through cinematic windows in long-running game scenarios.
let virtualNow=Date.now();Date.now=()=>virtualNow;
const afterCinema=g=>Math.max(virtualNow,g?.chop?.cinemaEnd||0);
// Existing regression scenarios exercise ordinary play, while instant-win.test.mjs uses exact auto-win deals.
const startOrdinary=(...args)=>withDeck(ordinaryDeck(),()=>E.start(...args));
let count=0;
function a(v,msg){assert.ok(v,msg);count++}
const mk=(r,s=0)=>r*4+s;
a(E.classify([0,4,8]).type==='straight','straight');
a(!E.classify([40,44,48]),'no 2 straight');
a(E.classify([0,1,4,5,8,9]).type==='pairs','pair sequence');
a(E.beats(E.classify([0,1,2,3]),E.classify([51])),'quad chop single 2');
a(E.beats(E.classify([0,1,2,3]),E.classify([50,51])),'quad chops pair 2 under updated rules');
for(let k=0;k<100;k++){
 let g=startOrdinary(['A','B','C','D'].map(name=>({name})));
 a(new Set(g.hands.flat()).size===52,'unique deal');a(g.hands[g.turn].includes(0),'3 spade');
 let n=0;while(g.winner===null&&n++<1000){let i=g.turn,c=E.suggest(g,i);E.move(g,i,c||[],!c);}
 a(g.winner!==null&&g.hands[g.winner].length===0,'completed simulated game');
}
const env={DB:db()};
async function canOrdinaryStart(code,token){const row=await env.DB.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first();if(!row)return false;const s=JSON.parse(row.state);return s.players[0]?.token===token&&s.players.length>=2&&s.players.length+(s.closedSlots||0)===4&&(!s.g||s.g.winner!==null)}
async function call(path,body,token){
 const headers={};if(token)headers.authorization='Bearer '+token;if(body)headers['content-type']='application/json';
 const run=()=>worker.fetch(new Request('https://local.test/api/'+path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})}),env);
 // Unauthorized start calls do not reach the shuffler; the existing test cases still exercise validation.
 let r=path==='start'&&body?.code&&await canOrdinaryStart(body.code,token)?await withDeck(ordinaryDeck(),run):await run();return {status:r.status,body:await r.json()};
}
let p=[],r=await call('create',{name:'A'});a(r.status===200,'create');p.push(r.body.token);let code=r.body.code;
for(let i=1;i<4;i++){r=await call('join',{code,name:String.fromCharCode(65+i)});a(r.status===200,'join');p.push(r.body.token);}
a((await call('join',{code,name:'Extra'})).status===400,'room full');
a((await call('start',{code},p[1])).status===400,'host only');
r=await call('start',{code},p[0]);a(r.status===200,'start');
let seats=await Promise.all(p.map(t=>call('state?code='+code,null,t)));
a(seats.every((x,i)=>x.status===200&&x.body.game.hands[i].length===13&&x.body.game.hands.filter((_,j)=>j!==i).every(h=>h.length===0)),'hidden hands');
a(new Set(seats.flatMap((x,i)=>x.body.game.hands[i])).size===52,'52 distinct cards');
a((await call('state?code='+code,null,'bad')).status===403,'reject invalid seat');
let g=seats[0].body.game, rev=seats[0].body.rev;
a((await call('move',{code,rev,cards:[0],pass:false},p[(g.turn+1)%4])).status===400,'reject wrong turn');
a((await call('move',{code,rev:rev-1,cards:[0],pass:false},p[g.turn])).status===400,'reject stale revision');
let step=0;while(g.winner===null&&step++<1000){
 virtualNow=afterCinema(g);let i=g.turn, s=(await call('state?code='+code,null,p[i])).body;
 let cards=E.suggest(s.game,i); let m=await call('move',{code,rev:s.rev,cards:cards||[],pass:!cards},p[i]);
 a(m.status===200,'valid online move: '+JSON.stringify(m.body));g=m.body.game;
}
virtualNow=afterCinema(g);a(g.winner!==null,'multiplayer match completes');a((await call('start',{code},p[0])).status===200,'rematch');
let next=(await call('state?code='+code,null,p[0])).body.game;a(next.turn===g.winner&&next.round===2,'winner leads rematch');
let html=await worker.fetch(new Request('https://local.test/'),env);a(html.status===200&&(await html.text()).includes('Tạo phòng'),'web entry');
console.log(count+' checks passed, '+step+' four-seat API moves');
const origNow=Date.now;let fake=origNow();Date.now=()=>fake;
try{
 let bad=await call('create',{name:'x',timeoutSeconds:3});a(bad.status===400,'reject invalid timeout');
 let s=await call('create',{name:'Clock A',timeoutSeconds:10}), c=s.body.code, tokens=[s.body.token];
 for(let i=1;i<4;i++)tokens.push((await call('join',{code:c,name:'Clock '+i})).body.token);
 let x=await call('start',{code:c},tokens[0]);a(x.status===200&&x.body.deadline===fake+10000&&x.body.timeoutSeconds===10,'room timer initial');
 const before=x.body.gameRev;
 let chat=await call('chat',{code:c,text:'Xin chào <script>alert(1)</script>'},tokens[1]);a(chat.status===200&&chat.body.gameRev===before,'chat does not change game revision');
 const chatViews=await Promise.all(tokens.map(t=>call('state?code='+c,null,t)));
 a(chatViews.every(z=>z.body.chat.length===1&&z.body.chat[0].text.includes('Xin chào')),'room-only chat synchronized');
 a((await call('chat',{code:c,text:'x'},'invalid')).status===400,'reject unauthorized chat');
 a((await call('chat',{code:c,text:'spam'},tokens[1])).status===400,'rate limit');
 let outsider=await call('create',{name:'Outsider',timeoutSeconds:0});a(outsider.body.chat.length===0,'separate room chat');
 fake+=10001;const v=await call('state?code='+c,null,tokens[0]);a(v.body.gameRev===before+1&&v.body.game.table.length===1&&v.body.game.table[0]===0&&v.body.game.history.at(-1).auto===true,'auto 3 spades on expired opening');
 let rev=v.body.gameRev;const current=v.body.game.turn;fake+=10001;let y=await call('state?code='+c,null,tokens[2]);a(y.body.gameRev===rev+1&&y.body.game.history.at(-1).auto&&y.body.game.history.at(-1).pass,'auto pass on expired following turn');
 a(y.body.game.turn!==current&&y.body.deadline===fake+10000,'advance deadline');
 // chat after selected game revision, explicit valid move still succeeds
 let z=await call('state?code='+c,null,tokens[y.body.game.turn]);let gr=z.body.gameRev;
 await call('chat',{code:c,text:'tiếp tục'},tokens[1]);
 let suggestion=E.suggest(z.body.game,z.body.you);
 let mv=await call('move',{code:c,gameRev:gr,cards:suggestion||[],pass:!suggestion},tokens[z.body.you]);a(mv.status===200,'chat does not invalidate selected move');
 // Simulate chop on precise deterministic hands; same engine as server.
 let q={players:[{name:'Q'},{name:'A'},{name:'B'},{name:'C'}],hands:[[0,1,2,3,5],[9],[10],[11]],turn:0,first:false,table:[51],last:1,passed:[],winner:null,history:[],round:1,seq:0};
 E.move(q,0,[0,1,2,3]);a(q.chop.text==='Tứ quý chặt heo!'&&q.chop.i===0,'quad event');
 let pp={players:q.players,hands:[[0,1,4,5,8,9,16],[9],[10],[11]],turn:0,first:false,table:[50],last:1,passed:[],winner:null,history:[],round:2,seq:0};
 E.move(pp,0,[0,1,4,5,8,9]);a(pp.chop.text==='3 đôi thông chặt heo!'&&pp.chop.round===2,'three pairs event');
 let normal={players:q.players,hands:[[4,7],[9],[10],[11]],turn:0,first:false,table:[0],last:1,passed:[],winner:null,history:[],round:1,seq:0};E.move(normal,0,[4]);a(!normal.chop,'no effect on ordinary move');
 console.log('Total '+count+' checks passed including timeout, room chat, and chop');
}finally{Date.now=origNow}
// Variable seat counts and bot/closed room options
for(const n of [2,3,4])for(let k=0;k<60;k++){
 const g=startOrdinary(Array.from({length:n},(_,i)=>({name:'Player '+i})));
 a(g.hands.length===n&&g.hands.every(h=>h.length===13),'13/correct number of hands');
 a(new Set(g.hands.flat()).size===n*13,'no duplicated cards');
 a(g.hands[g.turn].includes(g.firstCard),'lowest dealt card begins');
 let steps=0;while(g.winner===null&&steps++<1000){let i=g.turn,x=E.suggest(g,i);a(i>=0&&i<n,'valid seat progression');E.move(g,i,x||[],!x);}
 a(g.winner!==null,'variable player match completes');
}
let s3=await call('create',{name:'Host',timeoutSeconds:0}), c3=s3.body.code,t3=s3.body.token;
const slot=(action,index)=>call('slots',{code:c3,action,index},t3);
let human=(await call('join',{code:c3,name:'Human 2'})).body;
a((await call('slots',{code:c3,action:'addBot'},human.token)).status===400,'only host may manage seats');
a((await call('start',{code:c3},t3)).status===400,'open seats must be closed or filled');
let b3=await slot('addBot');a(b3.status===200&&b3.body.players.length===3&&b3.body.players[2].bot,'add bot');
let rm=await slot('removeBot',2);a(rm.status===200&&rm.body.players.length===2,'remove bot');
let cl=await slot('close');a(cl.body.closedSlots===1&&cl.body.openSlots===1,'close slot');cl=await slot('close');a(cl.body.canStart&&cl.body.closedSlots===2&&cl.body.openSlots===0,'two-human readiness');
a((await call('join',{code:c3,name:'No room'})).status===400,'cannot join closed seat');
let op=await slot('open');a(op.body.openSlots===1&&!op.body.canStart,'reopen seat');
let b3again=await slot('addBot');a(b3again.body.canStart&&b3again.body.players.length===3&&b3again.body.closedSlots===1,'three-player mixed room');
let st3=await call('start',{code:c3},t3);a(st3.status===200&&st3.body.game.players.length===3,'mixed three-player start');
a((await call('slots',{code:c3,action:'open'},t3)).status===400,'no seat edits during match');
let now3=Date.now;let fake3=now3();Date.now=()=>fake3;
try{let last=(await call('state?code='+c3,null,t3)).body;let moves=0,botMoves=0;
 while(last.game.winner===null&&moves++<1000){
  fake3=Math.max(fake3,last.game.chop?.cinemaEnd||0);
  const i=last.game.turn;
  if(last.players[i].bot){let priorRev=last.gameRev;fake3+=1000;last=(await call('state?code='+c3,null,t3)).body;a(last.gameRev===priorRev+1,'bot progressed on authorized poll with timeout disabled');botMoves++;}
  else{let token=i===0?t3:human.token,q=(await call('state?code='+c3,null,token)).body;const cards=E.suggest(q.game,i);let m=await call('move',{code:c3,gameRev:q.gameRev,cards:cards||[],pass:!cards},token);a(m.status===200,'mixed room human move');last=m.body;}
 }
 a(last.game.winner!==null&&botMoves>0,'mixed room ends with bot turns');
}finally{Date.now=now3}
let s2=await call('create',{name:'Host 2',timeoutSeconds:0}),c2=s2.body.code,t2=s2.body.token;
let t2b=(await call('join',{code:c2,name:'Friend 2'})).body.token;
for(let i=0;i<2;i++)a((await call('slots',{code:c2,action:'close'},t2)).status===200,'close for 2');
let r2=await call('start',{code:c2},t2);a(r2.status===200&&r2.body.game.players.length===2,'two humans start');
let p2=(await call('state?code='+c2,null,t2b)).body;a(p2.game.hands[1].length===13&&p2.game.hands[0].length===0,'two human private hands');
let s4=await call('create',{name:'Host 4',timeoutSeconds:0}),c4=s4.body.code,t4=s4.body.token;
for(let i=0;i<3;i++)a((await call('slots',{code:c4,action:'addBot'},t4)).status===200,'fill with bot');
let r4=await call('start',{code:c4},t4);a(r4.status===200&&r4.body.game.players.filter(p=>p.bot).length===3,'four seat room with three online bots');
console.log('Total '+count+' checks passed with variable seats and online bots');
function fixture(hands,table=[],last=-1,turn=0,rules={black:1,red:2}){let n=hands.length;return {players:hands.map((_,i)=>({name:'Seat '+i})),hands,turn,first:false,firstCard:0,table,last,passed:[],winner:null,firstWinner:null,history:[],round:1,seq:0,chop:null,rules,placements:Array(n).fill(null),baseScores:Array(n).fill(0),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0)}}
let resetG=fixture([[0,8],[4,12],[5,16],[6,20]]);
E.move(resetG,0,[8]);E.move(resetG,1,[],true);E.move(resetG,2,[],true);E.move(resetG,3,[],true);
a(resetG.turn===0&&resetG.table.length===0&&resetG.last===-1&&resetG.passed.length===0,'all passes reset to leader');
E.move(resetG,0,[0]);a(resetG.firstWinner===0&&resetG.winner===null&&resetG.placements[0].rank===1,'first finisher does not end game');
// First finisher is no longer eligible to move, and remaining responders may pass to new lead.
E.move(resetG,1,[],true);E.move(resetG,2,[],true);E.move(resetG,3,[],true);a(resetG.turn===1&&resetG.table.length===0,'hưởng sái to next active after finished leader');
let w=fixture([[0],[4],[8],[...Array(13)].map((_,i)=>20+i)]);
E.move(w,0,[0]);a(w.placements[0].rank===1&&w.rankPoints[0]===4&&w.placements[3].white&&w.placements[3].rank===4&&w.rankPoints[3]===-4&&w.winner===null,'white removed on first finish but 2/3 continue');
E.move(w,1,[4]);a(w.placements[1].rank===2&&w.rankPoints[1]===1&&w.placements[2].rank===3&&w.rankPoints[2]===-1&&w.winner===0,'finish remaining rank');
a(w.hands[3].length===13,'white player never plays');
let ordinary=fixture([[0],[4],[8],[12]]);E.move(ordinary,0,[0]);E.move(ordinary,1,[4]);E.move(ordinary,2,[8]);a(ordinary.winner===0&&ordinary.placements.map(p=>p.rank).join(',')==='1,2,3,4'&&ordinary.rankPoints.join(',')==='2,1,-1,-2','four ordinary rankings');
let multiwhite=fixture([[0],[4],Array.from({length:13},(_,i)=>8+i),Array.from({length:13},(_,i)=>24+i)]);E.move(multiwhite,0,[0]);a(multiwhite.winner===0&&multiwhite.placements[2].white&&multiwhite.placements[3].white&&multiwhite.rankPoints.join(',')==='8,0,-4,-4','multiple tied white-outs');
let quad=fixture([[0,1,2,3,8],[20],[21],[22]],[48],1,0,{black:3,red:7});
E.move(quad,0,[0,1,2,3]);a(quad.chopPoints.join(',')==='3,-3,0,0'&&quad.chop.points===3,'black heo chop credit/debit');
let pairs=fixture([[0,1,4,5,8,9,16],[20],[21],[22]],[51],1,0,{black:3,red:7});
E.move(pairs,0,[0,1,4,5,8,9]);a(pairs.chopPoints.join(',')==='6,-6,0,0'&&pairs.chop.text==='3 đôi thông chặt heo!','red heo chop');
let four=fixture([[0,1,4,5,8,9,12,13,20],[21],[22],[23]],[48,51],1,0,{black:3,red:7});
E.move(four,0,[0,1,4,5,8,9,12,13]);a(four.chopPoints.join(',')==='9,-9,0,0','mixed pair heo sum');
let carry=startOrdinary(ordinary.players,ordinary.winner,E.totals(ordinary),{black:3,red:7});a(E.totals(carry).join(',')==='2,1,-1,-2'&&E.deltas(carry).every(n=>n===0),'points carry to next round');
// Test exact API rule values and prevent nonstandard JSON.
let sr=await call('create',{name:'Score host',timeoutSeconds:0,blackPoints:3,redPoints:7});a(sr.status===200&&sr.body.rules.black===3&&sr.body.rules.red===6,'configured scoring rules');
let rc=sr.body.code,rt=sr.body.token;let jf=await call('join',{code:rc,name:'Score guest'});a(jf.body.rules.black===3&&jf.body.rules.red===6,'guest sees host options');
a((await call('create',{name:'bad',blackPoints:-1,redPoints:7})).status===400,'reject negative chop setting');
a((await call('create',{name:'bad',blackPoints:101})).status===400,'reject excessive chop setting');
a((await call('create',{name:'fixed red',blackPoints:1,redPoints:101})).body.rules.red===2,'red points fixed at twice B, ignores obsolete redPoints');
await call('slots',{code:rc,action:'close'},rt);await call('slots',{code:rc,action:'close'},rt);let rg=await call('start',{code:rc},rt);a(rg.body.game.rules.black===3&&rg.body.game.rules.red===6,'round rule snapshot');let g2=rg.body.game,act=0;
while(g2.winner===null&&act++<1000){virtualNow=afterCinema(g2);let t=g2.turn===0?rt:jf.body.token,b=(await call('state?code='+rc,null,t)).body;let cards=E.suggest(b.game,b.you);let mv=await call('move',{code:rc,gameRev:b.gameRev,cards:cards||[],pass:!cards},t);a(mv.status===200,'ranked online move');g2=mv.body.game;}
virtualNow=afterCinema(g2);a(g2.winner!==null&&g2.placements.every(Boolean),'two seat cumulative ranked');let rr=(await call('start',{code:rc},rt)).body.game;a(rr.scores.join(',')===g2.scores.join(',')&&rr.roundPoints.every(n=>n===0),'live scores carry exact');
console.log('Total '+count+' checks passed including trick reset, four ranks, whites and configured chop points');
let history=[],base=[0,0,0,0],expected=[0,0,0,0],previous=null;
for(let j=1;j<=6;j++){
 let h=fixture([[0],[4],[8],[12]],[], -1,0,{black:2,red:4});h.round=j;h.baseScores=base.slice();h.scoreHistory=history.slice();
 E.move(h,0,[0]);E.move(h,1,[4]);E.move(h,2,[8]);
 a(h.scoreHistory.length===j&&h.scoreHistory.at(-1).round===j,'ledger adds completed round exactly once');
 const rec=h.scoreHistory.at(-1);a(rec.points.join(',')==='4,2,-2,-4','ledger exact per round');
 expected=expected.map((n,i)=>n+rec.points[i]);base=E.totals(h);a(base.join(',')===expected.join(','),'ledger cumulative equals sum');history=h.scoreHistory;previous=h;
}
let nextLedger=startOrdinary(previous.players,previous.winner,E.totals(previous),previous.rules,previous.scoreHistory);
nextLedger.round=7;a(nextLedger.scoreHistory.length===6&&E.totals(nextLedger).join(',')==='24,12,-12,-24','ledger persists after rematch');
console.log('Total '+count+' checks passed including multi-round ledger');

// Room-level opponent-count visibility: server—not UI only—redacts counts.
const verifyCounts=(res,show,desc)=>{
 const v=res.body;
 a(res.status===200&&v.rules.showOpponentCounts===show&&v.game.rules.showOpponentCounts===show,desc+' rule');
 a(v.game.counts[v.you]===v.game.hands[v.you].length,desc+' own count');
 a(v.game.hands.every((h,j)=>j===v.you||h.length===0),desc+' private hands');
 a(v.game.counts.every((n,j)=>j===v.you||(show?Number.isInteger(n)&&n>=0&&n<=13:n===null)),desc+' opponent counts');
};
for(const n of [2,3,4])for(const show of [true,false]){
 const host=await call('create',{name:'Count host',timeoutSeconds:0,showOpponentCounts:show,blackPoints:3,redPoints:7});
 const c=host.body.code,ts=[host.body.token];a(host.status===200&&host.body.rules.showOpponentCounts===show,'count setting on create');
 for(let j=1;j<n;j++){const guest=await call('join',{code:c,name:'Count guest '+j,showOpponentCounts:!show});a(guest.status===200&&guest.body.rules.showOpponentCounts===show,'guest cannot override owner rule');ts.push(guest.body.token)}
 for(let j=n;j<4;j++)await call('slots',{code:c,action:'close'},ts[0]);
 const started=await call('start',{code:c,showOpponentCounts:!show},ts[0]);verifyCounts(started,show,'start');
 const read=async()=>Promise.all(ts.map(t=>call('state?code='+c,null,t)));let all=await read();
 all.forEach(v=>verifyCounts(v,show,'initial each seat'));a(all.every(v=>v.body.game.counts[v.body.you]===13),'own initial 13');
 let moves=0;
 while(all[0].body.game.winner===null&&moves++<1000){
  virtualNow=afterCinema(all[0].body.game);
  const i=all[0].body.game.turn,v=all[i].body,hand=v.game.hands[i],cards=E.suggest(v.game,i);
  const m=await call('move',{code:c,gameRev:v.gameRev,cards:cards||[],pass:!cards,showOpponentCounts:!show},ts[i]);verifyCounts(m,show,'move');a(m.body.game.counts[i]===hand.length-(cards?.length||0),'own count updated');
  all=await read();all.forEach(v=>verifyCounts(v,show,'poll each seat'));
  if(show)a(all.every(v=>v.body.game.counts.every((x,j)=>x===all[j].body.game.hands[j].length)),'visible exact per seat');
 }
 a(all[0].body.game.winner!==null&&all[0].body.game.scoreHistory.length===1,'count option preserves complete scoring');
 virtualNow=afterCinema(all[0].body.game);const rematch=await call('start',{code:c,showOpponentCounts:!show},ts[0]);verifyCounts(rematch,show,'rematch');a(rematch.body.game.round===2,'rule persists across rounds');
 all=await read();all.forEach(v=>verifyCounts(v,show,'rematch poll'));
}
for(const bad of [null,'false',0,1,[],{}])a((await call('create',{name:'Bad option',showOpponentCounts:bad})).status===400,'reject nonboolean count setting');
const legacyGame=startOrdinary([{name:'Old A'},{name:'Old B'}]);const legacyState={code:'OLD222',players:[{name:'Old A',token:'legacy-a'},{name:'Old B',token:'legacy-b'}],g:legacyGame,rules:{black:1,red:2}};
const legacyView=view(legacyState,'legacy-a',0);a(legacyView.rules.showOpponentCounts===true&&legacyView.game.counts.every(n=>n===13),'legacy saved room defaults visible');
const defaultRoom=await call('create',{name:'Default count'});a(defaultRoom.body.rules.showOpponentCounts===true,'omitted option defaults visible');
const noCountBot=await call('create',{name:'Bot count host',timeoutSeconds:0,showOpponentCounts:false});
const bc=noCountBot.body.code,bt=noCountBot.body.token;
for(let i=0;i<3;i++)await call('slots',{code:bc,action:'addBot'},bt);
verifyCounts(await call('start',{code:bc},bt),false,'hidden bot table');
const originalClock=Date.now;let bcTime=originalClock();Date.now=()=>bcTime;
try{
 let info=await call('state?code='+bc,null,bt),n=0,botCount=0;
 while(info.body.game.winner===null&&n++<1000){
  bcTime=Math.max(bcTime,info.body.game.chop?.cinemaEnd||0);
  if(info.body.game.turn===0){const v=info.body,x=E.suggest(v.game,0);info=await call('move',{code:bc,gameRev:v.gameRev,cards:x||[],pass:!x},bt)}
  else{bcTime+=1000;info=await call('state?code='+bc,null,bt);botCount++;}
  verifyCounts(info,false,'hidden bot progress');
 }
 a(botCount>0&&info.body.game.winner!==null,'hidden counts bot round completes');
}finally{Date.now=originalClock}
console.log('Total '+count+' checks passed including server-side opponent count visibility');

// Cooperative solo AI: deterministic scenarios plus full-game invariants.
// Use only bot-owned card identities and public information; do not change deal.
function team(hands,table=[],last=-1,turn=1){const g=fixture(hands,table,last,turn);g.players.forEach((p,i)=>p.bot=i!==0);return g}
const pick=(g,i=g.turn)=>E.suggest(g,i,true);
const isChop=(cards)=>['quad','pairs'].includes(E.classify(cards)?.type);
let cq=team([[12,16,20,24],[0,1,2,3,51],[8,9,10],[28,32]],[48],0);
a(isChop(pick(cq)),'solo priority: quad rather than higher ordinary 2');
let qcards=pick(cq);E.move(cq,1,qcards);a(cq.chop.victim===0&&cq.chop.i===1&&cq.chopPoints[0]===-1,'actual legal human chop score');
let cp=team([[12,16,20,24],[0,1,4,5,8,9,50],[28,29],[32,33]],[49],0);
a(E.classify(pick(cp)).type==='pairs','solo priority: three pairs over higher 2');
let dp=team([[16,20,24,28],[0,1,4,5,8,9,12,13,49],[32,33],[36,37]],[48,51],0);
a(E.classify(pick(dp)).n===8,'solo priority: four pairs chop pair 2');
let ally=team([[16,20,24,28],[0,1,2,3,51],[8,9,10],[32,33]],[48],3);
a(pick(ally)===null,'do not chop ally 2');
let relay=team([[16,20,24,28],[4,12,20+1],[8],[32,33]],[0],0);
a(pick(relay)===null,'yield to later teammate with finishing reply');
let lead=team([[51],[4,5,20],[8,12],[16,24]]);
a(E.classify(pick(lead)).type==='pair','avoid handing single-card human a chance to finish');
let block=team([[45],[4,40,48],[8,12],[16,24]],[0],0);
a(pick(block)?.[0]===48,'raise to guaranteed blocker rather than lowest reply');
let overtake=team([[51],[4,48],[8,12],[16,24]],[0],3);
a(pick(overtake)?.[0]===48,'overtake teammate when human may finish and no better teammate block');
let safeAlly=team([[45],[4,48],[8,12,49,50,51],[16,24]],[47],3);
a(pick(safeAlly)===null,'preserve stronger ally lead');
let twoHumans=team([[12,16,20,24],[0,1,2,3,51],[8,9,10],[28,32]],[48],0);
twoHumans.players[3].bot=false;
a(JSON.stringify(pick(twoHumans))===JSON.stringify(E.suggest(twoHumans,1)),'mixed room retains existing bot policy');
let small=team([[12,16],[0,1,2,3,51],[8,9]],[48],0);
a(JSON.stringify(pick(small))===JSON.stringify(E.suggest(small,1)),'smaller room retains existing bot policy');
let finished=team([[],[0,1,2,3,51],[8,9],[28,32]],[48],3);finished.placements[0]={rank:1};
a(JSON.stringify(pick(finished))===JSON.stringify(E.suggest(finished,1)),'normal policy resumes after human finishes');
let privateG=team([[45],[4,40,48],[8,12],[16,24]],[0],0);
privateG.hands[0]=new Proxy(privateG.hands[0],{get(t,p){if(p==='length')return t.length;throw Error('Human card identity accessed')}});
a(pick(privateG)?.[0]===48,'solo AI never reads human card identity');
let hintG=team([[16,20,24,28],[0,1,2,3,51],[8,9,10],[32,33]],[48],3);
a(E.classify(E.suggest(hintG,1,false))?.type==='quad'&&pick(hintG)===null,'human hint still uses original strategy');
let soloWins=0,teamWins=0;
for(let k=0;k<250;k++){
 const g=startOrdinary([{name:'Human'},{name:'Bot 1',bot:true},{name:'Bot 2',bot:true},{name:'Bot 3',bot:true}]);
 const initial=g.hands.map(h=>new Set(h));
 let steps=0;
 while(g.winner===null&&steps++<300){
  const idx=g.turn,snapshot=JSON.stringify(g),cards=E.suggest(g,idx,idx!==0);
  a(snapshot===JSON.stringify(g),'AI decision does not mutate state');
  a(!cards?g.table.length>0:cards.every(c=>initial[idx].has(c)&&g.hands[idx].includes(c))&&E.canPlay(g,idx,cards),'only legal own dealt cards or valid pass');
  E.move(g,idx,cards||[],!cards);
 }
 a(g.winner!==null&&g.placements.every(Boolean)&&g.scoreHistory.length===1,'cooperative game completes with ledger');
 a(E.deltas(g).reduce((a,b)=>a+b,0)===0,'solo round scores balance to zero');
 if(g.winner===0)soloWins++;else teamWins++;
}
console.log('Total '+count+' checks passed; 250 solo simulations: human first '+soloWins+', team first '+teamWins);

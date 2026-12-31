import {Engine} from './engine.js';
const E=Engine();
const noCache={'content-type':'application/json;charset=utf-8','cache-control':'no-store'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:noCache});
function cleanName(s){return String(s||'Người chơi').trim().slice(0,24)||'Người chơi'}
function token(){return crypto.randomUUID()+crypto.randomUUID()}
function code(){const a=new Uint8Array(6);crypto.getRandomValues(a);return [...a].map(x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('')}
function seat(state,t){return typeof t==='string'&&t.length>0?state.players.findIndex(p=>!p.bot&&p.token===t):-1}
function closed(s){return Math.max(0,Math.min(4-s.players.length,s.closedSlots||0))}
function openSlots(s){return 4-s.players.length-closed(s)}
function canStart(s){return s.players.length>=2&&openSlots(s)===0}
function playerView(p){return {name:p.name,bot:!!p.bot}}
function normalizeHost(s){if(!s.players.some(p=>!p.bot)){s.players=[];return;}const h=s.players.findIndex(p=>!p.bot);if(h>0){const p=s.players.splice(h,1)[0];s.players.unshift(p)}}
function botTurn(s){return !!(s.g&&s.g.winner===null&&s.players[s.g.turn]?.bot)}

function chopValue(raw,defaultValue){if(raw===undefined||raw===null||raw==='')return defaultValue;const n=Number(raw);if(!Number.isInteger(n)||n<0||n>100)throw Error('Điểm chặt heo phải là số nguyên 0–100.');return n;}
function options(raw={}){const black=chopValue(raw.black??raw.blackPoints,1);return {black,red:black*2,rot:countVisibility(raw.rot),stackChops:countVisibility(raw.stackChops),pairTwoChop:raw.pairTwoChop===undefined?false:countVisibility(raw.pairTwoChop),showOpponentCounts:countVisibility(raw.showOpponentCounts)};}
function countVisibility(raw){if(raw===undefined)return true;if(typeof raw!=='boolean')throw Error('Tùy chọn hiện số lá đối phương không hợp lệ.');return raw;}
function seconds(raw){if(raw===undefined||raw===null||raw==='')return 30;const n=Number(raw);if(!Number.isInteger(n)||(n!==0&&(n<10||n>180)))throw Error('Thời gian phải là 10–180 giây hoặc 0 (không giới hạn).');return n;}
// The authoritative event is persisted in the same CAS write as played cards and score.
function cinemaEnd(s){return s.g?.chop?.round===s.g?.round?(s.g?.chop?.cinemaEnd||0):0;}
function cinemaActive(s,now=Date.now()){return cinemaEnd(s)>now;}
function turnSeconds(s){return s.g&&E.isExtra(s.g)?15:(s.timeoutSeconds||0);}
function setDeadline(s,now=Date.now()){const base=Math.max(now,cinemaEnd(s)),seconds=turnSeconds(s);s.botDueAt=botTurn(s)?base+800:null;s.deadline=s.g&&s.g.winner===null&&!botTurn(s)&&seconds>0?base+seconds*1000:null;}
function expired(s,now=Date.now()){return !!(!cinemaActive(s,now)&&s.g&&s.g.winner===null&&(botTurn(s)?(!s.botDueAt||now>=s.botDueAt):(turnSeconds(s)>0&&s.deadline&&now>=s.deadline)))}
function timeoutMove(s,now=Date.now()){
 if(!expired(s,now))return false;const g=s.g,i=g.turn;
 if(botTurn(s)){const a=E.suggest(g,i,true);E.move(g,i,a||[],!a,false);}
 else if(E.isExtra(g,i)||g.table.length)E.move(g,i,[],true,true);
 else E.move(g,i,g.first?[g.firstCard??0]:[g.hands[i][0]],false,true);
 s.gameRev=(s.gameRev||0)+1;setDeadline(s,now);return true;
}
function view(state,t,rev){
 const i=seat(state,t);if(i<0)return null;
 const g=state.g;if(g)E.scoreState(g);const stored=g?.rules||state.rules||{},rules=options(stored);return {rev,rules,gameRev:state.gameRev??0,serverNow:Date.now(),timeoutSeconds:state.timeoutSeconds??0,turnSeconds:turnSeconds(state),deadline:state.deadline??null,chat:state.chat||[],code:state.code,you:i,host:i===0,players:state.players.map(playerView),closedSlots:closed(state),openSlots:openSlots(state),canStart:canStart(state),game:g?{players:g.players.map(playerView),hands:g.hands.map((h,j)=>j===i?h:[]),counts:g.hands.map((h,j)=>j===i||rules.showOpponentCounts?h.length:null),turn:g.turn,first:g.first,firstCard:g.firstCard??0,table:g.table,last:g.last,passed:g.passed,extra:g.extra||[],extraTurn:E.isExtra(g),winner:g.winner,firstWinner:g.firstWinner,instantWin:g.instantWin||null,placements:g.placements,rankPoints:g.rankPoints,chopPoints:g.chopPoints,rotPoints:g.rotPoints||g.players.map(()=>0),scoreAdjustment:g.scoreAdjustment||g.players.map(()=>0),scores:E.totals(g),roundPoints:E.deltas(g),scoreHistory:g.scoreHistory,rules,round:g.round,seq:g.seq||0,chop:g.chop||null,reaction:g.reaction||null,history:g.history.slice(-12)}:null};
}
async function readRoom(db,c){const row=await db.prepare('SELECT state,rev,updated FROM rooms WHERE code=?').bind(c).first();if(!row||Date.now()-row.updated>86400000)return null;return {state:JSON.parse(row.state),rev:row.rev}}
async function mutate(db,c,fn){for(let tries=0;tries<5;tries++){const row=await readRoom(db,c);if(!row)throw Error('Phòng không tồn tại hoặc đã hết hạn.');const result=fn(row.state,row.rev);const w=await db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(row.state),Date.now(),c,row.rev).run();if(w.meta.changes===1)return {state:row.state,rev:row.rev+1,result};}throw Error('Có lượt mới vừa diễn ra. Hãy thử lại.')}
async function advanceRoom(db,c,t){
 for(let tries=0;tries<5;tries++){
  const row=await readRoom(db,c);
  if(!row||seat(row.state,t)<0||!expired(row.state))return row;
  timeoutMove(row.state);
  const w=await db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(row.state),Date.now(),c,row.rev).run();
  if(w.meta.changes===1)return {state:row.state,rev:row.rev+1};
 }
 return readRoom(db,c);
}
async function api(req,env){
 const url=new URL(req.url),path=url.pathname;
 if(!env.DB)return json({error:'Máy chủ phòng chưa sẵn sàng.'},503);
 try{
  if(req.method==='GET'&&path==='/api/state'){
   const t=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';const row=await advanceRoom(env.DB,(url.searchParams.get('code')||'').toUpperCase(),t);if(!row)return json({error:'Phòng đã hết hạn.'},404);
   const v=view(row.state,t,row.rev);return v?json(v):json({error:'Không có quyền vào phòng.'},403);
  }
  if(req.method!=='POST')return json({error:'Không hỗ trợ.'},405);
  if(Number(req.headers.get('content-length')||0)>4096)return json({error:'Yêu cầu quá lớn.'},413);
  const b=await req.json(),t=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
  if(path==='/api/create'){
   const p={name:cleanName(b.name),token:token()},timeoutSeconds=seconds(b.timeoutSeconds),rules=options({blackPoints:b.blackPoints,rot:b.rot,stackChops:b.stackChops,pairTwoChop:b.pairTwoChop,showOpponentCounts:b.showOpponentCounts});
   for(let a=0;a<8;a++){let c=code(),s={code:c,players:[p],g:null,timeoutSeconds,rules,deadline:null,gameRev:0,chat:[],chatSeq:0,closedSlots:0,botDueAt:null};let w=await env.DB.prepare('INSERT OR IGNORE INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind(c,JSON.stringify(s),Date.now()).run();if(w.meta.changes===1){return json({token:p.token,...view(s,p.token,0)})}}
   throw Error('Không tạo được mã phòng. Hãy thử lại.');
  }
  const c=String(b.code||'').trim().toUpperCase();if(!/^[A-Z2-9]{6}$/.test(c))throw Error('Mã phòng gồm 6 ký tự.');
  if(path==='/api/join'){
   const p={name:cleanName(b.name),token:token()};const r=await mutate(env.DB,c,s=>{if(s.g||openSlots(s)<=0)throw Error('Không còn ghế mở hoặc phòng đã bắt đầu.');s.players.push(p)});return json({token:p.token,...view(r.state,p.token,r.rev)});
  }
  if(!['/api/start','/api/move','/api/leave','/api/chat','/api/slots','/api/score'].includes(path))return json({error:'Không hỗ trợ.'},404);
  const r=await mutate(env.DB,c,(s,rev)=>{
   const i=seat(s,t);if(i<0)throw Error('Bạn không thuộc phòng này.');
   if(path==='/api/score'){
    if(i!==0)throw Error('Chỉ chủ phòng được sửa điểm.');
    if(!s.g||cinemaActive(s))throw Error('Chờ hiệu ứng kết thúc.');
    E.scoreState(s.g);
    const row=s.g.scoreHistory.find(x=>x.round===b.round),n=s.g.players.length;
    if(!row||(row.round===s.g.round&&s.g.winner===null))throw Error('Chỉ sửa điểm ván đã kết thúc.');
    const valid=x=>Array.isArray(x)&&x.length===n&&x.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=1000000);
    if(!valid(b.points)||b.points.reduce((sum,v)=>sum+v,0)!==0)throw Error('Tổng điểm ván phải bằng 0; nhập số nguyên hợp lệ.');
    if(!valid(b.expected)||!b.expected.every((v,j)=>v===row.points[j]))throw Error('Điểm vừa được sửa. Tải lại rồi thử.');
    const before=row.points.slice(),after=b.points.slice(),delta=after.map((v,j)=>v-before[j]);
    if(delta.every(v=>v===0))return;
    row.originalPoints??=before.slice();row.edits??=[];row.edits.push({before,after:after.slice(),at:Date.now(),by:s.players[i].name});row.edited=true;row.points=after;
    if(row.round===s.g.round){s.g.scoreAdjustment??=Array(n).fill(0);s.g.scoreAdjustment=s.g.scoreAdjustment.map((v,j)=>v+delta[j]);row.scoreAdjustment=s.g.scoreAdjustment.slice();}
    else {s.g.baseScores=s.g.baseScores.map((v,j)=>v+delta[j]);row.scoreAdjustment??=Array(n).fill(0);row.scoreAdjustment=row.scoreAdjustment.map((v,j)=>v+delta[j]);}
    return;
   }
   if(path==='/api/chat'){
    const text=String(b.text||'').trim();if(!text||text.length>240)throw Error('Tin nhắn cần 1–240 ký tự.');
    const now=Date.now();if(now-(s.players[i].lastChat||0)<750)throw Error('Gửi tin chậm lại một chút.');
    s.players[i].lastChat=now;s.chatSeq=(s.chatSeq||0)+1;s.chat=[...(s.chat||[]),{id:s.chatSeq,i,name:s.players[i].name,text,at:now}].slice(-60);
    return;
   }
   if(path==='/api/slots'){
    if(i!==0)throw Error('Chỉ chủ phòng được đổi ghế.');
    if(s.g)throw Error('Không đổi ghế khi đã bắt đầu ván.');
    const action=b.action;
    if(action==='addBot'){
     if(openSlots(s)<=0)throw Error('Không còn ghế mở.');
     let n=1;while(s.players.some(p=>p.bot&&p.name==='Bot '+n))n++;
     s.players.push({name:'Bot '+n,bot:true});
    }else if(action==='removeBot'){
     const idx=Number(b.index);if(!Number.isInteger(idx)||!s.players[idx]?.bot)throw Error('Ghế này không phải bot.');
     s.players.splice(idx,1);
    }else if(action==='close'){
     if(openSlots(s)<=0)throw Error('Không còn ghế mở.');
     s.closedSlots=closed(s)+1;
    }else if(action==='open'){
     if(closed(s)<=0)throw Error('Không có ghế đóng.');
     s.closedSlots=closed(s)-1;
    }else throw Error('Tùy chọn ghế không hợp lệ.');
    return;
   }
   if(path==='/api/leave'){if(s.g)throw Error('Ván đang chơi, bạn có thể nối lại bằng tab này.');s.players.splice(i,1);normalizeHost(s);return}
   if((path==='/api/start'||path==='/api/move')&&cinemaActive(s))throw Error('Đang chiếu hiệu ứng chặt heo, vui lòng chờ.');
   if(path==='/api/start'){if(i!==0||!canStart(s))throw Error('Cần 2–4 người hoặc bot, và mọi ghế còn trống phải được đóng.');if(s.g&&s.g.winner===null)throw Error('Ván đang diễn ra.');const prior=s.g; s.g=E.start(s.players.map(playerView),prior?prior.winner:null,prior?E.totals(prior):null,options(s.rules||prior?.rules||{}),prior?.scoreHistory||[],prior?prior.round+1:1);s.gameRev=(s.gameRev||0)+1;setDeadline(s);return}
   if(!s.g)throw Error('Chưa bắt đầu ván.');
   if(timeoutMove(s))return;
   if(b.gameRev!==undefined?b.gameRev!==(s.gameRev??0):b.rev!==rev)throw Error('Bàn vừa thay đổi, hãy thử lại.');
   E.move(s.g,i,b.cards,b.pass===true);s.gameRev=(s.gameRev||0)+1;setDeadline(s);
  });return json(path==='/api/leave'?{ok:true}:view(r.state,t,r.rev));
 }catch(err){return json({error:err.message||'Có lỗi, hãy thử lại.'},400)}
}

export { api, view };

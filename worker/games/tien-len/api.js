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
const QUEUE_TTL=90000,QUEUE_HEARTBEAT=15000,HOST_HEARTBEAT=30000,DIRECTORY_TTL=300000;
function listed(s){return s.listed===true}
function locked(s){return !!s.passwordKey}
function validCode(c){return /^[A-Z2-9]{6}$/.test(c)}
function botCount(s){return s.players.filter(p=>p.bot).length}
function activeWaiters(s,now=Date.now()){return (s.waiters||[]).filter(w=>w.heartbeat>now-QUEUE_TTL)}
function waitingView(s,t,rev){const list=activeWaiters(s),i=list.findIndex(w=>w.token===t);if(i<0||!s.g||!listed(s)||locked(s)||i>=botCount(s))return null;return {waiting:true,code:s.code,rev,serverNow:Date.now(),queuePosition:i+1,queueCount:list.length,replaceableBots:botCount(s),roomStatus:s.g.winner===null?'playing':'between',expiresAt:list[i].heartbeat+QUEUE_TTL}}
function passwordInput(raw){if(raw===undefined||raw===null||raw==='')return '';if(typeof raw!=='string'||raw.length>64||new TextEncoder().encode(raw).length>256)throw Error('M\u1eadt kh\u1ea9u t\u1ed1i \u0111a 64 k\u00fd t\u1ef1.');return raw;}
const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
async function passwordDigest(password,salt){const input=new TextEncoder().encode(password),key=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(salt.match(/../g).map(x=>parseInt(x,16))),iterations:100000},key,256)))}
async function passwordRecord(raw){const password=passwordInput(raw);if(!password)return null;const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return {salt,hash:await passwordDigest(password,salt)}}
function hashEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
async function directory(db,now=Date.now()){
 // Select only public metadata, not room state, players, hands, tokens or password hashes.
 const sql=`SELECT code,json_array_length(state,'$.players') AS seats,
  COALESCE(json_extract(state,'$.closedSlots'),0) AS closedSlots,
  CASE WHEN json_type(state,'$.passwordKey')='object' THEN 1 ELSE 0 END AS locked,
  CASE WHEN COALESCE(json_type(state,'$.g'),'null')='null' THEN 'lobby' WHEN json_type(state,'$.g.winner')='null' THEN 'playing' ELSE 'between' END AS status,
  (SELECT count(*) FROM json_each(rooms.state,'$.players') p WHERE json_extract(p.value,'$.bot')=1) AS bots,
  (SELECT count(*) FROM json_each(rooms.state,'$.waiters') q WHERE json_extract(q.value,'$.heartbeat')>?) AS queued
  FROM rooms WHERE length(code)=6 AND updated>=? AND json_extract(state,'$.listed')=1
   AND COALESCE(json_extract(state,'$.hostSeen'),updated)>=?
  ORDER BY updated DESC,code LIMIT 50`;
 const {results}=await db.prepare(sql).bind(now-QUEUE_TTL,now-DIRECTORY_TTL,now-DIRECTORY_TTL).all();
 return results.filter(r=>validCode(r.code)&&r.seats>=1&&r.seats<=4).map(r=>{
  const open=Math.max(0,4-r.seats-Math.max(0,Math.min(4-r.seats,r.closedSlots))),queued=Math.min(r.bots,r.queued);
  const action=r.locked?'locked':r.status==='lobby'?(open>0?'join':'full'):(r.bots>queued?'queue':'full');
  return {code:r.code,seats:r.seats,bots:r.bots,open,queued,status:r.status,locked:!!r.locked,action}
 });
}
function replaceQueuedBots(s,now=Date.now()){
 s.waiters=activeWaiters(s,now);
 if(!s.g||s.g.winner===null||cinemaActive(s,now)||!listed(s)||locked(s))return 0;
 const seats=s.players.flatMap((p,i)=>p.bot?[i]:[]),n=Math.min(seats.length,s.waiters.length);
 if(!n)return 0;
 // Store only a bounded, server-only completed scoreboard. No cards, tokens or passwords.
 const prior=s.g;s.lastRoster={at:now,players:prior.players.map(playerView),scores:E.totals(prior),rounds:prior.round,scoreHistory:(prior.scoreHistory||[]).slice(-100),truncated:(prior.scoreHistory||[]).length>100};
 for(let k=0;k<n;k++){const q=s.waiters[k];s.players[seats[k]]={name:q.name,token:q.token}}
 s.waiters=s.waiters.slice(n);
 return n;
}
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
 const g=state.g;if(g)E.scoreState(g);const stored=g?.rules||state.rules||{},rules=options(stored);return {rev,rules,gameRev:state.gameRev??0,serverNow:Date.now(),timeoutSeconds:state.timeoutSeconds??0,turnSeconds:turnSeconds(state),deadline:state.deadline??null,chat:state.chat||[],code:state.code,you:i,host:i===0,players:state.players.map(playerView),closedSlots:closed(state),openSlots:openSlots(state),canStart:canStart(state),listed:listed(state),locked:locked(state),queueCount:activeWaiters(state).length,rosterReset:state.rosterReset||null,game:g?{players:g.players.map(playerView),hands:g.hands.map((h,j)=>j===i?h:[]),counts:g.hands.map((h,j)=>j===i||rules.showOpponentCounts?h.length:null),turn:g.turn,first:g.first,firstCard:g.firstCard??0,table:g.table,last:g.last,passed:g.passed,extra:g.extra||[],extraTurn:E.isExtra(g),winner:g.winner,firstWinner:g.firstWinner,instantWin:g.instantWin||null,placements:g.placements,rankPoints:g.rankPoints,chopPoints:g.chopPoints,rotPoints:g.rotPoints||g.players.map(()=>0),scoreAdjustment:g.scoreAdjustment||g.players.map(()=>0),scores:E.totals(g),roundPoints:E.deltas(g),scoreHistory:g.scoreHistory,rules,round:g.round,seq:g.seq||0,chop:g.chop||null,reaction:g.reaction||null,rankReactions:g.rankReactions||[],history:g.history.slice(-12)}:null};
}
async function readRoom(db,c){const row=await db.prepare('SELECT state,rev,updated FROM rooms WHERE code=?').bind(c).first();if(!row||Date.now()-row.updated>86400000)return null;return {state:JSON.parse(row.state),rev:row.rev,updated:row.updated}}
async function mutate(db,c,fn){for(let tries=0;tries<5;tries++){const row=await readRoom(db,c);if(!row)throw Error('Phòng không tồn tại hoặc đã hết hạn.');const result=fn(row.state,row.rev);const w=await db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(row.state),Date.now(),c,row.rev).run();if(w.meta.changes===1)return {state:row.state,rev:row.rev+1,result};}throw Error('Có lượt mới vừa diễn ra. Hãy thử lại.')}
async function advanceRoom(db,c,t){
 for(let tries=0;tries<5;tries++){
  const row=await readRoom(db,c);
  if(!row)return row;const i=seat(row.state,t),now=Date.now();
  if(i<0)return row;
  const heartbeat=i===0&&listed(row.state)&&now-(row.state.hostSeen||0)>=HOST_HEARTBEAT;
  const timed=expired(row.state,now);if(!heartbeat&&!timed)return row;
  if(heartbeat)row.state.hostSeen=now;if(timed)timeoutMove(row.state,now);
  const w=await db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(row.state),Date.now(),c,row.rev).run();
  if(w.meta.changes===1)return {state:row.state,rev:row.rev+1};
 }
 return readRoom(db,c);
}
async function api(req,env){
 const url=new URL(req.url),path=url.pathname;
 if(!env.DB)return json({error:'Máy chủ phòng chưa sẵn sàng.'},503);
 try{
  if(req.method==='GET'&&path==='/api/rooms')return json({rooms:await directory(env.DB)});
  if(req.method==='GET'&&path==='/api/state'){
   const t=req.headers.get('authorization')?.replace(/^Bearer /,'')||'',c=(url.searchParams.get('code')||'').toUpperCase();
   if(!validCode(c))return json({error:'M\u00e3 ph\u00f2ng g\u1ed3m 6 k\u00fd t\u1ef1.'},400);
   let row=await advanceRoom(env.DB,c,t);if(!row)return json({error:'Phòng đã hết hạn.'},404);
   let v=view(row.state,t,row.rev);if(v)return json(v);
   const waiting=waitingView(row.state,t,row.rev);
   if(waiting){
    const q=activeWaiters(row.state).find(w=>w.token===t);
    if(Date.now()-q.heartbeat>=QUEUE_HEARTBEAT){
     row=await mutate(env.DB,c,s=>{if(seat(s,t)>=0)return;s.waiters=activeWaiters(s);const w=s.waiters.find(w=>w.token===t);if(w)w.heartbeat=Date.now()});
     v=view(row.state,t,row.rev)||waitingView(row.state,t,row.rev);
    }else v=waiting;
   }
   return v?json(v):json({error:'Không có quyền vào phòng.'},403);
  }
  if(req.method!=='POST')return json({error:'Không hỗ trợ.'},405);
  if(Number(req.headers.get('content-length')||0)>4096)return json({error:'Yêu cầu quá lớn.'},413);
  const b=await req.json(),t=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
  if(path==='/api/create'){
   const p={name:cleanName(b.name),token:token()},timeoutSeconds=seconds(b.timeoutSeconds),rules=options({blackPoints:b.blackPoints,rot:b.rot,stackChops:b.stackChops,pairTwoChop:b.pairTwoChop,showOpponentCounts:b.showOpponentCounts}),publicList=countVisibility(b.listed),passwordKey=await passwordRecord(b.password);
   for(let a=0;a<8;a++){let c=code(),s={code:c,players:[p],g:null,timeoutSeconds,rules,deadline:null,gameRev:0,chat:[],chatSeq:0,closedSlots:0,botDueAt:null,listed:publicList,passwordKey,waiters:[],hostSeen:Date.now(),rosterReset:null};let w=await env.DB.prepare('INSERT OR IGNORE INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind(c,JSON.stringify(s),Date.now()).run();if(w.meta.changes===1){return json({token:p.token,...view(s,p.token,0)})}}
   throw Error('Không tạo được mã phòng. Hãy thử lại.');
  }
  const c=String(b.code||'').trim().toUpperCase();if(!/^[A-Z2-9]{6}$/.test(c))throw Error('Mã phòng gồm 6 ký tự.');
  if(path==='/api/join'){
   // Expensive key derivation happens before CAS. The immutable key is checked again inside CAS.
   const initial=await readRoom(env.DB,c);if(!initial)throw Error('Ph\u00f2ng kh\u00f4ng t\u1ed3n t\u1ea1i ho\u1eb7c \u0111\u00e3 h\u1ebft h\u1ea1n.');
   if(b.directory===true&&!listed(initial.state))return json({error:'Kh\u00f4ng th\u1ec3 tham gia ph\u00f2ng n\u00e0y t\u1eeb danh s\u00e1ch c\u00f4ng khai.'},403);
   const initialKey=initial.state.passwordKey||null;
   if(initialKey){
    const password=passwordInput(b.password);
    if(!password)return json({error:'Ph\u00f2ng y\u00eau c\u1ea7u m\u1eadt kh\u1ea9u.',reason:'password_required'},403);
    if(!hashEqual(await passwordDigest(password,initialKey.salt),initialKey.hash))return json({error:'M\u1eadt kh\u1ea9u ph\u00f2ng kh\u00f4ng \u0111\u00fang.',reason:'password_invalid'},403);
   }
   const p={name:cleanName(b.name),token:token()};
   const r=await mutate(env.DB,c,s=>{
    if(b.directory===true&&!listed(s))throw Error('Kh\u00f4ng th\u1ec3 tham gia ph\u00f2ng n\u00e0y t\u1eeb danh s\u00e1ch c\u00f4ng khai.');
    if(JSON.stringify(s.passwordKey||null)!==JSON.stringify(initialKey))throw Error('Ph\u00f2ng \u0111\u00e3 thay \u0111\u1ed5i. Th\u1eed l\u1ea1i.');
    s.waiters=activeWaiters(s);
    if(t&&seat(s,t)>=0)return t;const old=t&&s.waiters.find(w=>w.token===t);if(old){old.heartbeat=Date.now();return t}
    if(!s.g){if(openSlots(s)<=0)throw Error('Kh\u00f4ng c\u00f2n gh\u1ebf m\u1edf.');s.players.push(p);return p.token}
    if(!listed(s)||locked(s))throw Error('Ph\u00f2ng ri\u00eang \u0111\u00e3 b\u1eaft \u0111\u1ea7u. Kh\u00f4ng c\u00f3 h\u00e0ng ch\u1edd.');
    if(botCount(s)<=s.waiters.length)throw Error('Kh\u00f4ng c\u00f2n gh\u1ebf bot tr\u1ed1ng \u0111\u1ec3 ch\u1edd v\u00e1n sau.');
    s.waiters.push({...p,heartbeat:Date.now()});return p.token;
   });
   const joined=view(r.state,r.result,r.rev)||waitingView(r.state,r.result,r.rev);
   if(!joined)throw Error('Kh\u00f4ng c\u00f2n gh\u1ebf.');return json({token:r.result,...joined});
  }
  if(!['/api/start','/api/move','/api/leave','/api/chat','/api/slots','/api/score'].includes(path))return json({error:'Không hỗ trợ.'},404);
  const r=await mutate(env.DB,c,(s,rev)=>{
   if(path==='/api/leave'&&(s.waiters||[]).some(w=>w.token===t)){s.waiters=(s.waiters||[]).filter(w=>w.token!==t);return;}
   const i=seat(s,t);if(i===0)s.hostSeen=Date.now();if(i<0)throw Error('Bạn không thuộc phòng này.');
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
   if(path==='/api/start'){if(i!==0||!canStart(s))throw Error('Cần 2–4 người hoặc bot, và mọi ghế còn trống phải được đóng.');if(s.g&&s.g.winner===null)throw Error('Ván đang diễn ra.');const prior=s.g,replaced=replaceQueuedBots(s);s.g=E.start(s.players.map(playerView),prior&&!replaced?prior.winner:null,prior&&!replaced?E.totals(prior):null,options(s.rules||prior?.rules||{}),prior&&!replaced?prior.scoreHistory||[]:[],prior&&!replaced?prior.round+1:1);s.gameRev=(s.gameRev||0)+1;s.rosterReset=replaced?{at:Date.now(),gameRev:s.gameRev,replaced}:null;setDeadline(s);return}
   if(!s.g)throw Error('Chưa bắt đầu ván.');
   if(timeoutMove(s))return;
   if(b.gameRev!==undefined?b.gameRev!==(s.gameRev??0):b.rev!==rev)throw Error('Bàn vừa thay đổi, hãy thử lại.');
   E.move(s.g,i,b.cards,b.pass===true);s.gameRev=(s.gameRev||0)+1;setDeadline(s);
  });return json(path==='/api/leave'?{ok:true}:view(r.state,t,r.rev));
 }catch(err){return json({error:err.message||'Có lỗi, hãy thử lại.'},400)}
}

export { api, view };

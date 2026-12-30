function Engine(){
 const sort=(a)=>a.slice().sort((x,y)=>x-y), rank=c=>Math.floor(c/4), suit=c=>c%4;
 const label=c=>['3','4','5','6','7','8','9','10','J','Q','K','A','2'][rank(c)]+['♠','♣','♦','♥'][suit(c)];
 function classify(cards){
  if(!Array.isArray(cards)||!cards.length||cards.some(c=>!Number.isInteger(c)||c<0||c>51)||new Set(cards).size!==cards.length)return null;
  const a=sort(cards),g=new Map();for(const c of a)g.set(rank(c),(g.get(rank(c))||0)+1);
  const rs=[...g.keys()], n=a.length, hi=a[n-1], seq=rs.every((r,i)=>i===0||r===rs[i-1]+1)&&rs.at(-1)!==12;
  if(n===1)return {type:'single',n,hi};
  if(rs.length===1&&n<=4)return {type:['','single','pair','triple','quad'][n],n,hi};
  if(n>=3&&rs.length===n&&seq)return {type:'straight',n,hi};
  if(n>=6&&n%2===0&&rs.length===n/2&&seq&&[...g.values()].every(x=>x===2))return {type:'pairs',n,hi};
  return null;
 }
 function beats(a,b){
  if(!a)return false;if(!b)return true;
  if(a.type===b.type&&a.n===b.n&&a.hi>b.hi)return true;
  const two=rank(b.hi)===12;
  if(b.type==='single'&&two&&(a.type==='quad'||a.type==='pairs'&&a.n>=6))return true;
  if(b.type==='pair'&&two&&a.type==='pairs'&&a.n>=8)return true;
  if(b.type==='pairs'&&b.n===6&&(a.type==='quad'||a.type==='pairs'&&a.n>=8))return true;
  if(b.type==='quad'&&a.type==='pairs'&&a.n>=8)return true;
  return false;
 }
 function shuffle(){
  const a=Array.from({length:52},(_,i)=>i);
  for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));if(globalThis.crypto?.getRandomValues){const u=new Uint32Array(1),bound=Math.floor(4294967296/(i+1))*(i+1);do{crypto.getRandomValues(u)}while(u[0]>=bound);j=u[0]%(i+1);} [a[i],a[j]]=[a[j],a[i]];}
  return a;
 }
 function scoreState(g){
  const n=g.players.length;
  g.scoreHistory??=[];g.placements??=Array(n).fill(null);g.rankPoints??=Array(n).fill(0);g.chopPoints??=Array(n).fill(0);g.baseScores??=Array(n).fill(0);g.rules??={black:1,red:2};g.firstWinner??=null;
 }
 function active(g,i){return !g.placements?.[i]&&g.hands[i]?.length>0}
 function scoreForRank(r,n){return r===1?2:r===n?-2:r===2?1:-1}
 function rankSeat(g,i,r,white=false){
  if(g.placements[i])return;const points=white?-4:scoreForRank(r,g.players.length);
  g.placements[i]={rank:r,white,points};g.rankPoints[i]+=points;
  g.history.push({finish:true,i,rank:r,white,points});
 }
 function nextRank(g){return g.placements.filter(p=>p&&!p.white).length+1}
 function totals(g){scoreState(g);return g.baseScores.map((p,i)=>p+g.rankPoints[i]+g.chopPoints[i])}
 function deltas(g){scoreState(g);return g.rankPoints.map((p,i)=>p+g.chopPoints[i])}
 function start(players,prev=null,baseScores=null,rules=null,scoreHistory=[]){
  if(players.length<2||players.length>4)throw Error('Bàn cần từ 2 đến 4 người.');
  const d=shuffle(),hands=players.map((_,i)=>sort(d.slice(i*13,i*13+13))),firstCard=Math.min(...hands.flat()),n=players.length;
  return {players,hands,turn:prev===null?hands.findIndex(h=>h.includes(firstCard)):prev,first:prev===null,firstCard,table:[],last:-1,passed:[],winner:null,firstWinner:null,history:[],round:1,seq:0,chop:null,scoreHistory:scoreHistory.slice(),placements:Array(n).fill(null),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0),baseScores:baseScores?.slice(0,n)||Array(n).fill(0),rules:rules||{black:1,red:2}};
 }
 function move(g,i,cards,pass=false,auto=false){
  scoreState(g);
  if(g.winner!==null)throw Error('Ván đã kết thúc.');
  if(g.turn!==i||!active(g,i))throw Error('Chưa đến lượt bạn hoặc bạn đã kết thúc ván.');
  const num=g.players.length;
  if(pass){
   if(!g.table.length)throw Error('Bạn đang mở lượt, cần đánh bài.');
   if(g.passed.includes(i))throw Error('Bạn đã bỏ lượt.');
   g.seq=(g.seq||0)+1;g.passed.push(i);g.history.push({i,pass:true,auto});
  }else{
   const a=classify(cards);if(!a||!cards.every(c=>g.hands[i].includes(c)))throw Error('Bộ bài không hợp lệ.');
   if(g.first&&!cards.includes(g.firstCard??0))throw Error('Lượt đầu phải có '+label(g.firstCard??0)+'.');
   const prev=classify(g.table);if(!beats(a,prev))throw Error('Bộ bài chưa lớn hơn bài trên bàn.');
   const prevOwner=g.last,prevCards=g.table.slice();g.seq=(g.seq||0)+1;
   let chop=null;
   if(prev&&rank(prev.hi)===12&&prevOwner>=0&&prevOwner!==i&&((a.type==='quad'&&prev.type==='single')||(a.type==='pairs'&&a.n>=6&&(prev.type==='single'||prev.type==='pair')))){
    chop=(a.type==='quad'?'Tứ quý':(a.n/2)+' đôi thông')+' chặt heo!';
    const points=prevCards.filter(c=>rank(c)===12).reduce((sum,c)=>sum+(suit(c)<2?g.rules.black:g.rules.red),0);
    g.chopPoints[i]+=points;g.chopPoints[prevOwner]-=points;
    g.chop={seq:g.seq,round:g.round,i,victim:prevOwner,points,text:chop,at:Date.now()};
   }
   g.hands[i]=g.hands[i].filter(c=>!cards.includes(c));g.table=sort(cards);g.last=i;g.first=false;g.history.push({i,cards:g.table.slice(),auto,chop});
   if(g.hands[i].length===0){
    const r=nextRank(g);rankSeat(g,i,r);
    if(g.firstWinner===null){
     g.firstWinner=i;
     for(let j=0;j<num;j++)if(j!==i&&!g.placements[j]&&g.hands[j].length===13)rankSeat(g,j,num,true);
    }
   }
  }
  let remaining=Array.from({length:num},(_,j)=>j).filter(j=>active(g,j));
  if(remaining.length<=1){
   // Last remaining active seat is ranked immediately. White-outs already rank last.
   if(remaining.length===1)rankSeat(g,remaining[0],nextRank(g));
   g.winner=g.firstWinner??i;g.turn=g.winner;g.table=[];g.passed=[];g.last=-1;if(!g.scoreHistory.some(r=>r.round===g.round))g.scoreHistory.push({round:g.round,points:deltas(g).slice(),rankPoints:g.rankPoints.slice(),chopPoints:g.chopPoints.slice(),placements:g.placements.map(p=>({...p}))});
  }else{
   const responders=remaining.filter(j=>j!==g.last&&!g.passed.includes(j));
   const nextFrom=(idx,list)=>{for(let k=1;k<=num;k++){const j=(idx+k+num)%num;if(list.includes(j))return j;}return list[0]};
   if(responders.length===0){
    const lead=remaining.includes(g.last)?g.last:nextFrom(g.last,remaining);
    g.turn=lead;g.table=[];g.passed=[];g.last=-1;g.history.push({reset:true,i:lead});
   }else{
    g.turn=nextFrom(i,responders);
   }
  }
  if(g.history.length>40)g.history=g.history.slice(-40);
  return g;
 }
 function candidates(hand){
  const groups=Array.from({length:13},()=>[]);for(const c of sort(hand))groups[rank(c)].push(c);
  const all=[]; const add=a=>{if(a.length)all.push(a)};
  for(const group of groups){
   for(const c of group)add([c]);
   for(let n=2;n<=group.length;n++)for(let end=n-1;end<group.length;end++)add([...group.slice(0,n-1),group[end]]);
  }
  for(let lo=0;lo<12;lo++){
   for(let hi=lo;hi<12&&groups[hi].length;hi++)if(hi-lo>=2)for(const last of groups[hi])add([...groups.slice(lo,hi).map(x=>x[0]),last]);
   for(let hi=lo;hi<12&&groups[hi].length>=2;hi++)if(hi-lo>=2)for(let j=1;j<groups[hi].length;j++)add([...groups.slice(lo,hi).flatMap(x=>x.slice(0,2)),groups[hi][0],groups[hi][j]]);
  }return all;
 }
 // Cooperative practice AI: only one human and three bots, all sharing their own
 // hands. Never read the human's card identities, change a deal, or bypass move().
 function teamSuggest(g,i,list,table){
  const human=g.players.findIndex(p=>!p.bot);
  if(g.players.length!==4||g.players.filter(p=>!p.bot).length!==1||
     !g.players[i]?.bot||!active(g,human))return list[0];
  const remaining=g.hands[human].length,urgent=remaining<=3;
  const humanPassed=g.passed.includes(human);
  const plays=list.map(cards=>({cards,combo:classify(cards)}));
  const chop=(c,t)=>t&&rank(t.hi)===12&&
   ((c.type==='quad'&&t.type==='single')||(c.type==='pairs'&&c.n>=6&&(t.type==='single'||t.type==='pair')));
  // A legal chop against the human takes precedence over a higher ordinary 2.
  if(g.last===human&&table){
   const chops=plays.filter(p=>chop(p.combo,table));
   if(chops.length)return chops.sort((a,b)=>a.cards.length-b.cards.length||a.combo.hi-b.combo.hi)[0].cards;
  }
  // A teammate that acts before the human may have a legal finishing combination.
  // Also avoid wasting a second bomb against a teammate.
  const later=[];
  for(let offset=1;offset<4;offset++){
   const j=(i+offset)%4;
   if(j===human&&!humanPassed)break;
   if(j!==human&&active(g,j)&&!g.passed.includes(j)&&j!==g.last)later.push(j);
  }
  const canFinish=(j,t)=>{
   const c=classify(g.hands[j]);return !!c&&beats(c,t);
  };
  // With 1–3 human cards, derive an upper bound on possible replies from the
  // union of BOT cards and public discarded cards (never the human's hand).
  // Truncated history only makes this bound more conservative.
  let possible=[];
  if(urgent&&!humanPassed){
   const known=new Set(g.players.flatMap((p,j)=>p.bot?g.hands[j]:[]));
   for(const h of g.history||[])for(const c of h.cards||[])known.add(c);
   for(const c of g.table)known.add(c);
   const groups=Array.from({length:13},(_,r)=>[0,1,2,3].map(s=>r*4+s).filter(c=>!known.has(c)));
   const max=groups.flat().at(-1);
   if(max!==undefined)possible.push({type:'single',n:1,hi:max});
   for(let n=2;n<=remaining;n++){
    const group=groups.filter(h=>h.length>=n).at(-1);
    if(group)possible.push({type:n===2?'pair':'triple',n,hi:group.at(-1)});
   }
   if(remaining===3)for(let r=11;r>=2;r--)if(groups[r].length&&groups[r-1].length&&groups[r-2].length){
    possible.push({type:'straight',n:3,hi:groups[r].at(-1)});break;
   }
  }
  const blocks=c=>urgent&&!possible.some(p=>beats(p,c));
  const teammateTable=table&&g.last!==human&&g.last>=0;
  if(teammateTable){
   const finishes=plays.filter(p=>p.cards.length===g.hands[i].length&&!chop(p.combo,table));
   if(finishes.length)return finishes[0].cards;
   // Keep a teammate's lead; only overtake if the human could still respond
   // and doing so materially improves the block. Do not chop teammate's 2.
   const eligible=plays.filter(p=>!chop(p.combo,table));
   if(!eligible.length)return null;
   if(!urgent){
    if(humanPassed||rank(table.hi)===12||later.some(j=>canFinish(j,table)))return null;
    // Don't yield unnecessarily while the human still has many cards.
    return eligible[0].cards;
   }
   // If the last bot has finished, passing may hand the next lead to the
   // human even when the human has passed this trick.
   const nextLead=(()=>{for(let k=1;k<4;k++){const j=(g.last+k)%4;if(active(g,j))return j}return -1})();
   const dangerLead=!active(g,g.last)&&nextLead===human;
   if(!dangerLead&&(humanPassed||blocks(table)))return null;
   if(later.some(j=>canFinish(j,table)))return null;
   const stronger=eligible.filter(p=>blocks(p.combo));
   if(stronger.length)return stronger.sort((a,b)=>b.cards.length-a.cards.length||a.combo.hi-b.combo.hi)[0].cards;
   // Let a teammate with a guaranteed block act first; otherwise raise the
   // table as much as possible to make the human's response harder.
   if(later.some(j=>candidates(g.hands[j]).some(cards=>{const c=classify(cards);return beats(c,table)&&!chop(c,table)&&blocks(c)})))return null;
   return eligible.sort((a,b)=>b.combo.hi-a.combo.hi||b.cards.length-a.cards.length)[0].cards;
  }
  // A teammate can take the human's table and go out before the human gets
  // another turn. Yield when doing so does not forfeit a requested chop.
  if(table&&later.some(j=>canFinish(j,table)))return null;
  const finish=plays.find(p=>p.cards.length===g.hands[i].length);
  if(finish)return finish.cards;
  if(!urgent||humanPassed)return list[0];
  // Prefer combinations the human cannot overtake, then unload the most
  // cards. If the human might still respond, use the highest legal blocker.
  const safe=plays.filter(p=>blocks(p.combo));
  if(safe.length)return safe.sort((a,b)=>b.cards.length-a.cards.length||a.combo.hi-b.combo.hi)[0].cards;
  return plays.sort((a,b)=>b.combo.hi-a.combo.hi||b.cards.length-a.cards.length)[0].cards;
 }
 function suggest(g,i,bot=false){
  const table=classify(g.table);
  const list=candidates(g.hands[i]).filter(a=>(!g.first||a.includes(g.firstCard??0))&&beats(classify(a),table));
  if(!list.length)return null;
  list.sort((a,b)=>g.table.length?(a.at(-1)-b.at(-1)||b.length-a.length):(b.length-a.length||a.at(-1)-b.at(-1)));
  return bot?teamSuggest(g,i,list,table):list[0];
 }
 const typeName=t=>({single:'Bài lẻ',pair:'Đôi',triple:'Sám',quad:'Tứ quý',straight:'Sảnh',pairs:'Đôi thông'})[t]||'';
 return {sort,rank,suit,label,classify,beats,start,move,suggest,typeName,scoreState,active,totals,deltas,scoreForRank};
}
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
function countVisibility(raw){if(raw===undefined)return true;if(typeof raw!=='boolean')throw Error('Tùy chọn hiện số lá đối phương không hợp lệ.');return raw;}
function seconds(raw){if(raw===undefined||raw===null||raw==='')return 30;const n=Number(raw);if(!Number.isInteger(n)||(n!==0&&(n<10||n>180)))throw Error('Thời gian phải là 10–180 giây hoặc 0 (không giới hạn).');return n;}
function setDeadline(s,now=Date.now()){s.botDueAt=botTurn(s)?now+800:null;s.deadline=s.g&&s.g.winner===null&&!botTurn(s)&&s.timeoutSeconds>0?now+s.timeoutSeconds*1000:null;}
function expired(s,now=Date.now()){return !!(s.g&&s.g.winner===null&&(botTurn(s)?(!s.botDueAt||now>=s.botDueAt):(s.timeoutSeconds>0&&s.deadline&&now>=s.deadline)))}
function timeoutMove(s,now=Date.now()){
 if(!expired(s,now))return false;const g=s.g,i=g.turn;
 if(botTurn(s)){const a=E.suggest(g,i,true);E.move(g,i,a||[],!a,false);}
 else if(g.table.length)E.move(g,i,[],true,true);
 else E.move(g,i,g.first?[g.firstCard??0]:[g.hands[i][0]],false,true);
 s.gameRev=(s.gameRev||0)+1;setDeadline(s,now);return true;
}
function view(state,t,rev){
 const i=seat(state,t);if(i<0)return null;
 const g=state.g;if(g)E.scoreState(g);const stored=state.rules||g?.rules||{black:1,red:2},rules={...stored,showOpponentCounts:stored.showOpponentCounts!==false};return {rev,rules,gameRev:state.gameRev??0,serverNow:Date.now(),timeoutSeconds:state.timeoutSeconds??0,deadline:state.deadline??null,chat:state.chat||[],code:state.code,you:i,host:i===0,players:state.players.map(playerView),closedSlots:closed(state),openSlots:openSlots(state),canStart:canStart(state),game:g?{players:g.players.map(playerView),hands:g.hands.map((h,j)=>j===i?h:[]),counts:g.hands.map((h,j)=>j===i||rules.showOpponentCounts?h.length:null),turn:g.turn,first:g.first,firstCard:g.firstCard??0,table:g.table,last:g.last,passed:g.passed,winner:g.winner,firstWinner:g.firstWinner,placements:g.placements,rankPoints:g.rankPoints,chopPoints:g.chopPoints,scores:E.totals(g),roundPoints:E.deltas(g),scoreHistory:g.scoreHistory,rules,round:g.round,seq:g.seq||0,chop:g.chop||null,history:g.history.slice(-12)}:null};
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
   const p={name:cleanName(b.name),token:token()},timeoutSeconds=seconds(b.timeoutSeconds),rules={black:chopValue(b.blackPoints,1),red:chopValue(b.redPoints,2),showOpponentCounts:countVisibility(b.showOpponentCounts)};
   for(let a=0;a<8;a++){let c=code(),s={code:c,players:[p],g:null,timeoutSeconds,rules,deadline:null,gameRev:0,chat:[],chatSeq:0,closedSlots:0,botDueAt:null};let w=await env.DB.prepare('INSERT OR IGNORE INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind(c,JSON.stringify(s),Date.now()).run();if(w.meta.changes===1){return json({token:p.token,...view(s,p.token,0)})}}
   throw Error('Không tạo được mã phòng. Hãy thử lại.');
  }
  const c=String(b.code||'').trim().toUpperCase();if(!/^[A-Z2-9]{6}$/.test(c))throw Error('Mã phòng gồm 6 ký tự.');
  if(path==='/api/join'){
   const p={name:cleanName(b.name),token:token()};const r=await mutate(env.DB,c,s=>{if(s.g||openSlots(s)<=0)throw Error('Không còn ghế mở hoặc phòng đã bắt đầu.');s.players.push(p)});return json({token:p.token,...view(r.state,p.token,r.rev)});
  }
  if(!['/api/start','/api/move','/api/leave','/api/chat','/api/slots'].includes(path))return json({error:'Không hỗ trợ.'},404);
  const r=await mutate(env.DB,c,(s,rev)=>{
   const i=seat(s,t);if(i<0)throw Error('Bạn không thuộc phòng này.');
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
   if(path==='/api/start'){if(i!==0||!canStart(s))throw Error('Cần 2–4 người hoặc bot, và mọi ghế còn trống phải được đóng.');if(s.g&&s.g.winner===null)throw Error('Ván đang diễn ra.');const prior=s.g; s.g=E.start(s.players.map(playerView),prior?prior.winner:null,prior?E.totals(prior):null,s.rules||prior?.rules||{black:1,red:2},prior?.scoreHistory||[]);s.g.round=prior?prior.round+1:1;s.gameRev=(s.gameRev||0)+1;setDeadline(s);return}
   if(!s.g)throw Error('Chưa bắt đầu ván.');
   if(timeoutMove(s))return;
   if(b.gameRev!==undefined?b.gameRev!==(s.gameRev??0):b.rev!==rev)throw Error('Bàn vừa thay đổi, hãy thử lại.');
   E.move(s.g,i,b.cards,b.pass===true);s.gameRev=(s.gameRev||0)+1;setDeadline(s);
  });return json(path==='/api/leave'?{ok:true}:view(r.state,t,r.rev));
 }catch(err){return json({error:err.message||'Có lỗi, hãy thử lại.'},400)}
}
function Client(){
 const E=Engine(),$=id=>document.getElementById(id);let mode='',g=null,you=0,picked=new Set(),room=null,busy=false,botTimer=null,poll=null,epoch=0,latest=-1,gameRev=-1,clockOffset=0,deadline=null,chopSeen='',chopTimer=null,chatSeen=-1,chatBusy=false,chatTarget=null;
 const names=['Bạn','Minh','Linh','Phong'];
 function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function card(c,select=false){const red=E.suit(c)>=2,l=E.label(c);return '<button class="card '+(red?'red ':'')+(picked.has(c)&&select?'chosen':'')+'" '+(select?'data-card="'+c+'" aria-pressed="'+picked.has(c)+'"':'tabindex="-1"')+' aria-label="'+l+'"><span>'+l.slice(0,-1)+'</span><b>'+l.slice(-1)+'</b><small>'+l+'</small></button>'}
 function status(msg,bad=false){$('message').textContent=msg;$('message').classList.toggle('error',bad)}
 function toggleGame(on){$('lobby').hidden=on;$('game').hidden=!on}
 function updateClock(){
  const el=$('clock'),own=!!(g&&g.winner===null&&g.turn===you&&!g.placements?.[you]);$('handArea').classList.toggle('my-turn',own);$('handArea').classList.remove('danger-turn');if(mode!=='room'||!deadline||!g||g.winner!==null){el.hidden=true;return;}
  const left=Math.max(0,Math.ceil((deadline-(Date.now()+clockOffset))/1000));el.hidden=false;$('clockTime').textContent=left+' giây';
  el.classList.toggle('urgent',left<=5);el.classList.toggle('own',own);$('handArea').classList.toggle('danger-turn',own&&left<=5);
  $('clockBar').style.width=Math.max(0, Math.min(100,left/(room.timeoutSeconds||30)*100))+'%';
  if(left===0&&g.turn===you){$('play').disabled=true;$('pass').disabled=true;}
 }
 function showChop(){
  if(!g?.chop)return;const c=g.chop,key=mode+':'+(room?.code||'solo')+':'+c.round+':'+c.seq;
  if(key===chopSeen)return;chopSeen=key;
  if(Date.now()+(mode==='room'?clockOffset:0)-c.at>5000)return;
  clearTimeout(chopTimer);const e=$('chopFlash');e.hidden=false;$('chopName').textContent=g.players[c.i].name;$('chopText').textContent=c.text+(c.points?' +'+c.points+' điểm':'');
  e.classList.remove('burstIn');$('tablecards').classList.remove('chopped');void e.offsetWidth;e.classList.add('burstIn');$('tablecards').classList.add('chopped');chopTimer=setTimeout(()=>{e.hidden=true;$('tablecards').classList.remove('chopped');},2300);
 }
 function renderChat(){
  if(mode!=='room'||!room)return;
  const active=g?'gameChatList':'waitChatList',el=$(active),list=room.chat||[],last=list.at(-1)?.id||0;
  if(chatTarget===active&&chatSeen===last)return;chatSeen=last;chatTarget=active;
  const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<50||el.children.length===0;
  el.replaceChildren();
  if(!list.length){const p=document.createElement('p');p.className='chat-empty';p.textContent='Chưa có tin nhắn. Chào mọi người nhé!';el.append(p);}
  for(const m of list){const row=document.createElement('div');row.className='chat-msg'+(m.i===you?' self':'');const who=document.createElement('span');who.className='chat-who';who.textContent=m.name+' · '+new Date(m.at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});const txt=document.createElement('div');txt.textContent=m.text;row.append(who,txt);el.append(row);}
  if(atBottom)el.scrollTop=el.scrollHeight;
 }
 async function sendChat(inputId){
  if(chatBusy||!room||mode!=='room')return;const input=$(inputId),text=input.value.trim();if(!text)return;
  const ref=room,stamp=epoch;chatBusy=true;
  try{const v=await req('chat',{code:room.code,text},room.token);if(stamp!==epoch||ref!==room)return;input.value='';accept(v);$(g?'gameChatError':'waitChatError').textContent='';}
  catch(e){if(stamp===epoch)$(g?'gameChatError':'waitChatError').textContent=e.message;}
  finally{chatBusy=false}
 }
 setInterval(updateClock,200);

 function fmt(n){return n>0?'+'+n:String(n??0)}
 function rankText(p){return !p?'Đang chơi':p.white?'Thua trắng':p.rank===1?'Về nhất':p.rank===(g?.players.length||4)?'Về chót':p.rank===2?'Về nhì':'Về ba'}
 function renderScores(){
  const placements=g.placements||[],scores=g.scores||E.totals(g),delta=g.roundPoints||E.deltas(g);
  const root=$('scoreList');root.replaceChildren();
  g.players.forEach((p,i)=>{const row=document.createElement('div');row.className='score-row'+(i===you?' me':'');const n=document.createElement('span');n.textContent=p.name+(i===you?' (Bạn)':'')+' · '+rankText(placements[i]);const v=document.createElement('strong');v.textContent=fmt(scores[i])+' ('+fmt(delta[i])+')';v.className=scores[i]>=0?'positive':'negative';row.append(n,v);root.append(row);});
  const body=$('roundScoreBody'),head=$('roundScoreHead'),foot=$('roundScoreFoot');
  const setRow=(parent,title,vals,cls='',detail=null)=>{const tr=document.createElement('tr');tr.className=cls;const th=document.createElement('th');th.scope='row';th.textContent=title;tr.append(th);vals.forEach((n,i)=>{const td=document.createElement('td');td.textContent=fmt(n);td.className=n>0?'positive':n<0?'negative':'';if(detail)td.title=detail(i);tr.append(td)});parent.append(tr)};
  head.replaceChildren();const hr=document.createElement('tr');const h0=document.createElement('th');h0.textContent='Ván';hr.append(h0);g.players.forEach((p,i)=>{const h=document.createElement('th');h.scope='col';h.textContent=p.name+(i===you?' (Bạn)':'');hr.append(h)});head.append(hr);
  body.replaceChildren();for (const rec of g.scoreHistory||[])setRow(body,'Ván '+rec.round,rec.points,'',i=>'Hạng '+fmt(rec.rankPoints?.[i])+' · Chặt heo '+fmt(rec.chopPoints?.[i]));
  if(g.winner===null)setRow(body,'Ván '+g.round+' · đang chơi',delta,'current-round',i=>'Hạng '+fmt(g.rankPoints?.[i])+' · Chặt heo '+fmt(g.chopPoints?.[i]));
  foot.replaceChildren();setRow(foot,'TỔNG ĐIỂM',scores,'score-total');
  const rp=placements[you];$('myResult').textContent=rp?rankText(rp)+' · '+fmt(rp.points)+' điểm hạng':'';
  $('scoreRule').textContent='Chặt heo đen '+(g.rules?.black??1)+' · đỏ '+(g.rules?.red??2)+' điểm · '+(mode==='room'&&room?.rules?.showOpponentCounts===false?'Ẩn số lá đối phương':'Hiện số lá đối phương');
  if(g.winner!==null){
   const entries=g.players.map((p,i)=>({p,i,r:placements[i]})).sort((a,b)=>(a.r?.rank??99)-(b.r?.rank??99));const list=$('resultList');list.replaceChildren();
   for(const {p,i,r} of entries){const row=document.createElement('div');row.className='result-row';const n=document.createElement('span');n.textContent=rankText(r)+' · '+p.name;const v=document.createElement('strong');v.textContent=fmt(delta[i])+' điểm';v.className=delta[i]>=0?'positive':'negative';row.append(n,v);list.append(row);}
  }
 }
 function render(){
  if(!g)return;toggleGame(true);$('gameChat').hidden=mode!=='room';$('game').classList.toggle('online',mode==='room');$('round').textContent='Ván '+g.round;$('modeLabel').textContent=mode==='solo'?'Luyện tập · 3 bot':'Phòng '+room.code;$('roomHead').hidden=mode==='solo';if(room)$('roomCode').textContent=room.code;
  const showCounts=mode!=='room'||room?.rules?.showOpponentCounts!==false;const counts=g.counts||g.hands.map(h=>h.length);const num=g.players.length;renderScores();
  $('chatCount').textContent=num+' ghế';$('tableBoard').classList.toggle('two',num===2);
  const mapping=num===2?[null,1,null]:num===3?[1,null,2]:[1,2,3];
  for(let k=1;k<=3;k++){const el=$('op'+k),offset=mapping[k-1];el.hidden=offset===null;if(offset===null)continue;const i=(you+offset)%num,pass=g.passed.includes(i);el.classList.toggle('active',g.turn===i&&g.winner===null);el.classList.toggle('placed',!!g.placements?.[i]);el.innerHTML='<div class="avatar">'+esc(g.players[i].name.slice(0,1).toUpperCase())+'</div><div><strong>'+esc(g.players[i].name)+(g.players[i].bot?' · Máy':'')+'</strong><div class="count">'+(g.placements?.[i]?rankText(g.placements[i]):showCounts?counts[i]+' lá ':'Ẩn số lá')+(pass&&!g.placements?.[i]?' · Bỏ lượt':'')+(g.turn===i&&g.winner===null?' · Đang đánh':'')+'</div></div><div class="backs">'+Array.from({length:showCounts?Math.min(5,counts[i]):0},()=>'<i></i>').join('')+'</div>'}
  $('tablecards').innerHTML=g.table.length?g.table.map(c=>card(c)).join(''):'<div class="empty">Bàn trống<br><small>Mở lượt đánh mới</small></div>';
  $('tablelabel').textContent=g.table.length?(g.players[g.last].name+' · '+E.typeName(E.classify(g.table).type)):'Lượt mới';
  $('turnLabel').textContent=g.winner!==null?g.players[g.winner].name+' về nhất!':g.placements?.[you]?rankText(g.placements[you])+' · Chờ xếp hạng':g.turn===you?'Đến lượt bạn':g.players[g.turn].name+' đang suy nghĩ';
  $('turnLabel').classList.toggle('mine',g.turn===you&&g.winner===null);
  const h=g.hands[you];picked=new Set([...picked].filter(c=>h.includes(c)));$('handCount').textContent=h.length+' lá';$('hand').innerHTML=h.map(c=>card(c,true)).join('');
  $('hand').querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{if(g.placements?.[you]||g.winner!==null)return;const c=Number(b.dataset.card);picked.has(c)?picked.delete(c):picked.add(c);render()});
  const own=g.turn===you&&g.winner===null&&!g.placements?.[you],sel=[...picked],cl=E.classify(sel),ok=!!cl&&(!g.first||sel.includes(g.firstCard??0))&&E.beats(cl,E.classify(g.table));$('play').disabled=!own||!ok||busy;$('pass').disabled=!own||!g.table.length||busy;$('hint').disabled=!own||busy;$('clear').disabled=!picked.size;
  $('selection').textContent=sel.length?(cl?E.typeName(cl.type)+' · '+sel.length+' lá':'Bộ không hợp lệ'):(g.first&&own?'Lượt đầu phải có '+E.label(g.firstCard??0):'Chọn bài để đánh');
  $('history').textContent=g.winner!==null?'Kết thúc ván.':(g.history||[]).slice(-3).map(x=>x.reset?'Mở lượt mới':x.finish?g.players[x.i].name+' '+(x.white?'thua trắng':'về '+x.rank)+' ('+fmt(x.points)+')':g.players[x.i].name+(x.pass?(x.auto?' hết giờ, tự bỏ lượt':' bỏ lượt'):(x.auto?' tự đánh ':' đánh ')+x.cards.map(E.label).join(' '))).join('  •  ');
  updateClock();showChop();renderChat();$('winner').hidden=g.winner===null;if(g.winner!==null){$('winnerName').textContent=g.winner===you?'Bạn về nhất!':g.players[g.winner].name+' về nhất';$('next').hidden=mode==='room'&&!room.host}
 }
 function scheduleBot(){clearTimeout(botTimer);if(mode!=='solo'||!g||g.winner!==null||g.turn===you)return;let stamp=epoch;botTimer=setTimeout(()=>{if(stamp!==epoch||mode!=='solo')return;const i=g.turn,a=E.suggest(g,i,true);try{E.move(g,i,a||[],!a)}catch(e){status(e.message,true);return}render();scheduleBot()},650+Math.random()*400)}
 function solo(){reset();mode='solo';you=0;g=E.start(names.map((name,i)=>({name,bot:i>0})));status('Chọn bài và đánh khi đến lượt.');render();scheduleBot()}
 function reset(){epoch++;clearInterval(poll);clearTimeout(botTimer);clearTimeout(chopTimer);$('chopFlash').hidden=true;$('tablecards').classList.remove('chopped');chopSeen='';deadline=null;gameRev=-1;chatSeen=-1;chatTarget=null;poll=null;botTimer=null;g=null;room=null;mode='';picked.clear();latest=-1;busy=false;chatBusy=false;sessionStorage.removeItem('tlroom');$('waiting').hidden=true;$('lobbyActions').hidden=false;$('winner').hidden=true;toggleGame(false)}
 async function req(path,body=null,t=null){let headers={};if(t)headers.authorization='Bearer '+t;if(body)headers['content-type']='application/json';let r=await fetch('/api/'+path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})});let v=await r.json();if(!r.ok)throw Error(v.error||'Có lỗi kết nối.');return v}
 function accept(v){
  if(v.rev<latest)return;const changed=v.gameRev!==gameRev;latest=v.rev;gameRev=v.gameRev??v.rev;clockOffset=(v.serverNow||Date.now())-Date.now();deadline=v.deadline;Object.assign(room,{code:v.code,host:v.host,you:v.you,players:v.players,timeoutSeconds:v.timeoutSeconds,chat:v.chat||[],closedSlots:v.closedSlots??0,openSlots:v.openSlots??(4-v.players.length),canStart:v.canStart??(v.players.length===4),rules:v.rules||{black:1,red:2}});you=v.you;if(changed)picked.clear();g=v.game;
  if(g){render();return}toggleGame(false);$('waiting').hidden=false;$('lobbyActions').hidden=true;$('waitCode').textContent=room.code;$('seats').innerHTML=Array.from({length:4},(_,i)=>{
    const p=v.players[i],host=room.host,paused=!p&&i>=4-room.closedSlots;
    if(p)return '<div class="seat">'+(p.bot?'<span class="seat-tag bot-tag">BOT</span>':'<span class="seat-tag">NGƯỜI</span>')+'<strong>'+esc(p.name)+'</strong><span>'+(p.bot?'Tự động đánh':i===0?'Chủ phòng':'✓ Sẵn sàng')+'</span>'+(host&&p.bot?'<button class="subtle slot-btn" data-slot="removeBot" data-index="'+i+'">Xóa bot</button>':'')+'</div>';
    if(paused)return '<div class="seat closed"><span class="seat-tag">ĐÃ ĐÓNG</span><strong>Ghế đóng</strong>'+(host?'<button class="subtle slot-btn" data-slot="open">Mở ghế</button>':'<span>Không nhận người</span>')+'</div>';
    return '<div class="seat empty-seat"><span class="seat-tag">GHẾ MỞ</span><strong>Ghế trống</strong><span>Chờ người chơi</span>'+(host?'<button class="green slot-btn" data-slot="addBot">+ Thêm bot</button><button class="subtle slot-btn" data-slot="close">Đóng ghế</button>':'')+'</div>';
  }).join('');
  $('seats').querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>roomAction('slots',{action:b.dataset.slot,index:Number(b.dataset.index||0)}));
  $('seatSummary').textContent=v.players.length+' ghế chơi · '+room.openSlots+' ghế mở · '+room.closedSlots+' ghế đóng';
  $('start').disabled=!room.host||!room.canStart||busy;$('waitHint').textContent=room.host?(room.canStart?'Đã sẵn sàng bắt đầu với '+v.players.length+' ghế chơi.':'Cần ít nhất 2 ghế chơi; thêm bot hoặc đóng các ghế trống.'):'Chờ chủ phòng bắt đầu.';$('waitTimeout').textContent=v.timeoutSeconds?'Mỗi lượt '+v.timeoutSeconds+' giây':'Không giới hạn thời gian';$('waitRules').textContent='Điểm chặt heo: đen '+room.rules.black+' · đỏ '+room.rules.red+' · mỗi lá | '+(room.rules.showOpponentCounts===false?'Ẩn số lá đối phương':'Hiện số lá đối phương');renderChat();
 }
 async function connect(action){if(busy)return;busy=true;let stamp=++epoch;try{const v=await req(action,{name:$('playerName').value,code:$('joinCode').value,...(action==='create'?{timeoutSeconds:$('timeoutSeconds').value,blackPoints:$('blackPoints').value,redPoints:$('redPoints').value,showOpponentCounts:$('showOpponentCounts').checked}:{})});if(stamp!==epoch)return;mode='room';room={token:v.token,code:v.code};sessionStorage.setItem('tlroom',JSON.stringify(room));latest=-1;busy=false;accept(v);startPoll()}catch(e){$('lobbyError').textContent=e.message}finally{if(stamp===epoch)busy=false}}
 function startPoll(){clearInterval(poll);poll=setInterval(async()=>{if(mode!=='room'||busy||!room)return;let ref=room,stamp=epoch;try{let v=await req('state?code='+encodeURIComponent(ref.code),null,ref.token);if(stamp===epoch&&room===ref)accept(v)}catch(e){if(stamp===epoch){$('lobbyError').textContent=e.message;status(e.message,true)}}},1000)}
 async function roomAction(action,args={}){if(busy||!room)return;busy=true;let ref=room,stamp=epoch;try{let v=await req(action,{code:room.code,...args},room.token);if(stamp!==epoch)return;busy=false;picked.clear();if(action==='leave'){reset();return}accept(v);status('')}catch(e){if(stamp===epoch){$('lobbyError').textContent=e.message;status(e.message,true)}}finally{if(stamp===epoch){busy=false;if(g)render();else if(room)$('start').disabled=!room.host||!room.canStart}}}
 function play(pass){if(!g||g.placements?.[you]||g.winner!==null)return;if(mode==='room')return roomAction('move',{cards:[...picked],pass,rev:latest,gameRev});try{E.move(g,you,[...picked],pass);picked.clear();status('');render();scheduleBot()}catch(e){status(e.message,true)}}
 $('solo').onclick=solo;$('create').onclick=()=>connect('create');$('join').onclick=()=>connect('join');$('start').onclick=()=>roomAction('start');$('play').onclick=()=>play(false);$('pass').onclick=()=>play(true);$('clear').onclick=()=>{picked.clear();render()};$('hint').onclick=()=>{const a=E.suggest(g,you);if(!a){status('Không có bộ bài phù hợp. Bạn có thể bỏ lượt.');return}picked=new Set(a);render();status('Đã chọn bộ bài gợi ý.')};
 $('next').onclick=()=>{if(mode==='room')return roomAction('start');const prior=g;g=E.start(prior.players,prior.winner,E.totals(prior),prior.rules,prior.scoreHistory||[]);g.round=prior.round+1;picked.clear();render();scheduleBot()};
 $('back').onclick=()=>{if(mode==='room'&&g&&g.winner===null){if(confirm('Ván đang chơi. Quay về vẫn giữ ghế để nối lại?')){clearInterval(poll);mode='';g=null;toggleGame(false);$('waiting').hidden=true;$('lobbyActions').hidden=false; $('resume').hidden=false;}return}reset()};$('leave').onclick=()=>roomAction('leave');
 function copy(){if(!room)return;navigator.clipboard?.writeText(room.code).then(()=>{$('copy').textContent='Đã chép';setTimeout(()=>$('copy').textContent='Sao chép mã',1500)}).catch(()=>{});}
 $('copy').onclick=copy;$('copyGame').onclick=copy;
 $('rules').onclick=()=>{const r=room?.rules||g?.rules||{black:1,red:2};$('dialogRule').textContent='Điểm chặt heo của '+(mode==='room'?'phòng này':'bàn luyện tập')+': đen '+r.black+' · đỏ '+r.red+' (mỗi lá). '+(mode==='room'&&r.showOpponentCounts===false?'Số lá đối phương được ẩn.':'Số lá đối phương được hiện.');$('rulesDialog').showModal()};$('closeRules').onclick=()=>$('rulesDialog').close();
 async function resume(){try{let r=JSON.parse(sessionStorage.getItem('tlroom')||'null');if(!r)return;let v=await req('state?code='+r.code,null,r.token);mode='room';room=r;latest=-1;accept(v);startPoll();$('resume').hidden=true}catch(e){sessionStorage.removeItem('tlroom');$('lobbyError').textContent=e.message;$('resume').hidden=true}}
 $('waitChatForm').onsubmit=e=>{e.preventDefault();sendChat('waitChatInput')};$('gameChatForm').onsubmit=e=>{e.preventDefault();sendChat('gameChatInput')};$('resume').onclick=resume;if(sessionStorage.getItem('tlroom'))resume();
}
const CSS=`
*{box-sizing:border-box} [hidden]{display:none!important} body{margin:0;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#0c211c;color:#f6f2e7;min-height:100vh}button,input{font:inherit}button{cursor:pointer;border:0;border-radius:10px;font-weight:700}button:disabled{cursor:not-allowed;opacity:.44}button:focus-visible,input:focus-visible{outline:3px solid #edc16e;outline-offset:3px}header{max-width:1200px;margin:auto;display:flex;align-items:center;justify-content:space-between;padding:18px 24px;border-bottom:1px solid #ffffff17}header h1{font-size:22px;margin:0;letter-spacing:.02em}header span{color:#d1b77c;font-size:13px} .subtle{color:#c7d1c4;background:#ffffff0e;border:1px solid #ffffff20;padding:10px 14px}.lobby{max-width:930px;margin:8vh auto;padding:24px}.hero{text-align:center;margin-bottom:30px}.hero .suits{color:#d9b96c;font-size:40px;letter-spacing:.25em}.hero h2{font-size:clamp(30px,5.6vw,60px);line-height:1.05;margin:12px 0}.hero p{color:#b4c5b7;font-size:17px}.panels{display:grid;grid-template-columns:1fr 1fr;gap:18px}.panel{padding:26px;background:#16382d;border:1px solid #64806a4f;border-radius:20px;box-shadow:0 16px 45px #0004}.panel h3{font-size:24px;margin:0 0 8px}.panel p{color:#b8cbbc;line-height:1.5}.primary{background:#ecc16b;color:#192b20;padding:13px 20px;box-shadow:0 4px 0 #92743b}.green{background:#32664c;color:#f2f5ec;padding:13px 18px;border:1px solid #5c9371}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.panel input{background:#0e291f;border:1px solid #74937b;color:white;padding:12px;border-radius:9px;width:100%;margin-bottom:10px}.joinrow{display:flex;gap:9px}.joinrow input{margin:0;min-width:0}.divider{color:#c8cebe;text-align:center;font-size:14px;margin:12px}.lobbyError,.error{color:#ffb398}.room-code{font-family:monospace;letter-spacing:.2em;font-size:36px;color:#ebc878;font-weight:800}.seats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.seat{padding:14px 10px;border:1px solid #99bb9f44;border-radius:12px;background:#0c281f;display:grid;gap:6px}.seat span{color:#b5c2b4;font-size:13px}.game{max-width:1200px;margin:auto;padding:16px 20px}.topbar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;color:#c5d7c6;font-size:14px}.chip{border:1px solid #d0b47562;border-radius:999px;padding:7px 13px;background:#0b271f}.table{position:relative;display:grid;grid-template-columns:minmax(120px,1fr) 2fr minmax(120px,1fr);grid-template-rows:78px minmax(180px,1fr) 50px;align-items:center;min-height:350px;margin-top:14px;background:radial-gradient(ellipse at center,#256b4d,#173e2d 75%);border:9px solid #735b36;outline:2px solid #362c1c;border-radius:48% / 33%;box-shadow:inset 0 0 50px #041b13aa,0 12px 20px #0003;padding:14px 22px}.op{display:flex;align-items:center;gap:8px;padding:10px;border-radius:12px;min-width:0;background:#0b271fbd;border:1px solid #ffffff20}.op.active{outline:2px solid #edc16e;box-shadow:0 0 18px #e9cd6f50}.op strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;font-size:14px}.avatar{height:36px;width:36px;border-radius:50%;display:grid;place-items:center;color:#e6c37b;background:#233f34;border:1px solid #c3a362;flex:none;font-weight:800}.count{font-size:12px;color:#c5d1c5}.backs{display:flex;flex:none;margin-left:auto}.backs i{width:13px;height:22px;background:repeating-linear-gradient(45deg,#dfc9a3,#dfc9a3 1px,#9b4239 2px,#9b4239 4px);border:1px solid #f2dfac;border-radius:3px;margin-left:-7px}.op1{grid-column:1;grid-row:2}.op2{grid-column:2;grid-row:1;justify-self:center}.op3{grid-column:3;grid-row:2}.center{grid-column:2;grid-row:2;text-align:center}.turn{font-size:20px;font-weight:800;color:#e8dbc2;margin:4px 0 12px}.turn.mine{color:#f9d27e}.tablelabel{color:#d3dbc8;font-size:13px}.tablecards{display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:3px;min-height:100px}.empty{color:#c5d2bb;font-weight:700;border:1px dashed #c4d6b050;border-radius:15px;padding:30px 30px}.empty small{font-weight:400}.history{grid-column:1/-1;grid-row:3;text-align:center;color:#c9d7bb;font-size:12px;line-height:1.4}.handarea{padding:14px 4px 0}.handtop{display:flex;justify-content:space-between;align-items:center;color:#bed2bf}.handtop strong{color:#f1e2c2}.hand{display:flex;justify-content:center;align-items:center;gap:0;padding:26px 0 16px;min-height:130px}.card{position:relative;width:clamp(48px,6.8vw,78px);height:clamp(72px,10.2vw,112px);color:#18212a;border-radius:8px;background:linear-gradient(154deg,#fffdf5,#f1ead7);border:1px solid #d2c7ac;box-shadow:1px 4px 7px #0006;flex-shrink:0;display:flex;flex-direction:column;align-items:flex-start;text-align:left;padding:7px;transition:transform .15s;overflow:hidden}.card.red{color:#b52035}.card span{font-size:clamp(17px,2.2vw,26px);line-height:1;font-weight:850}.card b{align-self:center;font-size:clamp(24px,3.5vw,40px);line-height:1.15;margin-top:auto;margin-bottom:auto}.card small{align-self:flex-end;font-weight:750;font-size:12px}.hand .card{margin-left:-8px}.hand .card:first-child{margin-left:0}.hand .card.chosen{transform:translateY(-18px);outline:3px solid #f1c568;border-color:#d29e3a}.hand .card:hover{transform:translateY(-8px)}.hand .card.chosen:hover{transform:translateY(-18px)}.tablecards .card{width:clamp(43px,5vw,68px);height:clamp(61px,7vw,90px);pointer-events:none;padding:5px}.tablecards .card b{font-size:25px}.tablecards .card span{font-size:19px}.controls{display:flex;justify-content:center;gap:9px;flex-wrap:wrap}.controls button{min-height:43px}.message{text-align:center;min-height:23px;margin:11px;color:#b6cbbd;font-size:14px}.winner{position:absolute;z-index:3;inset:36px;display:grid;place-content:center;text-align:center;background:#122c24ee;border:1px solid #d8bb72;border-radius:30px;box-shadow:0 12px 32px #0008}.winner h2{font-size:clamp(25px,4vw,40px);color:#f4ce76}.winner p{color:#d3d9c6}dialog{max-width:600px;width:90%;color:#edf3e6;background:#163a2d;border:1px solid #c9a866;border-radius:17px;padding:24px}dialog::backdrop{background:#0009}dialog li{margin:10px 0;line-height:1.4}footer{text-align:center;color:#9ab6a6;font-size:13px;padding:12px}.roomhead{display:flex;align-items:center;gap:8px}@media(max-width:700px){header{padding:12px 14px}header h1{font-size:18px}.lobby{margin:2vh auto;padding:14px}.panels{grid-template-columns:1fr}.panel{padding:18px}.game{padding:10px 8px}.table{border-width:5px;border-radius:36px;grid-template-columns:1fr 1.4fr 1fr;grid-template-rows:65px 175px 50px;padding:10px 6px;min-height:290px}.backs{display:none}.op{padding:6px;gap:5px}.op strong{max-width:75px;font-size:12px}.avatar{width:25px;height:25px;font-size:12px}.count{font-size:11px}.turn{font-size:16px}.tablecards{gap:2px}.tablecards .card{width:40px;height:58px}.tablecards .card span{font-size:15px}.tablecards .card b{font-size:20px}.tablecards .card small{font-size:10px}.hand{justify-content:flex-start;overflow-x:auto;padding:26px 4px 18px}.hand .card{margin-left:-5px;width:51px;height:76px}.hand .card b{font-size:27px}.seats{grid-template-columns:1fr 1fr}.controls button{padding:10px 14px}.room-code{font-size:28px}.winner{inset:22px}.topbar{font-size:12px}}
.room-options{border:1px solid #64806a70;background:#0f2b22;padding:12px;margin:0 0 16px;border-radius:12px}.room-options summary{font-weight:750;color:#e6c37b;cursor:pointer;margin-bottom:8px}.room-options label{font-size:14px;display:block}.room-options input{width:100%;margin:7px 0}.room-options .count-option{display:flex;align-items:center;gap:10px;margin:14px 0 6px;cursor:pointer}.room-options .count-option input{width:20px;height:20px;margin:0;flex:none;accent-color:#ecc16b;cursor:pointer}.room-options small{color:#c6d2c3;display:block;line-height:1.4}.clock{display:flex;gap:8px;align-items:center;border:1px solid #6cbd8b66;border-radius:999px;background:#102f24;padding:7px 10px;font-size:14px;font-weight:750;color:#d4e9d5}.clock.own{color:#f4ce76;border-color:#e6b86f}.clock.urgent{color:#ffa79c;border-color:#f28a78}.clock-track{width:62px;height:7px;background:#0005;border-radius:99px;overflow:hidden}.clock-track i{display:block;height:100%;background:#dccc8c;transition:width .2s linear}.clock.urgent .clock-track i{background:#fa8d75}.arena{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.online.game{max-width:1440px}.online .arena{grid-template-columns:minmax(0,1fr) 275px}.play-area{min-width:0}.online .table{grid-template-columns:minmax(92px,1fr) 2fr minmax(92px,1fr);padding:12px 14px}.online .op strong{max-width:105px}.online .backs{display:none}.online .hand{overflow-x:auto;justify-content:flex-start}.online .hand .card{width:clamp(45px,5.3vw,70px);height:clamp(72px,8vw,103px);margin-left:-7px}.online .hand .card:first-child{margin-left:0}.online .tablecards .card{width:clamp(42px,4.3vw,62px);height:clamp(65px,6vw,88px)}.chat-panel{background:#16382d;border:1px solid #64806a65;border-radius:16px;min-width:0;display:flex;flex-direction:column;padding:15px;margin-top:14px;height:420px}.chat-panel h3{margin:0 0 12px;font-size:18px;display:flex;align-items:center;justify-content:space-between;color:#f0dfbd}.chat-panel h3 small{font-size:12px;color:#c2d5c2}.chat-log{flex:1;min-height:130px;overflow:auto;display:flex;flex-direction:column;gap:9px;padding:6px 3px}.chat-msg{background:#102b22;border:1px solid #ffffff12;border-radius:9px;padding:8px 10px;font-size:14px;line-height:1.35;color:#f5f2e8;overflow-wrap:anywhere}.chat-msg.self{background:#315e3d;border-color:#8ab47855}.chat-who{display:block;font-size:12px;color:#c1d7b9;margin-bottom:4px;font-weight:750}.chat-empty{font-size:14px;color:#a8c2ad;line-height:1.4}.chat-form{display:flex;gap:6px;margin-top:10px}.chat-form input{min-width:0;width:100%;background:#0c281e;color:white;border:1px solid #71927c;border-radius:8px;padding:11px;margin:0}.chat-form button{padding:10px 12px}.chat-error{font-size:12px;color:#ffb398;min-height:15px;display:block;margin-top:5px}.wait-chat{height:260px}.chop-flash{z-index:5;position:absolute;top:35%;left:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;width:min(87%,440px);background:linear-gradient(135deg,#1c2e1df5,#532f18f5);border:2px solid #efcc76;border-radius:20px;padding:17px 18px;box-shadow:0 0 35px #f3c969,0 8px 25px #0007;color:#fff4c8}.chop-flash span{display:block;color:#f2d08b;font-size:15px}.chop-flash strong{font-size:clamp(24px,4vw,39px);font-weight:900;display:block;line-height:1.1;margin:5px 0;text-shadow:0 2px 4px #000}.chop-symbols{font-size:27px;letter-spacing:7px;color:#facc75}.burstIn{animation:chop .45s cubic-bezier(.16,.8,.37,1.15),glow 1.8s ease-out} .tablecards.chopped{animation:cardflash .85s ease-out both}@keyframes cardflash{0%{filter:brightness(2.1) drop-shadow(0 0 16px #ffdb64)}100%{filter:brightness(1) drop-shadow(0 0 0 transparent)}}@keyframes chop{0%{opacity:0;transform:translate(-50%,-50%) scale(.45)}65%{opacity:1;transform:translate(-50%,-50%) scale(1.07)}100%{transform:translate(-50%,-50%) scale(1)}}@keyframes glow{0%{box-shadow:0 0 65px #ffe2a2}100%{box-shadow:0 0 15px #e8b95a80}}@media(max-width:1000px){.online .arena{grid-template-columns:minmax(0,1fr)}.chat-panel{height:260px;margin-top:0}.online .hand{justify-content:flex-start}.online .table{padding:10px 8px}.online .table .op strong{max-width:85px}}@media(max-width:700px){.online .table{grid-template-columns:1fr 1.4fr 1fr}.online .hand .card{width:51px;height:76px}.online .tablecards .card{width:40px;height:58px}.online .table .op strong{max-width:65px}.clock-track{width:40px}.chat-panel{height:230px;padding:12px}.chat-form input{font-size:16px}}@media(prefers-reduced-motion:reduce){.burstIn,.tablecards.chopped{animation:none}.clock-track i{transition:none}}
.seat{min-height:132px;align-content:start}.seat-tag{font-size:11px!important;letter-spacing:.06em;font-weight:800;color:#c6d2c3!important}.seat-tag.bot-tag{color:#f3cd75!important}.seat.closed{background:#0e231d;border-style:dashed;border-color:#81927c45;color:#9caa9b}.seat.empty-seat{border-style:dashed}.slot-btn{padding:7px 7px;font-size:13px;min-height:32px;width:100%;margin-top:2px}#waitTimeout{display:inline-block;margin-bottom:12px}.seat-summary{font-weight:750;color:#ecd092!important}.table.two .op2{min-width:145px}.table.two .center{grid-column:1/-1}.table.two .center .tablecards{max-width:660px;margin:auto}
.point-inputs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.room-rules{font-size:14px;color:#ecd092!important}.handarea{border:2px solid transparent;border-radius:16px;margin-top:12px;padding:14px 12px 0;transition:border-color .2s,background .2s,box-shadow .2s}.handarea.my-turn{border-color:#f2c86f;background:#e4b44a0d;box-shadow:0 0 24px #f3c35936}.handarea.my-turn .handtop strong{color:#ffdc83}.handarea.danger-turn{border-color:#ff625c;background:#b7322c22;box-shadow:0 0 26px #ff534e66}.handarea.danger-turn .handtop strong{color:#ffaaa4}.my-result{font-size:14px;color:#f1cf83;margin:6px 0 0;min-height:0}.my-result:empty{display:none}.op.placed{opacity:.65;border-style:dashed}.score-panel{border:1px solid #64806a65;background:#16362c;border-radius:14px;padding:13px 16px;margin-top:12px}.score-title{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}.score-title small,.score-panel>small{color:#b7cbb9;font-size:12px}.score-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;margin:10px 0}.score-row,.result-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid #ffffff17;border-radius:9px;background:#0c2c22;font-size:14px}.score-row.me{border-color:#d5b76b77}.score-row span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.score-row strong,.result-row strong{white-space:nowrap}.positive{color:#aee6b0}.negative{color:#ffaaa4}.result-list{width:min(480px,75vw);margin:10px auto;display:grid;gap:5px}.winner{overflow:auto;inset:16px}.winner h2{margin:0;font-size:clamp(22px,3.4vw,34px)}.winner p{margin:5px 0}.result-row{background:#0d251d}.winner #next{margin-top:8px}.winner #next[hidden]{display:none!important}@media(max-width:700px){.handarea{padding:10px 5px 0}.score-list{grid-template-columns:1fr 1fr}.score-row{font-size:12px;padding:7px}.result-list{width:100%}.winner{inset:10px;padding:10px}.result-row{font-size:13px;padding:5px 7px}}
.round-ledger{margin-top:14px;border-top:1px solid #ffffff16;padding-top:10px}.round-ledger summary{font-weight:750;color:#ecd092;cursor:pointer}.ledger-scroll{max-height:250px;overflow:auto;border:1px solid #ffffff20;border-radius:9px;margin:9px 0}.ledger{border-collapse:collapse;width:100%;font-size:14px;text-align:right}.ledger th,.ledger td{padding:8px 10px;border-bottom:1px solid #ffffff10;min-width:72px;white-space:nowrap}.ledger th:first-child{text-align:left;position:sticky;left:0;background:#1d3b2d;z-index:1}.ledger thead th{position:sticky;top:0;background:#224435;color:#f1dfba;z-index:2}.ledger thead th:first-child{z-index:3}.ledger .current-round{background:#b6a06512;color:#f0d399}.ledger tfoot th,.ledger tfoot td{position:sticky;bottom:0;background:#254b38;font-weight:850;color:#fff7dc}.ledger tfoot .positive{color:#aee6b0}.ledger tfoot .negative{color:#ffaaa4}@media(max-width:700px){.ledger{font-size:13px}.ledger th,.ledger td{padding:7px 8px}.ledger-scroll{max-height:220px}}
`;
function page(){
 return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tiến Lên Miền Nam</title><style>'+CSS+'</style></head><body>'+BODY+'<script>'+Engine.toString()+';('+Client.toString()+')();</script></body></html>';
}
const BODY=`<header><div><h1>♠ Tiến Lên Miền Nam</h1><span>Trò chơi bài giải trí</span></div><button class="subtle" id="rules">Luật chơi</button></header>
<main><div id="lobby" class="lobby"><div id="lobbyActions"><div class="hero"><div class="suits">♠ ♥ ♣ ♦</div><h2>Vào bàn, đánh hết bài.</h2><p>Chơi với bạn bè hoặc luyện tập với 3 đối thủ máy.</p></div><div class="panels"><article class="panel"><h3>Chơi cùng bạn bè</h3><p>Tạo phòng riêng 2–4 ghế, mời bạn hoặc thêm bot. Mỗi người chỉ thấy bài của mình.</p><label for="playerName">Tên của bạn</label><input id="playerName" maxlength="24" placeholder="Nhập tên" value="Người chơi"><details class="room-options" open><summary>Tùy chọn phòng</summary><label for="timeoutSeconds">Thời gian mỗi lượt (giây)</label><input id="timeoutSeconds" type="number" min="0" max="180" step="1" value="30" inputmode="numeric"><small>10–180 giây; nhập 0 để tắt. Hết giờ sẽ tự bỏ lượt hoặc tự đánh khi mở vòng.</small><div class="point-inputs"><div><label for="blackPoints">Điểm chặt heo đen ♠ ♣</label><input id="blackPoints" type="number" min="0" max="100" value="1" step="1"></div><div><label for="redPoints">Điểm chặt heo đỏ ♥ ♦</label><input id="redPoints" type="number" min="0" max="100" value="2" step="1"></div></div><small>Điểm mỗi lá heo, chỉ để xếp hạng giải trí.</small><label class="count-option" for="showOpponentCounts"><input id="showOpponentCounts" type="checkbox" checked><span>Hiện số lá bài còn lại của đối phương</span></label><small>Nếu bỏ chọn, tất cả người chơi chỉ thấy số lá của mình; bài đã đánh và kết quả ván vẫn hiển thị.</small></details><button class="primary" id="create">Tạo phòng</button><div class="divider">hoặc nhập mã phòng</div><div class="joinrow"><input id="joinCode" maxlength="6" placeholder="MÃ PHÒNG" autocapitalize="characters"><button class="green" id="join">Tham gia</button></div><button class="subtle" id="resume" hidden style="margin-top:10px">Nối lại phòng</button></article><article class="panel"><h3>Luyện tập</h3><p>Đấu với 3 bot, gợi ý bài hợp lệ và bắt đầu ván mới bất cứ lúc nào.</p><button class="primary" id="solo">Chơi ngay</button><p>13 lá mỗi người · 52 lá · Không tiền cược</p></article></div></div><section class="panel" id="waiting" hidden><h2>Phòng đang chờ</h2><div class="row"><div class="room-code" id="waitCode"></div><button class="subtle" id="copy">Sao chép mã</button></div><p>Gửi mã phòng cho bạn bè. Chủ phòng có thể thêm bot hoặc đóng ghế trống.</p><p id="seatSummary" class="seat-summary"></p><div class="seats" id="seats"></div><p id="waitHint"></p><span id="waitTimeout" class="chip"></span><p id="waitRules" class="room-rules"></p><div class="row"><button class="primary" id="start">Bắt đầu ván</button><button class="subtle" id="leave">Rời phòng</button></div><aside class="chat-panel wait-chat" id="waitChat"><h3>Chat phòng</h3><div class="chat-log" id="waitChatList" role="log" aria-live="polite"></div><form class="chat-form" id="waitChatForm"><input id="waitChatInput" aria-label="Tin nhắn phòng" placeholder="Nhập tin nhắn..." maxlength="240" autocomplete="off"><button class="green" type="submit">Gửi</button></form><span id="waitChatError" class="chat-error" role="status"></span></aside></section><p id="lobbyError" class="lobbyError" role="alert"></p></div>
<section class="game" id="game" hidden><div class="topbar"><div class="row"><button class="subtle" id="back">Về sảnh</button><span class="chip" id="modeLabel"></span><span id="round"></span><div id="clock" class="clock" hidden><span id="clockTime"></span><div class="clock-track"><i id="clockBar"></i></div></div></div><div class="roomhead" id="roomHead" hidden><span id="roomCode"></span><button class="subtle" id="copyGame">Chép mã</button></div></div><div class="arena"><div class="play-area"><div class="table" id="tableBoard"><div id="op1" class="op op1"></div><div id="op2" class="op op2"></div><div id="op3" class="op op3"></div><div class="center"><div id="turnLabel" class="turn"></div><div id="tablelabel" class="tablelabel"></div><div id="tablecards" class="tablecards"></div></div><div id="history" class="history"></div><div id="chopFlash" class="chop-flash" hidden aria-live="polite"><span id="chopName"></span><strong id="chopText"></strong><div class="chop-symbols">♠ ♦ ♣ ♥</div></div><div class="winner" id="winner" hidden><h2 id="winnerName"></h2><p>Ván đấu đã kết thúc</p><div id="resultList" class="result-list"></div><button id="next" class="primary">Chơi ván mới</button></div></div><div class="handarea" id="handArea"><div class="handtop"><strong>BÀI CỦA BẠN</strong><span id="selection"></span><span id="handCount"></span></div><p id="myResult" class="my-result"></p><div class="hand" id="hand"></div><div class="controls"><button id="hint" class="subtle">Gợi ý</button><button id="clear" class="subtle">Bỏ chọn</button><button id="pass" class="green">Bỏ lượt</button><button id="play" class="primary">Đánh bài</button></div><div id="message" class="message" role="status"></div></div><section class="score-panel"><div class="score-title"><strong>Bảng điểm</strong><small id="scoreRule"></small></div><div id="scoreList" class="score-list"></div><small>Tổng điểm (điểm ván này)</small><details class="round-ledger" open><summary>Điểm qua từng ván</summary><div class="ledger-scroll"><table class="ledger"><thead id="roundScoreHead"></thead><tbody id="roundScoreBody"></tbody><tfoot id="roundScoreFoot"></tfoot></table></div><small>Điểm ván = điểm hạng + điểm chặt heo.</small></details></section></div><aside class="chat-panel" id="gameChat" hidden><h3>Chat phòng <small id="chatCount">4 ghế</small></h3><div id="gameChatList" class="chat-log" role="log" aria-live="polite"></div><form id="gameChatForm" class="chat-form"><input id="gameChatInput" aria-label="Tin nhắn phòng" placeholder="Nhập tin nhắn..." maxlength="240" autocomplete="off"><button class="green" type="submit">Gửi</button></form><span id="gameChatError" class="chat-error" role="status"></span></aside></div></section></main>
<dialog id="rulesDialog"><h2>Luật bàn này</h2><p id="dialogRule"></p><ul><li>2–4 người hoặc bot, mỗi người 13 lá; bài dư không sử dụng. Thứ tự: 3 đến A, rồi 2; chất ♠ &lt; ♣ &lt; ♦ &lt; ♥.</li><li>Ván đầu người có lá nhỏ nhất đã chia (3♠ nếu có) mở lượt và phải đánh chứa lá đó. Ván sau người thắng mở lượt.</li><li>Đánh bài lẻ, đôi, sám, tứ quý, sảnh từ 3 lá và đôi thông từ 3 đôi. Sảnh và đôi thông không chứa 2.</li><li>Chặn cùng loại/cùng số lá bằng giá trị lá cao nhất. Ba đôi thông chặt một 2; tứ quý chặt một 2 hoặc ba đôi thông; bốn đôi thông chặt một/đôi 2, ba đôi thông hoặc tứ quý.</li><li>Bỏ lượt thì đợi vòng mới. Khi mọi người bỏ, bài trên bàn được xóa và người đánh cuối mở vòng mới; nếu đã về đích, người còn bài kế tiếp được mở.</li><li>Chơi đến khi xếp hết hạng: nhất +2, nhì +1, ba −1, chót −2. Bàn ít hơn 4 người, người cuối vẫn −2. Ai còn nguyên 13 lá khi có người về nhất thì thua trắng, đồng hạng chót −4 và dừng đánh. Điểm chặt heo đen/đỏ theo cài đặt phòng, mỗi lá chuyển từ người bị chặt đến người chặt.</li><li>Chủ phòng có thể đặt 10–180 giây mỗi lượt hoặc tắt giới hạn. Hết giờ khi chặn sẽ tự bỏ lượt; khi mở vòng sẽ tự đánh lá nhỏ hợp lệ.</li><li>Chủ phòng có thể hiện hoặc ẩn số lá đối phương; số lá của mình, lượt, bài đã đánh và kết quả vẫn hiển thị.</li><li>Không tính tới trắng thắng ngay, thối heo/đền bài hay tiền cược; điểm chỉ dùng xếp hạng.</li></ul><button class="primary" id="closeRules">Đã hiểu</button></dialog><footer>Tiến Lên Miền Nam · Chơi giải trí, không cá cược</footer>`;
export {Engine, api, view};
export default {async fetch(req,env){const u=new URL(req.url);if(u.pathname.startsWith('/api/'))return api(req,env);if(u.pathname==='/')return new Response(page(),{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});return new Response('Not found',{status:404})}};

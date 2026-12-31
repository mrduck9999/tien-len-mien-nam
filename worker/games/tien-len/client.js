import {Engine} from './engine.js';
export function Client(){
 const E=Engine(),$=id=>document.getElementById(id);let mode='',g=null,you=0,picked=new Set(),room=null,busy=false,botTimer=null,poll=null,epoch=0,latest=-1,gameRev=-1,clockOffset=0,deadline=null,cinemaKey='',cinemaTimer=null,videoStarted=false,cinemaGeneration=0,previousFocus=null,reactionKey='',extraAutoKey='',soloExtraKey='',soloExtraDeadline=null,editRecord=null,chatSeen=-1,chatBusy=false,chatTarget=null,pollPending=false,directoryPending=false,passwordTarget=null;
 const names=['Bạn','Minh','Linh','Phong'];
 function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function card(c,select=false){const red=E.suit(c)>=2,l=E.label(c);return '<button class="card '+(red?'red ':'')+(picked.has(c)&&select?'chosen':'')+'" '+(select?'data-card="'+c+'" aria-pressed="'+picked.has(c)+'"':'tabindex="-1"')+' aria-label="'+l+'"><span>'+l.slice(0,-1)+'</span><b>'+l.slice(-1)+'</b><small>'+l+'</small></button>'}
 function status(msg,bad=false){$('message').textContent=msg;$('message').classList.toggle('error',bad)}
 function toggleGame(on){$('lobby').hidden=on;$('game').hidden=!on}
 function updateClock(){
  const el=$('clock'),own=!!(g&&g.winner===null&&g.turn===you&&!g.placements?.[you]);$('handArea').classList.toggle('my-turn',own);$('handArea').classList.remove('danger-turn');
  const extra=!!g&&E.isExtra(g,g.turn)&&g.winner===null;
  if(mode==='solo'&&extra&&own){const key=g.round+':'+g.seq+':'+g.turn;if(soloExtraKey!==key){soloExtraKey=key;soloExtraDeadline=Math.max(Date.now(),g.chop?.cinemaEnd||0)+15000}}
  else if(mode==='solo'){soloExtraKey='';soloExtraDeadline=null}
  const due=mode==='solo'?soloExtraDeadline:deadline,seconds=mode==='solo'?15:(room?.turnSeconds||room?.timeoutSeconds||30);
  if(!due||!g||g.winner!==null){el.hidden=true;return}
  const left=Math.max(0,Math.ceil((due-Math.max(now(),g.chop?.cinemaEnd||0))/1000));el.hidden=false;$('clockTime').textContent=(extra?'Lượt thêm · ':'')+left+' giây';
  el.classList.toggle('urgent',left<=5);el.classList.toggle('own',own);$('handArea').classList.toggle('danger-turn',own&&left<=5);
  $('clockBar').style.width=Math.max(0,Math.min(100,left/seconds*100))+'%';
  if(left===0&&own){$('play').disabled=true;$('pass').disabled=true;if(mode==='solo'&&extra&&!cinemaEvent()){soloExtraDeadline=null;try{E.move(g,you,[],true,true);picked.clear();render();scheduleBot()}catch(e){status(e.message,true)}}}
 }

 function now(){return Date.now()+(mode==='room'?clockOffset:0)}
 function cinemaEvent(){const c=g?.chop;return c&&c.round===g.round&&Number.isFinite(c.cinemaStart)&&Number.isFinite(c.cinemaEnd)&&c.cinemaEnd>now()?c:null}
 function stopCinema(){
  if(!cinemaKey)return;cinemaKey='';cinemaGeneration++;clearTimeout(cinemaTimer);cinemaTimer=null;videoStarted=false;
  const v=$('threePairsVfx');v.pause();v.hidden=true;try{v.currentTime=0}catch{}
  $('chopCinema').hidden=true;document.body.classList.remove('chop-cinema-active');
  for(const el of document.body.children)if(el.id!=='chopCinema'&&el.tagName!=='SCRIPT')el.inert=false;
  try{previousFocus?.focus({preventScroll:true})}catch{}previousFocus=null;
 }
 function showChop(){
  const c=cinemaEvent();if(!c){if(cinemaKey){stopCinema();return true}return false}
  const key=mode+':'+(room?.code||'solo')+':'+c.round+':'+c.seq;
  const e=$('chopCinema'),v=$('threePairsVfx'),fallback=$('cinemaFallback');
  if(key!==cinemaKey){
   stopCinema();cinemaKey=key;cinemaGeneration++;videoStarted=false;
   previousFocus=document.activeElement;for(const d of document.querySelectorAll('dialog[open]'))d.close();
   document.body.classList.add('chop-cinema-active');for(const el of document.body.children)if(el!==e&&el.tagName!=='SCRIPT')el.inert=true;
   $('cinemaPlayer').textContent=g.players[c.i]?.name||'';$('cinemaTitle').textContent=c.text;
   $('cinemaPoints').textContent=c.points?'+'+c.points+' điểm · '+(g.players[c.victim]?.name||''):'Chặt heo!';
   const media=c.kind==='three-pairs'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&!!v.canPlayType('video/webm; codecs="vp9"');
   fallback.hidden=media;v.hidden=true;e.hidden=false;e.focus({preventScroll:true});
   // Black lead-in; preload during the shared 1.1-second countdown. Never wait for decoding to unblock turns.
   if(media){const generation=cinemaGeneration;v.onerror=()=>{if(generation===cinemaGeneration)fallback.hidden=false};if(!v.hasAttribute('src')){v.preload='auto';v.src=v.dataset.src;}if(v.error)fallback.hidden=false;}

  }
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){v.pause();v.hidden=true;fallback.hidden=false;}
  const serverNow=now(),remaining=Math.max(0,c.cinemaEnd-serverNow);
  $('cinemaProgress').style.width=(100*Math.max(0,Math.min(1,(serverNow-c.at)/(c.cinemaEnd-c.at))))+'%';
  if(!videoStarted&&serverNow>=c.cinemaStart&&c.kind==='three-pairs'&&v.hasAttribute('src')&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   videoStarted=true;const generation=cinemaGeneration;
   const active=()=>generation===cinemaGeneration&&!!cinemaEvent();
   const fail=()=>{if(active()){v.hidden=true;fallback.hidden=false}};
   const reveal=()=>{if(active()){v.hidden=false;fallback.hidden=true}};
   v.onerror=fail;v.onended=fail;v.onplaying=reveal;
   const begin=()=>{if(!active())return;try{v.currentTime=Math.max(0,Math.min(7.92,(now()-c.cinemaStart)/1000));v.play()?.catch(fail)}catch{fail()}};
   if(v.readyState>=1)begin();else v.addEventListener('loadedmetadata',begin,{once:true});
  }
  clearTimeout(cinemaTimer);cinemaTimer=setTimeout(()=>{if(!cinemaEvent()){stopCinema();if(g)render();if(mode==='solo')scheduleBot()}else showChop()},Math.min(remaining,80));
  return false;
 }
 function clearReactions(){
  reactionKey='';for(const id of ['actorReaction','targetReaction']){$(id).hidden=true;$(id).removeAttribute('data-seat')}
 }
 function reactionAnchor(seat){
  if(seat===you)return $('handArea').querySelector('.handtop');
  const n=g.players.length,offset=(seat-you+n)%n,mapping=n===2?[null,1,null]:n===3?[1,null,2]:[1,2,3],k=mapping.indexOf(offset);
  return k>=0?$('op'+(k+1)):null;
 }
 function clearRankReactions(){for(let i=0;i<4;i++){const el=$('rankReaction'+i);if(el)el.hidden=true}}
 function showRankReactions(){
  const layer=$('seatReactionLayer');if(!layer||!g||cinemaEvent()){clearRankReactions();return}
  const ts=now(),rect=layer.getBoundingClientRect();
  for(let i=0;i<4;i++){
   let el=$('rankReaction'+i);
   const r=(g.rankReactions||[]).find(v=>v.seat===i&&v.round===g.round&&ts>=v.at&&ts<v.until),anchor=r&&reactionAnchor(i);
   if(!r||!anchor||anchor.hidden){if(el)el.hidden=true;continue}
   if(!el){el=document.createElement('div');el.id='rankReaction'+i;el.className='seat-reaction rank-reaction';el.hidden=true;el.append(document.createElement('img'),document.createElement('span'));layer.append(el)}
   const a=anchor.getBoundingClientRect(),label=r.kind==='rank-win'?'Về nhất!':'Về chót!';
   el.dataset.kind=r.kind==='rank-win'?'smile':'cry';el.dataset.seat=String(i);el.dataset.rankKind=r.kind;
   el.style.left=Math.min(rect.width-40,Math.max(40,a.left-rect.left+a.width/2))+'px';el.style.top=(a.top-rect.top+a.height/2+(i===you?-25:0))+'px';
   const img=el.querySelector('img'),src='/effects/reaction-v1/'+r.image+(r.image==='smile_2'?'.png':'.jpg');
   if(img.getAttribute('src')!==src){img.src=src;img.alt=label}
   const cap=g.players[i].name+' · '+label,span=el.querySelector('span');if(span.textContent!==cap)span.textContent=cap;el.hidden=false;
  }
 }
 function showReactions(){
  showRankReactions();
  const r=g?.reaction,ts=now();
  if(!r||r.round!==g.round||cinemaEvent()||ts<r.at||ts>=r.until||!g.players[r.actor]||!g.players[r.target]){clearReactions();return}
  const key=mode+':'+(room?.code||'solo')+':'+r.round+':'+r.seq;
  if(key!==reactionKey)reactionKey=key;
  const layer=$('seatReactionLayer').getBoundingClientRect();
  for(const [id,seat,kind,file,label] of [
   ['actorReaction',r.actor,r.kind==='counter'?'counter':'smile',r.kind==='counter'?'supr_1':'smile_1',r.kind==='counter'||g.chop?.pig===false?'Chặt đè!':'Chặt heo!'],
   ['targetReaction',r.target,'cry',ts-r.at<1700?'cry_1':'cry_2',r.kind==='counter'||g.chop?.pig===false?'Bị chặt đè!':'Bị chặt heo!']
  ]){
   const el=$(id),anchor=reactionAnchor(seat);if(!anchor||anchor.hidden){el.hidden=true;continue}
   const a=anchor.getBoundingClientRect();el.dataset.kind=kind;el.dataset.seat=String(seat);
   // Anchor to the real seat; your own badge stays above your card row.
   el.style.left=Math.min(layer.width-40,Math.max(40,a.left-layer.left+a.width/2))+'px';
   el.style.top=(a.top-layer.top+a.height/2+(seat===you?-25:0))+'px';
   const img=el.querySelector('img'),src='/effects/reaction-v1/'+file+'.jpg';
   if(img.getAttribute('src')!==src){img.src=src;img.alt=label;}
   const text=el.querySelector('span'),caption=g.players[seat].name+' · '+label;if(text.textContent!==caption)text.textContent=caption;
   el.hidden=false;
  }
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
 setInterval(()=>{updateClock();showReactions()},120);window.addEventListener('resize',showReactions);

 function fmt(n){return n>0?'+'+n:String(n??0)}
 function instantText(reason){return ({'four-twos':'4 heo','dragon-straight':'Sảnh rồng 13 hạng','five-consecutive-pairs':'5 đôi thông','six-pairs':'6 đôi'})[reason]||''}
 function ruleSummary(r){return 'B='+r.black+' · Heo đỏ '+(r.red??r.black*2)+' · Thối '+(r.rot!==false?'bật':'tắt')+' · Chặt chồng '+(r.stackChops!==false?'bật':'tắt')+' · Đôi 2 '+(r.pairTwoChop?'bật':'tắt')+' · '+(r.showOpponentCounts===false?'Ẩn':'Hiện')+' số lá';}
 function rankText(p){return !p?'Đang chơi':p.instant?(p.rank===1?'Tới trắng':'Thua do tới trắng'):p.white?'Thua trắng':p.rank===1?'Về nhất':p.rank===(g?.players.length||4)?'Về chót':p.rank===2?'Về nhì':'Về ba'}
 function openScoreEdit(record){
  if(cinemaEvent()||mode!=='room'||!room?.host)return;
  editRecord={round:record.round,expected:record.points.slice()};
  $('editRound').textContent=record.round;$('scoreEditError').textContent='';const fields=$('scoreEditFields');fields.replaceChildren();
  g.players.forEach((p,i)=>{const label=document.createElement('label');label.className='score-edit-field';const name=document.createElement('span');name.textContent=p.name;const input=document.createElement('input');input.type='number';input.step='1';input.min='-1000000';input.max='1000000';input.required=true;input.value=record.points[i];label.append(name,input);fields.append(label)});
  $('scoreEditDialog').showModal();
 }
 function openScoreAudit(record){
  const list=$('scoreAuditList');list.replaceChildren();
  for(const ed of record.edits||[]){const row=document.createElement('div');row.className='score-audit-row';row.textContent=(ed.by||'Chủ phòng')+' · '+new Date(ed.at).toLocaleString('vi-VN')+'\n'+g.players.map((p,i)=>p.name+': '+fmt(ed.before[i])+' → '+fmt(ed.after[i])).join('\n');list.append(row);}
  $('scoreAuditDialog').showModal();
 }
 $('scoreEditCancel').onclick=()=>$('scoreEditDialog').close();$('scoreAuditClose').onclick=()=>$('scoreAuditDialog').close();
 $('scoreEditForm').onsubmit=async e=>{e.preventDefault();if(!editRecord||!room?.host||busy||cinemaEvent())return;const values=[...$('scoreEditFields').querySelectorAll('input')].map(x=>Number(x.value));
  if(!values.every(Number.isSafeInteger)||values.reduce((a,b)=>a+b,0)!==0){$('scoreEditError').textContent='Tổng điểm ván phải bằng 0.';return}
  const ref=room,stamp=epoch,record=editRecord;busy=true;
  try{const v=await req('score',{code:room.code,round:record.round,expected:record.expected,points:values},room.token);if(stamp!==epoch||room!==ref)return;$('scoreEditDialog').close();editRecord=null;accept(v)}
  catch(err){if(stamp===epoch)$('scoreEditError').textContent=err.message}
  finally{if(stamp===epoch){busy=false;if(g)render()}}
 };
 function renderScores(){
  const placements=g.placements||[],scores=g.scores||E.totals(g),delta=g.roundPoints||E.deltas(g);
  const root=$('scoreList');root.replaceChildren();
  g.players.forEach((p,i)=>{const row=document.createElement('div');row.className='score-row'+(i===you?' me':'');const n=document.createElement('span');n.textContent=p.name+(i===you?' (Bạn)':'')+' · '+rankText(placements[i]);const v=document.createElement('strong');v.textContent=fmt(scores[i])+' ('+fmt(delta[i])+')';v.className=scores[i]>=0?'positive':'negative';row.append(n,v);root.append(row);});
  const body=$('roundScoreBody'),head=$('roundScoreHead'),foot=$('roundScoreFoot');
  const setRow=(parent,title,vals,cls='',detail=null,record=null)=>{const tr=document.createElement('tr');tr.className=cls+(record?.edited?' edited-row':'');const th=document.createElement('th');th.scope='row';th.textContent=title;tr.append(th);vals.forEach((n,i)=>{const td=document.createElement('td');td.textContent=fmt(n);td.className=n>0?'positive':n<0?'negative':'';if(detail)td.title=detail(i);tr.append(td)});const actions=document.createElement('td');actions.className='ledger-actions';if(record){if(mode==='room'&&room?.host){const b=document.createElement('button');b.className='subtle';b.textContent='Sửa điểm';b.onclick=()=>openScoreEdit(record);actions.append(b)}if(record.edits?.length){const b=document.createElement('button');b.className='subtle';b.textContent='Lịch sử sửa';b.onclick=()=>openScoreAudit(record);actions.append(b)}}tr.append(actions);parent.append(tr)};
  head.replaceChildren();const hr=document.createElement('tr');const h0=document.createElement('th');h0.textContent='Ván';hr.append(h0);g.players.forEach((p,i)=>{const h=document.createElement('th');h.scope='col';h.textContent=p.name+(i===you?' (Bạn)':'');const total=document.createElement('small');total.textContent='('+fmt(scores[i])+')';h.append(total);hr.append(h)});const actionHead=document.createElement('th');actionHead.textContent='Thao tác';hr.append(actionHead);head.append(hr);
  body.replaceChildren();const detail=(rec,i)=>'Hạng '+fmt(rec.rankPoints?.[i])+' · Chặt '+fmt(rec.chopPoints?.[i])+' · Thối '+fmt(rec.rotPoints?.[i])+' · Điều chỉnh '+fmt(rec.scoreAdjustment?.[i]);
  for (const rec of g.scoreHistory||[])setRow(body,'Ván '+rec.round+(rec.instantWin?' · Tới trắng':''),rec.points,'',i=>detail(rec,i),rec);
  if(g.winner===null)setRow(body,'Ván '+g.round+' · đang chơi',delta,'current-round',i=>detail(g,i));
  foot.replaceChildren();setRow(foot,'TỔNG ĐIỂM',scores,'score-total');
  const rp=placements[you];$('myResult').textContent=rp?rankText(rp)+' · '+fmt(rp.points)+' điểm hạng':'';
  $('scoreRule').textContent=ruleSummary(g.rules||room?.rules||{black:1,red:2});
  if(g.winner!==null){
   const entries=g.players.map((p,i)=>({p,i,r:placements[i]})).sort((a,b)=>(a.r?.rank??99)-(b.r?.rank??99));const list=$('resultList');list.replaceChildren();
   for(const {p,i,r} of entries){const row=document.createElement('div');row.className='result-row';const n=document.createElement('span');n.textContent=rankText(r)+' · '+p.name;const v=document.createElement('strong');v.textContent=fmt(delta[i])+' điểm';v.className=delta[i]>=0?'positive':'negative';row.append(n,v);list.append(row);}
  }
 }
 function render(){
  if(!g)return;toggleGame(true);$('queueWaiting').hidden=true;$('gameChat').hidden=mode!=='room';$('game').classList.toggle('online',mode==='room');$('round').textContent='Ván '+g.round;$('modeLabel').textContent=mode==='solo'?'Luyện tập · 3 bot':'Phòng '+room.code;$('roomHead').hidden=mode==='solo';if(room)$('roomCode').textContent=room.code;
  const queued=mode==='room'?(room?.queueCount||0):0;
  $('roomQueueStatus').hidden=!queued;$('roomQueueStatus').textContent=queued?'Có '+queued+' người đang chờ thay bot ở ván sau.':'';
  const rosterNotice=mode==='room'&&room?.rosterReset;
  $('rosterResetNotice').hidden=!rosterNotice;$('rosterResetNotice').textContent=rosterNotice?'Đã thay '+rosterNotice.replaced+' bot bằng người chơi thật. Bảng điểm và lịch sử trận mới bắt đầu từ 0.':'';
  const showCounts=mode!=='room'||room?.rules?.showOpponentCounts!==false;const counts=g.counts||g.hands.map(h=>h.length);const num=g.players.length;renderScores();
  $('chatCount').textContent=num+' ghế';$('tableBoard').classList.toggle('two',num===2);
  const mapping=num===2?[null,1,null]:num===3?[1,null,2]:[1,2,3];
  for(let k=1;k<=3;k++){const el=$('op'+k),offset=mapping[k-1];el.hidden=offset===null;if(offset===null)continue;const i=(you+offset)%num,pass=g.passed.includes(i);el.classList.toggle('active',g.turn===i&&g.winner===null);el.classList.toggle('placed',!!g.placements?.[i]);el.innerHTML='<div class="avatar">'+esc(g.players[i].name.slice(0,1).toUpperCase())+'</div><div><strong>'+esc(g.players[i].name)+(g.players[i].bot?' · Máy':'')+'</strong><div class="count">'+(g.placements?.[i]?rankText(g.placements[i]):showCounts?counts[i]+' lá ':'Ẩn số lá')+(pass&&!g.placements?.[i]?' · Bỏ lượt':'')+(g.turn===i&&g.winner===null?' · Đang đánh':'')+'</div></div><div class="backs">'+Array.from({length:showCounts?Math.min(5,counts[i]):0},()=>'<i></i>').join('')+'</div>'}
  $('tablecards').innerHTML=g.table.length?g.table.map(c=>card(c)).join(''):'<div class="empty">Bàn trống<br><small>Mở lượt đánh mới</small></div>';
  $('tablelabel').textContent=g.table.length?(g.players[g.last].name+' · '+E.typeName(E.classify(g.table).type)):'Lượt mới';
  $('turnLabel').textContent=g.winner!==null?g.players[g.winner].name+(g.instantWin?' tới trắng!':' về nhất!'):g.placements?.[you]?rankText(g.placements[you])+' · Chờ xếp hạng':g.turn===you?(E.isExtra(g,you)?'Lượt thêm · 4 đôi thông hoặc bỏ lượt':'Đến lượt bạn'):g.players[g.turn].name+(E.isExtra(g,g.turn)?' · lượt thêm':' đang suy nghĩ');
  $('turnLabel').classList.toggle('mine',g.turn===you&&g.winner===null);
  const h=g.hands[you];picked=new Set([...picked].filter(c=>h.includes(c)));
  const extra=E.isExtra(g,you)&&g.turn===you&&g.winner===null,extraKey=extra?g.round+':'+g.seq+':'+you:'';
  if(extra&&extraKey!==extraAutoKey){extraAutoKey=extraKey;const a=E.suggest(g,you);if(a)picked=new Set(a)}else if(!extra)extraAutoKey='';
$('handCount').textContent=h.length+' lá';$('hand').innerHTML=h.map(c=>card(c,true)).join('');
  $('hand').querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{if(cinemaEvent()||g.placements?.[you]||g.winner!==null)return;const c=Number(b.dataset.card);picked.has(c)?picked.delete(c):picked.add(c);render()});
  const locked=!!cinemaEvent(),own=!locked&&g.turn===you&&g.winner===null&&!g.placements?.[you],sel=[...picked],cl=E.classify(sel),ok=!!cl&&E.canPlay(g,you,sel);$('play').disabled=!own||!ok||busy;$('pass').disabled=!own||!g.table.length||busy;$('hint').disabled=!own||busy;$('clear').disabled=locked||!picked.size;
  $('selection').textContent=extra&&!sel.length?'Lượt thêm: chỉ từ 4 đôi thông hoặc bỏ lượt':sel.length?(cl?E.typeName(cl.type)+' · '+sel.length+' lá':'Bộ không hợp lệ'):(g.first&&own?'Lượt đầu phải có '+E.label(g.firstCard??0):'Chọn bài để đánh');
  $('history').textContent=g.winner!==null?'Kết thúc ván.':(g.history||[]).slice(-3).map(x=>x.reset?'Mở lượt mới':x.finish?g.players[x.i].name+' '+(x.white?'thua trắng':'về '+x.rank)+' ('+fmt(x.points)+')':g.players[x.i].name+(x.pass?(x.auto?' hết giờ, tự bỏ lượt':' bỏ lượt'):(x.auto?' tự đánh ':' đánh ')+x.cards.map(E.label).join(' '))).join('  •  ');
  updateClock();showChop();showReactions();renderChat();$('winner').hidden=g.winner===null;if(g.winner!==null){const title=(g.winner===you?'Bạn':g.players[g.winner].name)+(g.instantWin?' tới trắng!':' về nhất!'),reason=g.instantWin?'Có '+instantText(g.instantWin)+' ngay khi chia bài. Mỗi người còn lại −'+(2*(g.rules?.black??1))+' điểm; người thắng +'+(2*(g.rules?.black??1)*(g.players.length-1))+' điểm.':'Ván đấu đã kết thúc';if($('winnerName').textContent!==title)$('winnerName').textContent=title;if($('winnerReason').textContent!==reason)$('winnerReason').textContent=reason;$('next').hidden=mode==='room'&&!room.host;$('next').disabled=locked;$('next').textContent=queued?'Chơi ván mới (nhận '+queued+' người, reset điểm)':'Chơi ván mới'}
 }
 function scheduleBot(){clearTimeout(botTimer);if(mode!=='solo'||!g||g.winner!==null||g.turn===you)return;let stamp=epoch;botTimer=setTimeout(()=>{if(stamp!==epoch||mode!=='solo')return;if(cinemaEvent()){scheduleBot();return}const i=g.turn,a=E.suggest(g,i,true);try{E.move(g,i,a||[],!a)}catch(e){status(e.message,true);return}render();scheduleBot()},Math.max(0,(g.chop?.cinemaEnd||0)-now())+650+Math.random()*400)}
 function solo(){reset();mode='solo';you=0;g=E.start(names.map((name,i)=>({name,bot:i>0})));status('Chọn bài và đánh khi đến lượt.');render();scheduleBot()}
 function reset(){stopCinema();clearReactions();clearRankReactions();extraAutoKey='';soloExtraKey='';soloExtraDeadline=null;editRecord=null;epoch++;clearInterval(poll);clearTimeout(botTimer);deadline=null;gameRev=-1;chatSeen=-1;chatTarget=null;poll=null;pollPending=false;botTimer=null;g=null;room=null;mode='';picked.clear();latest=-1;busy=false;chatBusy=false;sessionStorage.removeItem('tlroom');$('waiting').hidden=true;$('queueWaiting').hidden=true;$('lobbyActions').hidden=false;$('winner').hidden=true;$('resume').hidden=true;toggleGame(false);refreshRooms()}
 async function req(path,body=null,t=null){let headers={};if(t)headers.authorization='Bearer '+t;if(body)headers['content-type']='application/json';let r=await fetch('/api/'+path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})});let v=await r.json();if(!r.ok){const err=Error(v.error||'Có lỗi kết nối.');err.status=r.status;err.reason=v.reason;throw err};return v}
 function accept(v){
  if(v.rev<latest)return;
  if(v.waiting){
   mode='queue';room.waiting=true;latest=v.rev;g=null;toggleGame(false);
   $('waiting').hidden=true;$('lobbyActions').hidden=true;$('queueWaiting').hidden=false;
   $('queueCode').textContent=v.code;$('queuePosition').textContent='Vị trí '+v.queuePosition+' / '+v.queueCount;
   $('queueStatus').textContent=v.roomStatus==='playing'?'Đang chờ ván hiện tại kết thúc.':'Ván hiện tại đã xong; chờ chủ phòng bắt đầu ván mới.';
   $('queueCapacity').textContent=v.replaceableBots+' bot có thể được thay. Khi có chỗ, bạn sẽ tự vào ván tiếp theo; không nhận bài của bot đang chơi.';
   $('queueError').textContent='';return;
  }
  mode='room';room.waiting=false;$('queueWaiting').hidden=true;
  const changed=v.gameRev!==gameRev;latest=v.rev;gameRev=v.gameRev??v.rev;clockOffset=(v.serverNow||Date.now())-Date.now();deadline=v.deadline;Object.assign(room,{code:v.code,host:v.host,you:v.you,players:v.players,timeoutSeconds:v.timeoutSeconds,turnSeconds:v.turnSeconds,chat:v.chat||[],closedSlots:v.closedSlots??0,openSlots:v.openSlots??(4-v.players.length),canStart:v.canStart??(v.players.length===4),queueCount:v.queueCount||0,rosterReset:v.rosterReset||null,listed:!!v.listed,locked:!!v.locked,rules:v.rules||{black:1,red:2}});you=v.you;if(changed)picked.clear();g=v.game;
  if(g){render();return}toggleGame(false);$('waiting').hidden=false;$('lobbyActions').hidden=true;$('waitCode').textContent=room.code;$('roomAccessLabel').textContent=(room.listed?'Công khai':'Chỉ vào bằng mã')+(room.locked?' · Có mật khẩu':'');$('seats').innerHTML=Array.from({length:4},(_,i)=>{
    const p=v.players[i],host=room.host,paused=!p&&i>=4-room.closedSlots;
    if(p)return '<div class="seat">'+(p.bot?'<span class="seat-tag bot-tag">BOT</span>':'<span class="seat-tag">NGƯỜI</span>')+'<strong>'+esc(p.name)+'</strong><span>'+(p.bot?'Tự động đánh':i===0?'Chủ phòng':'✓ Sẵn sàng')+'</span>'+(host&&p.bot?'<button class="subtle slot-btn" data-slot="removeBot" data-index="'+i+'">Xóa bot</button>':'')+'</div>';
    if(paused)return '<div class="seat closed"><span class="seat-tag">ĐÃ ĐÓNG</span><strong>Ghế đóng</strong>'+(host?'<button class="subtle slot-btn" data-slot="open">Mở ghế</button>':'<span>Không nhận người</span>')+'</div>';
    return '<div class="seat empty-seat"><span class="seat-tag">GHẾ MỞ</span><strong>Ghế trống</strong><span>Chờ người chơi</span>'+(host?'<button class="green slot-btn" data-slot="addBot">+ Thêm bot</button><button class="subtle slot-btn" data-slot="close">Đóng ghế</button>':'')+'</div>';
  }).join('');
  $('seats').querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>roomAction('slots',{action:b.dataset.slot,index:Number(b.dataset.index||0)}));
  $('seatSummary').textContent=v.players.length+' ghế chơi · '+room.openSlots+' ghế mở · '+room.closedSlots+' ghế đóng';
  $('start').disabled=!room.host||!room.canStart||busy;$('waitHint').textContent=room.host?(room.canStart?'Đã sẵn sàng bắt đầu với '+v.players.length+' ghế chơi.':'Cần ít nhất 2 ghế chơi; thêm bot hoặc đóng các ghế trống.'):'Chờ chủ phòng bắt đầu.';$('waitTimeout').textContent=v.timeoutSeconds?'Mỗi lượt '+v.timeoutSeconds+' giây':'Không giới hạn thời gian';$('waitRules').textContent=ruleSummary(room.rules);renderChat();
 }
 async function refreshRooms(){
  if(directoryPending||mode||document.hidden)return;directoryPending=true;
  $('directoryStatus').textContent='Đang tải danh sách phòng…';
  try{
   const v=await req('rooms');if(mode)return;
   const list=$('roomDirectory');list.replaceChildren();const rooms=v.rooms||[];
   $('directoryStatus').textContent=rooms.length?rooms.length+' phòng đang hoạt động.':'Chưa có phòng công khai đang hoạt động.';
   for(const r of rooms){
    const row=document.createElement('div');row.className='directory-room';
    const info=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small');name.textContent=r.code+(r.locked?' · 🔒':'');
    const state=r.status==='lobby'?'Đang chờ':r.status==='playing'?'Đang chơi':'Giữa hai ván';
    detail.textContent=state+' · '+r.seats+'/4 ghế · '+r.bots+' bot'+(r.queued?' · '+r.queued+' người chờ':'');
    info.append(name,detail);const btn=document.createElement('button');btn.type='button';btn.className='green';
    const lockedOpen=r.locked&&r.status==='lobby'&&r.open>0;
    btn.disabled=!lockedOpen&&!['join','queue'].includes(r.action);
    btn.textContent=lockedOpen?'🔒 Tham gia':r.locked?(r.status==='lobby'?'Đã đủ ghế':'Đang chơi'):(r.action==='join'?'Tham gia':r.action==='queue'?'Chờ ván sau':r.status==='lobby'?'Đã đủ ghế':'Không còn bot');
    if(lockedOpen)btn.title='Nhập mật khẩu phòng';
    btn.onclick=()=>lockedOpen?openJoinPassword(r.code,true):connect('join',true,r.code);row.append(info,btn);list.append(row);
   }
  }catch(e){if(!mode)$('directoryStatus').textContent='Không tải được danh sách phòng. Thử lại.'}
  finally{directoryPending=false}
 }
 function openJoinPassword(code,fromDirectory){
  passwordTarget={code:String(code).trim().toUpperCase(),fromDirectory};
  $('joinPasswordCode').textContent=passwordTarget.code;$('joinPasswordInput').value='';$('joinPasswordError').textContent='';
  const d=$('joinPasswordDialog');if(!d.open)d.showModal();$('joinPasswordInput').focus();
 }
 function closeJoinPassword(){const d=$('joinPasswordDialog');if(d.open)d.close();passwordTarget=null;$('joinPasswordInput').value='';$('joinPasswordError').textContent=''}
 $('joinPasswordForm').onsubmit=e=>{e.preventDefault();if(passwordTarget&&!busy)connect('join',passwordTarget.fromDirectory,passwordTarget.code,$('joinPasswordInput').value)};
 $('joinPasswordCancel').onclick=()=>{if(!busy)closeJoinPassword()};
 $('joinPasswordDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();else closeJoinPassword()});
 async function connect(action,fromDirectory=false,selectedCode=null,password=''){
  if(busy||mode==='queue')return;busy=true;let stamp=++epoch;$('lobbyError').textContent='';if($('joinPasswordDialog').open){$('joinPasswordSubmit').disabled=true;$('joinPasswordCancel').disabled=true;$('joinPasswordError').textContent=''}
  const params={name:$('playerName').value,code:selectedCode||$('joinCode').value,...(action==='create'?{timeoutSeconds:$('timeoutSeconds').value,blackPoints:$('blackPoints').value,rot:$('rotEnabled').checked,stackChops:$('stackChops').checked,pairTwoChop:$('pairTwoChop').checked,showOpponentCounts:$('showOpponentCounts').checked,listed:$('listedRoom').checked,password:$('createPassword').value}:{directory:fromDirectory,password})};
  try{
   const v=await req(action,params);if(stamp!==epoch)return;mode=v.waiting?'queue':'room';room={token:v.token,code:v.code,waiting:!!v.waiting};
   sessionStorage.setItem('tlroom',JSON.stringify(room));$('createPassword').value='';closeJoinPassword();latest=-1;busy=false;
   accept(v);startPoll();
  }catch(e){
   if(action==='join'&&e.reason==='password_required'&&!passwordTarget)openJoinPassword(params.code,fromDirectory);
   else if(action==='join'&&passwordTarget&&$('joinPasswordDialog').open){$('joinPasswordError').textContent=e.message;$('joinPasswordInput').select()}
   else $('lobbyError').textContent=e.message;
   refreshRooms()
  }finally{if(stamp===epoch){busy=false;$('joinPasswordSubmit').disabled=false;$('joinPasswordCancel').disabled=false}}
 }
 function startPoll(){
  clearInterval(poll);pollPending=false;poll=setInterval(async()=>{
   if((document.hidden&&mode!=='queue'&&!room?.host)||!['room','queue'].includes(mode)||busy||pollPending||!room)return;
   let ref=room,stamp=epoch;pollPending=true;
   try{let v=await req('state?code='+encodeURIComponent(ref.code),null,ref.token);if(stamp===epoch&&room===ref)accept(v)}
   catch(e){if(stamp===epoch){
    if(mode==='queue'){if(e.status===403||e.status===404){reset();$('lobbyError').textContent='Hàng chờ đã hết hạn hoặc phòng không còn chỗ.'}else $('queueError').textContent='Mất kết nối, đang thử lại…'}
    else {$('lobbyError').textContent=e.message;status(e.message,true)}
   }}finally{if(stamp===epoch)pollPending=false}
  },1000)
 }
 async function roomAction(action,args={}){if(busy||!room||((action==='move'||action==='start')&&cinemaEvent()))return;busy=true;let ref=room,stamp=epoch;try{let v=await req(action,{code:room.code,...args},room.token);if(stamp!==epoch)return;busy=false;picked.clear();if(action==='leave'){reset();return}accept(v);status('')}catch(e){if(stamp===epoch){$('lobbyError').textContent=e.message;if(mode==='queue')$('queueError').textContent=e.message;else status(e.message,true)}}finally{if(stamp===epoch){busy=false;if(g)render();else if(mode==='room'&&room)$('start').disabled=!room.host||!room.canStart}}}
 function play(pass){if(cinemaEvent()||!g||g.placements?.[you]||g.winner!==null)return;if(mode==='room')return roomAction('move',{cards:[...picked],pass,rev:latest,gameRev});try{E.move(g,you,[...picked],pass);picked.clear();status('');render();scheduleBot()}catch(e){status(e.message,true)}}
 $('solo').onclick=solo;$('create').onclick=()=>connect('create');$('join').onclick=()=>connect('join');$('start').onclick=()=>roomAction('start');$('play').onclick=()=>play(false);$('pass').onclick=()=>play(true);$('clear').onclick=()=>{picked.clear();render()};$('hint').onclick=()=>{const a=E.suggest(g,you);if(!a){status('Không có bộ bài phù hợp. Bạn có thể bỏ lượt.');return}picked=new Set(a);render();status('Đã chọn bộ bài gợi ý.')};
 $('next').onclick=()=>{if(cinemaEvent())return;if(mode==='room')return roomAction('start');const prior=g;g=E.start(prior.players,prior.winner,E.totals(prior),prior.rules,prior.scoreHistory||[],prior.round+1);picked.clear();render();scheduleBot()};
 $('back').onclick=()=>{if(cinemaEvent())return;if(mode==='room'&&g&&g.winner===null){if(confirm('Ván đang chơi. Quay về vẫn giữ ghế để nối lại?')){clearInterval(poll);stopCinema();clearReactions();clearRankReactions();mode='';g=null;toggleGame(false);$('waiting').hidden=true;$('lobbyActions').hidden=false; $('resume').hidden=false;}return}reset()};$('leave').onclick=()=>roomAction('leave');$('queueCancel').onclick=()=>roomAction('leave');$('refreshRooms').onclick=refreshRooms;
 function copy(){if(!room)return;navigator.clipboard?.writeText(room.code).then(()=>{$('copy').textContent='Đã chép';setTimeout(()=>$('copy').textContent='Sao chép mã',1500)}).catch(()=>{});}
 $('copy').onclick=copy;$('copyGame').onclick=copy;
 $('blackPoints').oninput=()=>{$('redPoints').textContent=String(2*Math.max(0,Math.min(100,Number($('blackPoints').value)||0)))};
 $('rules').onclick=()=>{const r=room?.rules||g?.rules||{black:1,red:2};$('dialogRule').textContent=ruleSummary(r);$('rulesDialog').showModal()};$('closeRules').onclick=()=>$('rulesDialog').close();
 async function resume(){try{let r=JSON.parse(sessionStorage.getItem('tlroom')||'null');if(!r)return;let v=await req('state?code='+r.code,null,r.token);mode=v.waiting?'queue':'room';room=r;latest=-1;accept(v);startPoll();$('resume').hidden=true}catch(e){sessionStorage.removeItem('tlroom');$('lobbyError').textContent=e.message;$('resume').hidden=true}}
 $('waitChatForm').onsubmit=e=>{e.preventDefault();sendChat('waitChatInput')};$('gameChatForm').onsubmit=e=>{e.preventDefault();sendChat('gameChatInput')};$('resume').onclick=resume;if(sessionStorage.getItem('tlroom'))resume();else refreshRooms();setInterval(refreshRooms,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!mode)refreshRooms()});
}

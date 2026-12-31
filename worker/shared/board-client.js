export function BoardClient(game){
 const $=id=>document.getElementById(id),key='hub.v7.'+game.id,soloKey=key+'.solo',base='/board/api/'+game.id+'/';
 let room=null,v=null,mode='',busy=false,poll=null,botTimer=null,fetching=false,epoch=0,boardVersion='',seen=-1;
 const text=(id,x)=>{$(id).textContent=x??''},show=(id,x)=>{$(id).hidden=!x},say=x=>text('notice',x);
 const read=k=>{try{return JSON.parse(sessionStorage.getItem(k)||'null')}catch{return null}};
 const names=()=>v.players.map((p,i)=>p.name+(p.bot?' · Bot':'')+(i===v.you?' · Bạn':''));
 function stop(){clearTimeout(botTimer);clearTimeout(poll);epoch++;fetching=false;busy=false;boardVersion='';seen=-1;delete $('log').dataset.rev;$('log').replaceChildren()}
 function home(){stop();room=null;v=null;mode='';show('lobby',true);show('roomPane',false);say('')}
 async function request(op,b={},get=false){
  const r=await fetch(base+op+(get?'?code='+room.code:''),{method:get?'GET':'POST',headers:{...(!get?{'content-type':'application/json'}:{}),...(room?{authorization:'Bearer '+room.token}:{})},...(get?{}:{body:JSON.stringify({...b,...(room?{code:room.code}:{})})})});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'Không kết nối được.'),{status:r.status});return data
 }
 function accept(data){if(seen>data.rev)return;seen=data.rev;v=data;render()}
 function schedulePoll(){clearTimeout(poll);if(mode==='room'&&!document.hidden)poll=setTimeout(refresh,1400)}
 async function refresh(){if(mode!=='room'||document.hidden)return;if(fetching){schedulePoll();return}let e=epoch;fetching=true;try{const d=await request('state',{},true);if(e===epoch){if(seen!==d.rev)accept(d);if($('notice').dataset.poll){say('');delete $('notice').dataset.poll}}}catch(err){if(e===epoch){say(err.message);$('notice').dataset.poll='1';if([403,404].includes(err.status)){sessionStorage.removeItem(key);home();say(err.message)}}}finally{if(e===epoch){fetching=false;schedulePoll()}}}
 function rng(){return crypto.getRandomValues(new Uint32Array(1))[0]/4294967296}
 function saveSolo(){try{sessionStorage.setItem(soloKey,JSON.stringify(v))}catch{}}
 function scheduleBot(){clearTimeout(botTimer);if(mode!=='solo'||document.hidden||v.g.ended||v.g.turn===v.you)return;botTimer=setTimeout(()=>{try{const a=game.bot(v.g);if(!a)throw Error('Bot không có nước đi.');game.apply(v.g,a,rng);v.gameRev++;saveSolo();render()}catch(err){say(err.message)}},650)}
 // A stable, persistent announcement: polling and chat do not re-announce an unchanged result.
 function chessNotice(g){
  const box=$('resultBanner'),st=g&&game.status?.(g);
  if(!st?.kind){box.hidden=true;delete box.dataset.signature;return}
  const player=i=>st.sides[i]+' ('+v.players[i].name+')';
  const detail=st.kind==='check'?(st.checkedSide===v.you?'Bạn đang bị chiếu! Chọn nước đi hợp lệ để thoát chiếu.':player(st.checkedSide)+' đang bị chiếu.')
   :g.winner===null?g.message:'Thắng: '+player(g.winner)+' · Thua: '+player(1-g.winner)+'. Ván đấu đã kết thúc.';
  const signature=st.kind+'|'+st.title+'|'+detail;
  if(box.dataset.signature!==signature){box.dataset.signature=signature;box.dataset.kind=st.kind;text('resultTitle',st.title);text('resultDetail',detail)}
  box.hidden=false;
 }
 function render(){
  show('lobby',false);show('roomPane',true);const online=mode==='room',g=v.g,ps=names(),host=v.you===v.host;
  text('roomTitle',online?'Phòng '+v.code:'Bàn luyện tập');text('seats',ps.map((p,i)=>(i+1)+'. '+p).join('   •   '));
  show('copy',online);show('chatPane',online);show('addBot',online&&host&&!g&&v.players.length<v.capacity);show('removeBot',online&&host&&!g&&v.players.some(p=>p.bot));show('start',online&&host&&(!g||g.ended)&&v.players.length>=game.minPlayers);text('start',g?'Ván mới':'Bắt đầu');show('newSolo',!online&&g?.ended);
  show('gameArea',!!g);text('phase',!g?'Đang chờ người chơi':g.ended?(Number.isInteger(g.winner)?'Thắng cuộc: '+ps[g.winner]:'Ván hòa'):(g.turn===v.you?'Đến lượt bạn':'Đến lượt '+ps[g.turn]));text('hint',g?g.message:'Chia sẻ liên kết hoặc mã phòng. Chủ phòng có thể thêm bot và bắt đầu khi đủ số người tối thiểu.');
  chessNotice(g);
  if(g&&boardVersion!==mode+':'+v.gameRev){boardVersion=mode+':'+v.gameRev;game.render($('board'),g,{seat:v.you,canAct:g.turn===v.you&&!g.ended,act});}
  if(!g)boardVersion='';
  if(online){const log=$('log');if(log.dataset.rev!==String(v.rev)){log.replaceChildren();for(const c of v.chat){const p=document.createElement('p'),b=document.createElement('b');b.textContent=c.name+': ';p.append(b,document.createTextNode(c.text));log.append(p)}log.scrollTop=log.scrollHeight;log.dataset.rev=String(v.rev)}}
  if(!online)scheduleBot()
 }
 async function command(op,b={}){if(busy||mode!=='room')return false;const e=epoch;busy=true;say('');try{const d=await request(op,b);if(e!==epoch)return false;if(op==='leave'){sessionStorage.removeItem(key);home()}else accept(d);return true}catch(err){if(e===epoch){say(err.message);if(err.status===409)void refresh()}return false}finally{if(e===epoch)busy=false}}
 function act(action){if(!v?.g||v.g.ended||v.g.turn!==v.you||busy)return;if(mode==='room'){void command('move',{action,gameRev:v.gameRev});return}try{game.apply(v.g,action,rng);v.gameRev++;saveSolo();say('');render()}catch(err){say(err.message)}}
 function solo(count=Number($('capacity').value)){stop();room=null;mode='solo';v={players:Array.from({length:count},(_,i)=>({name:i?'Máy '+i:($('name').value.trim()||'Bạn'),bot:i>0})),you:0,host:0,gameRev:0,g:game.start(count)};saveSolo();say('');render()}
 async function connect(op){if(busy)return;const e=epoch;busy=true;say('');try{const d=await request(op,{name:$('name').value,capacity:Number($('capacity').value),code:$('code').value.trim().toUpperCase()});if(e!==epoch)return;room={code:d.code,token:d.token};sessionStorage.setItem(key,JSON.stringify(room));sessionStorage.removeItem(soloKey);mode='room';accept(d);schedulePoll()}catch(err){if(e===epoch)say(err.message)}finally{if(e===epoch)busy=false}}
 $('practice').onclick=()=>solo();$('newSolo').onclick=()=>solo(v.players.length);
 $('create').onclick=()=>connect('create');$('join').onclick=()=>connect('join');$('addBot').onclick=()=>command('bot');$('removeBot').onclick=()=>command('bot',{remove:true});$('start').onclick=()=>command('start');
 $('leave').onclick=()=>{if(mode==='solo'){sessionStorage.removeItem(soloKey);home()}else if(confirm(v.g&&!v.g.ended?'Rời bàn? Bot sẽ chơi thay bạn.':'Bạn muốn rời phòng?'))void command('leave')};
 $('copy').onclick=async()=>{const u=new URL(location.href);u.search='';u.searchParams.set('room',room.code);try{await navigator.clipboard.writeText(u.href);say('Đã chép liên kết mời.')}catch{say('Link mời: '+u.href)}};
 $('chatForm').onsubmit=async e=>{e.preventDefault();const m=$('chatText');if(m.value.trim()&&await command('chat',{text:m.value}))m.value=''};
 document.addEventListener('visibilitychange',()=>{clearTimeout(poll);clearTimeout(botTimer);if(!document.hidden){if(mode==='room')void refresh();else if(mode==='solo')scheduleBot()}});
 const invite=new URLSearchParams(location.search).get('room')?.trim().toUpperCase();if(invite)$('code').value=invite;
 const saved=read(key),pr=read(soloKey);
 if(saved&&(!invite||saved.code===invite)){room=saved;mode='room';void refresh()}else if(!invite&&pr?.g){v=pr;mode='solo';render()}
}
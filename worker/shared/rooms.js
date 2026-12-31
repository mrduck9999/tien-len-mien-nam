// Board rooms share the D1 table, but never use legacy card-room keys or tokens.
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code6=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>alphabet[x%32]).join('');
const rnd=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const cleanName=n=>String(n||'Người chơi').trim().slice(0,24)||'Người chơi';
const seat=(s,t)=>t?s.players.findIndex(p=>!p.bot&&p.token===t):-1;
function publicState(s,rev,i){return {code:s.code,game:s.id,capacity:s.capacity,players:s.players.map(p=>({name:p.name,bot:!!p.bot})),you:i,host:s.host,rev,gameRev:s.gameRev,g:s.g,chat:s.chat}}
function schedule(s){s.due=s.g&&!s.g.ended&&s.players[s.g.turn]?.bot?Date.now()+700:0}
async function read(db,k){const r=await db.prepare('SELECT state,rev,updated FROM rooms WHERE code=?').bind(k).first();if(!r||Date.now()-r.updated>86400000)fail('Phòng không tồn tại hoặc đã hết hạn.',404);return {s:JSON.parse(r.state),rev:r.rev}}
async function save(db,k,s,rev){return (await db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(s),Date.now(),k,rev).run()).meta.changes===1}
async function body(req){const reader=req.body?.getReader();if(!reader)fail('Thiếu nội dung.');const dec=new TextDecoder();let n=0,txt='';for(;;){const r=await reader.read();if(r.done)break;n+=r.value.byteLength;if(n>4096){await reader.cancel();fail('Yêu cầu quá dài.',413)}txt+=dec.decode(r.value,{stream:true})}try{const b=JSON.parse(txt+dec.decode());if(!b||typeof b!=='object'||Array.isArray(b))throw 0;return b}catch{fail('Nội dung không hợp lệ.')}}
export async function boardApi(req,env,game,op){
 try{
  if(!env.DB)fail('Dịch vụ phòng chưa sẵn sàng.',503);
  if(!['create','join','state','bot','start','move','leave','chat'].includes(op))fail('Không tìm thấy.',404);
  const stateOp=op==='state';
  if(req.method!==(stateOp?'GET':'POST'))fail('Sai phương thức.',405);
  const b=stateOp?{}:await body(req),db=env.DB,t=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
  if(op==='create'){
   const capacity=b.capacity??game.maxPlayers;if(!Number.isInteger(capacity)||capacity<game.minPlayers||capacity>game.maxPlayers)fail('Số ghế không hợp lệ.');
   const token=crypto.randomUUID()+crypto.randomUUID();
   for(let i=0;i<8;i++){const code=code6(),s={id:game.id,code,capacity,host:0,players:[{name:cleanName(b.name),token}],g:null,gameRev:0,chat:[],due:0};
    const w=await db.prepare('INSERT OR IGNORE INTO rooms(code,rev,state,updated) VALUES(?,0,?,?)').bind('board:'+game.id+':'+code,JSON.stringify(s),Date.now()).run();
    if(w.meta.changes===1)return reply({...publicState(s,0,0),token})
   }fail('Vui lòng tạo lại phòng.',503)
  }
  const code=String(stateOp?new URL(req.url).searchParams.get('code'):b.code).trim().toUpperCase();if(!/^[A-Z2-9]{6}$/.test(code))fail('Mã phòng gồm 6 ký tự.');const k='board:'+game.id+':'+code;
  for(let tries=0;tries<4;tries++){
   const {s,rev}=await read(db,k);let i=seat(s,t),newToken;
   if(op!=='join'&&i<0)fail('Bạn không thuộc phòng này.',403);
   if(stateOp){if(!s.due||Date.now()<s.due||s.g.ended||!s.players[s.g.turn]?.bot)return reply(publicState(s,rev,i));const action=game.bot(s.g);if(!action)fail('Bot chưa tìm được nước đi.',409);game.apply(s.g,action,rnd);s.gameRev++;schedule(s)}
   else if(op==='join'){if(s.g||s.players.length>=s.capacity||s.host<0)fail('Phòng không còn ghế trống.',409);newToken=crypto.randomUUID()+crypto.randomUUID();i=s.players.length;s.players.push({name:cleanName(b.name),token:newToken})}
   else if(op==='chat'){const text=typeof b.text==='string'?b.text.trim():'';if(!text||text.length>240)fail('Tin nhắn cần 1–240 ký tự.');const now=Date.now();if(now-(s.players[i].lastChat||0)<750)fail('Vui lòng gửi chậm lại.',429);s.players[i].lastChat=now;s.chat.push({name:s.players[i].name,text});s.chat=s.chat.slice(-40)}
   else if(op==='leave'){if(s.g&&!s.g.ended){s.players[i]={name:s.players[i].name+' (bot)',bot:true};schedule(s)}else{if(s.g){s.g=null;s.gameRev++}s.players.splice(i,1)}s.host=s.players.findIndex(p=>!p.bot)}
   else if(op==='bot'){if(i!==s.host||s.g)fail('Chỉ chủ phòng được đổi ghế trước ván.',403);if(b.remove===true){const j=s.players.findLastIndex(p=>p.bot);if(j<0)fail('Không có bot để bỏ.');s.players.splice(j,1);i=seat(s,t);s.host=i}else{if(s.players.length>=s.capacity)fail('Phòng đã đủ ghế.');s.players.push({name:'Bot '+(s.players.length+1),bot:true})}}
   else if(op==='start'){if(i!==s.host||s.players.length<game.minPlayers||s.g&&!s.g.ended)fail('Chưa thể bắt đầu ván.');s.g=game.start(s.players.length);s.gameRev++;schedule(s)}
   else if(op==='move'){if(!s.g||s.g.ended||i!==s.g.turn||b.gameRev!==s.gameRev)fail('Không phải lượt của bạn hoặc bàn vừa thay đổi.',409);try{game.apply(s.g,b.action,rnd)}catch{fail('Nước đi không hợp lệ.')}s.gameRev++;schedule(s)}
   if(await save(db,k,s,rev))return reply(op==='leave'?{ok:true}:{...publicState(s,rev+1,i),...(newToken?{token:newToken}:{})})
  }fail('Bàn vừa thay đổi, vui lòng thử lại.',409)
 }catch(e){return reply({error:e.status?e.message:'Dịch vụ phòng tạm gián đoạn.'},e.status||503)}
}

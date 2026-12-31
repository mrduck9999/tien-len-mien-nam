export function Engine(){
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
 // "6 đôi" means six different ranks each containing a pair (not two
 // pairs from one tứ quý). The 13 dealt cards remain private and unchanged.
 function instantReason(hand){
  if(hand.length!==13)return null;
  const counts=Array(13).fill(0);for(const c of hand)counts[rank(c)]++;
  return counts[12]===4?'four-twos':counts.filter(n=>n>=2).length>=6?'six-pairs':null;
 }
 function finishLedger(g){
  if(!g.scoreHistory.some(r=>r.round===g.round))g.scoreHistory.push({round:g.round,points:deltas(g).slice(),rankPoints:g.rankPoints.slice(),chopPoints:g.chopPoints.slice(),placements:g.placements.map(p=>({...p})),...(g.instantWin?{instantWin:g.instantWin,winner:g.winner}:{})});
 }
 function settleInitial(g){
  const n=g.players.length;
  // If multiple players qualify, the first in opening-turn order wins.
  for(let offset=0;offset<n;offset++){
   const i=(g.turn+offset)%n,reason=instantReason(g.hands[i]);if(!reason)continue;
   g.instantWin=reason;g.winner=i;g.firstWinner=i;g.turn=i;g.first=false;
   for(let j=0;j<n;j++){const won=j===i,points=won?n-1:-1;g.placements[j]={rank:won?1:n,white:false,instant:true,points};g.rankPoints[j]=points;g.history.push({finish:true,i:j,rank:won?1:n,white:false,instant:true,points});}
   finishLedger(g);break;
  }return g;
 }
 function start(players,prev=null,baseScores=null,rules=null,scoreHistory=[],round=(scoreHistory.at(-1)?.round||0)+1){
  if(players.length<2||players.length>4)throw Error('Bàn cần từ 2 đến 4 người.');
  const d=shuffle(),hands=players.map((_,i)=>sort(d.slice(i*13,i*13+13))),firstCard=Math.min(...hands.flat()),n=players.length;
  return settleInitial({players,hands,turn:prev===null?hands.findIndex(h=>h.includes(firstCard)):prev,first:prev===null,firstCard,table:[],last:-1,passed:[],winner:null,firstWinner:null,history:[],round,seq:0,chop:null,instantWin:null,scoreHistory:scoreHistory.slice(),placements:Array(n).fill(null),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0),baseScores:baseScores?.slice(0,n)||Array(n).fill(0),rules:rules||{black:1,red:2}});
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
    const at=Date.now(),kind=a.type==='pairs'&&a.n===6?'three-pairs':a.type==='quad'?'quad':'other-pairs';
    const cinemaStart=at+1100,cinemaEnd=cinemaStart+(kind==='three-pairs'?8000:2300);
    g.chop={seq:g.seq,round:g.round,i,victim:prevOwner,points,text:chop,at,kind,cinemaStart,cinemaEnd};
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
   g.winner=g.firstWinner??i;g.turn=g.winner;g.table=[];g.passed=[];g.last=-1;finishLedger(g);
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
  if(g.winner!==null)return null;
  const table=classify(g.table);
  const list=candidates(g.hands[i]).filter(a=>(!g.first||a.includes(g.firstCard??0))&&beats(classify(a),table));
  if(!list.length)return null;
  list.sort((a,b)=>g.table.length?(a.at(-1)-b.at(-1)||b.length-a.length):(b.length-a.length||a.at(-1)-b.at(-1)));
  return bot?teamSuggest(g,i,list,table):list[0];
 }
 const typeName=t=>({single:'Bài lẻ',pair:'Đôi',triple:'Sám',quad:'Tứ quý',straight:'Sảnh',pairs:'Đôi thông'})[t]||'';
 return {sort,rank,suit,label,classify,beats,start,move,suggest,typeName,scoreState,active,totals,deltas,scoreForRank,instantReason};
}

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
  if(b.type==='pair'&&two&&(a.type==='quad'||a.type==='pairs'&&a.n>=8))return true;
  if(b.type==='pairs'&&b.n===6&&(a.type==='quad'||a.type==='pairs'&&a.n>=8))return true;
  if(b.type==='quad'&&a.type==='pairs'&&a.n>=8)return true;
  return false;
 }
 function shuffle(){
  const a=Array.from({length:52},(_,i)=>i);
  for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));if(globalThis.crypto?.getRandomValues){const u=new Uint32Array(1),bound=Math.floor(4294967296/(i+1))*(i+1);do{crypto.getRandomValues(u)}while(u[0]>=bound);j=u[0]%(i+1);} [a[i],a[j]]=[a[j],a[i]];}
  return a;
 }
 function normalizeRules(r={}){
  r=r||{};const black=Number.isInteger(r.black)&&r.black>=0&&r.black<=100?r.black:1;
  return {...r,black,red:black*2,rot:r.rot!==false,stackChops:r.stackChops!==false,pairTwoChop:r.pairTwoChop===true};
 }
 function scoreState(g){
  const n=g.players.length;
  g.scoreHistory??=[];g.placements??=Array(n).fill(null);g.rankPoints??=Array(n).fill(0);g.chopPoints??=Array(n).fill(0);g.rotPoints??=Array(n).fill(0);g.scoreAdjustment??=Array(n).fill(0);g.rotPaid??=[];g.rankReactions??=[];g.baseScores??=Array(n).fill(0);g.rules=normalizeRules(g.rules);g.firstWinner??=null;g.extra??=[];g.passed??=[];g.trickChops??=[];g.trickValue??=comboValue(g.table||[],g.rules);
 }
 function active(g,i){return !g.placements?.[i]&&g.hands[i]?.length>0}
 function isExtra(g,i=g.turn){return !!g.extra?.includes(i)}
 function canPlay(g,i,cards){
  if(g.winner!==null||i!==g.turn||!active(g,i))return false;
  const a=classify(cards);return !!a&&cards.every(c=>g.hands[i].includes(c))&&(!g.first||cards.includes(g.firstCard??0))&&(!isExtra(g,i)||(a.type==='pairs'&&a.n>=8))&&beats(a,classify(g.table));
 }
 function scoreForRank(r,n,B=1){const vals=n===4?[2,1,-1,-2]:n===3?[3,-1,-2]:[2,-2];return B===0?0:(vals[r-1]??0)*B}
 function valued(c){return !!c&&(c.type==='pairs'||c.type==='quad'||rank(c.hi)===12&&(c.type==='single'||c.type==='pair'))}
 function comboValue(cards,rules={}){
  const c=classify(cards),B=normalizeRules(rules).black;
  if(!valued(c))return 0;
  if(rank(c.hi)===12&&(c.type==='single'||c.type==='pair'||c.type==='quad'))return cards.reduce((sum,x)=>sum+(suit(x)<2?B:2*B),0);
  return c.type==='quad'?3*B:c.n===6?2*B:4*B;
 }
 function isChop(a,b,rules={}){
  return !!a&&valued(b)&&beats(a,b)&&(a.type==='quad'||a.type==='pairs'||(rules.pairTwoChop===true&&a.type==='pair'&&b.type==='pair'&&rank(a.hi)===12&&rank(b.hi)===12));
 }
 function countRanks(hand){const a=Array(13).fill(0);for(const c of hand)a[rank(c)]++;return a}
 function longestPairs(counts){let best=0,run=0;for(let r=0;r<12;r++){run=counts[r]>=2?run+1:0;best=Math.max(best,run)}return best}
 function rotValue(hand,rules={}){
  const B=normalizeRules(rules).black,counts=countRanks(hand),long=longestPairs(counts);
  return hand.reduce((sum,c)=>sum+(rank(c)===12?(suit(c)<2?B:2*B):0),0)+(long>=4?4*B:long===3?2*B:0)+counts.slice(0,12).filter(n=>n===4).length*3*B;
 }
 function payRot(g,from,to){
  if(g.rotPaid.includes(from)||from===to||to<0||to==null)return;
  g.rotPaid.push(from);if(!g.rules.rot)return;
  const points=rotValue(g.hands[from],g.rules);g.rotPoints[from]-=points;g.rotPoints[to]+=points;
 }
 function applyRankPoints(g){
  const n=g.players.length,B=g.rules.black,whites=g.placements.filter(p=>p?.white).length;
  for(let i=0;i<n;i++){
   const p=g.placements[i];if(!p)continue;
   const points=B===0?0:p.white?-4*B:whites?(p.rank===1?whites*4*B:n===4&&whites===1?(p.rank===2?B:-B):0):scoreForRank(p.rank,n,B);
   p.points=points;g.rankPoints[i]=points;
   const event=g.history.findLast(h=>h.finish&&h.i===i);if(event)event.points=points;
  }
 }
 // Visual-only rank events are awarded once and persisted, for server and serialized solo Engine.
 function queueRankReaction(g,i,r){
  if(r!==1&&r!==g.players.length)return;
  g.rankReactions??=[];
  if(g.rankReactions.some(v=>v.round===g.round&&v.seat===i))return;
  const at=Math.max(Date.now(),g.chop?.round===g.round?g.chop.cinemaEnd||0:0,g.reaction?.round===g.round?g.reaction.until||0:0);
  const won=r===1,image=won?(Math.random()<.5?'smile_1':'smile_2'):'sos_1';
  g.rankReactions.push({seq:g.seq,round:g.round,seat:i,kind:won?'rank-win':'rank-last',image,at,until:at+3400});
 }
 function pauseRankReactions(g,now,resume){
  for(const v of g.rankReactions||[]){
   if(v.round!==g.round||v.until<=now)continue;
   const remaining=v.until-Math.max(now,v.at);v.at=Math.max(v.at,resume);v.until=v.at+remaining;
  }
 }
 function rankSeat(g,i,r,white=false){
  if(g.placements[i])return;
  g.placements[i]={rank:r,white,points:0};
  g.history.push({finish:true,i,rank:r,white,points:0});queueRankReaction(g,i,r);
 }
 function nextRank(g){return g.placements.filter(p=>p&&!p.white).length+1}
 function totals(g){scoreState(g);return g.baseScores.map((p,i)=>p+g.rankPoints[i]+g.chopPoints[i]+g.rotPoints[i]+g.scoreAdjustment[i])}
 function deltas(g){scoreState(g);return g.rankPoints.map((p,i)=>p+g.chopPoints[i]+g.rotPoints[i]+g.scoreAdjustment[i])}
 function instantReason(hand){
  if(hand.length!==13)return null;
  const counts=countRanks(hand);
  return counts[12]===4?'four-twos':counts.every(n=>n===1)?'dragon-straight':longestPairs(counts)>=5?'five-consecutive-pairs':counts.filter(n=>n>=2).length>=6?'six-pairs':null;
 }
 function finishLedger(g){
  if(!g.scoreHistory.some(r=>r.round===g.round))g.scoreHistory.push({round:g.round,points:deltas(g).slice(),rankPoints:g.rankPoints.slice(),chopPoints:g.chopPoints.slice(),rotPoints:g.rotPoints.slice(),scoreAdjustment:g.scoreAdjustment.slice(),placements:g.placements.map(p=>({...p})),...(g.instantWin?{instantWin:g.instantWin,winner:g.winner}:{})});
 }
 function settleInitial(g){
  const n=g.players.length,priorities=['four-twos','dragon-straight','five-consecutive-pairs','six-pairs'];let winner=-1,best=Infinity,reason;
  for(let offset=0;offset<n;offset++){
   const i=(g.turn+offset)%n,r=instantReason(g.hands[i]),priority=priorities.indexOf(r);
   if(priority>=0&&priority<best){best=priority;winner=i;reason=r}
  }
  if(winner>=0){
   g.instantWin=reason;g.winner=winner;g.firstWinner=winner;g.turn=winner;g.first=false;
   for(let j=0;j<n;j++){const won=j===winner,points=g.rules.black===0?0:2*g.rules.black*(won?n-1:-1);g.placements[j]={rank:won?1:n,white:false,instant:true,points};g.rankPoints[j]=points;g.history.push({finish:true,i:j,rank:won?1:n,white:false,instant:true,points});queueRankReaction(g,j,won?1:n);}
   finishLedger(g);
  }return g;
 }
 function start(players,prev=null,baseScores=null,rules=null,scoreHistory=[],round=(scoreHistory.at(-1)?.round||0)+1){
  if(players.length<2||players.length>4)throw Error('B\u00e0n c\u1ea7n t\u1eeb 2 \u0111\u1ebfn 4 gh\u1ebf.');
  const d=shuffle(),hands=players.map((_,i)=>sort(d.slice(i*13,i*13+13))),firstCard=Math.min(...hands.flat()),n=players.length;
  return settleInitial({players,hands,turn:prev===null?hands.findIndex(h=>h.includes(firstCard)):prev,first:prev===null,firstCard,table:[],last:-1,passed:[],extra:[],trickValue:0,trickChops:[],winner:null,firstWinner:null,history:[],round,seq:0,chop:null,reaction:null,rankReactions:[],instantWin:null,scoreHistory:scoreHistory.slice(),placements:Array(n).fill(null),rankPoints:Array(n).fill(0),chopPoints:Array(n).fill(0),rotPoints:Array(n).fill(0),scoreAdjustment:Array(n).fill(0),rotPaid:[],baseScores:baseScores?.slice(0,n)||Array(n).fill(0),rules:normalizeRules(rules)});
 }
 function move(g,i,cards,pass=false,auto=false){
  scoreState(g);
  if(g.winner!==null)throw Error('V\u00e1n \u0111\u00e3 k\u1ebft th\u00fac.');
  if(g.turn!==i||!active(g,i))throw Error('Ch\u01b0a \u0111\u1ebfn l\u01b0\u1ee3t b\u1ea1n ho\u1eb7c b\u1ea1n \u0111\u00e3 k\u1ebft th\u00fac v\u00e1n.');
  const num=g.players.length,extra=isExtra(g,i);
  if(pass){
   if(!g.table.length)throw Error('B\u1ea1n \u0111ang m\u1edf l\u01b0\u1ee3t, c\u1ea7n \u0111\u00e1nh b\u00e0i.');
   if(g.passed.includes(i)&&!extra)throw Error('B\u1ea1n \u0111\u00e3 b\u1ecf l\u01b0\u1ee3t.');
   g.seq=(g.seq||0)+1;if(!g.passed.includes(i))g.passed.push(i);g.extra=g.extra.filter(j=>j!==i);g.history.push({i,pass:true,auto,extra});
  }else{
   const a=classify(cards);if(!a||!cards.every(c=>g.hands[i].includes(c)))throw Error('B\u1ed9 b\u00e0i kh\u00f4ng h\u1ee3p l\u1ec7.');
   if(g.first&&!cards.includes(g.firstCard??0))throw Error('L\u01b0\u1ee3t \u0111\u1ea7u ph\u1ea3i c\u00f3 '+label(g.firstCard??0)+'.');
   if(extra&&(a.type!=='pairs'||a.n<8))throw Error('L\u01b0\u1ee3t th\u00eam ch\u1ec9 \u0111\u01b0\u1ee3c \u0111\u00e1nh t\u1eeb 4 \u0111\u00f4i th\u00f4ng ho\u1eb7c b\u1ecf.');
   const prev=classify(g.table);if(!beats(a,prev))throw Error('B\u1ed9 b\u00e0i ch\u01b0a l\u1edbn h\u01a1n b\u00e0i tr\u00ean b\u00e0n.');
   const prevOwner=g.last,prevCards=g.table.slice();g.seq=(g.seq||0)+1;g.extra=g.extra.filter(j=>j!==i);
   let chop=null;
   if(!prev){g.trickValue=0;g.trickChops=[]}
   else g.trickValue=Math.max(g.trickValue,comboValue(prevCards,g.rules));
   if(prevOwner>=0&&prevOwner!==i&&isChop(a,prev,g.rules)){
    const pig=rank(prev.hi)===12&&['single','pair','quad'].includes(prev.type);
    const prior=g.history.findLast(h=>h.cards||h.reset),revenge=prev.type==='pairs'&&prev.n===6&&g.chop?.kind==='three-pairs'&&g.chop.round===g.round&&g.chop.victim===i&&g.chop.i===prevOwner&&prior?.cards&&prior.i===prevOwner&&prior.chop===g.chop.text;
    const name=a.type==='quad'?'T\u1ee9 qu\u00fd':a.type==='pair'?'\u0110\u00f4i heo':(a.n/2)+' \u0111\u00f4i th\u00f4ng';
    chop=name+(pig?' ch\u1eb7t heo!':' ch\u1eb7t \u0111\u00e8!');
    const points=g.rules.stackChops?g.trickValue:comboValue(prevCards,g.rules);
    if(g.rules.stackChops){
     for(const old of g.trickChops){g.chopPoints[old.i]-=old.points;g.chopPoints[old.victim]+=old.points}
     g.trickChops=[];
    }
    g.chopPoints[i]+=points;g.chopPoints[prevOwner]-=points;g.trickChops.push({i,victim:prevOwner,points});
    const at=Date.now(),kind=pig&&a.type==='pairs'&&a.n===6?'three-pairs':a.type==='quad'?'quad':'other-pairs';
    const cinemaStart=at+1100,cinemaEnd=cinemaStart+(kind==='three-pairs'?8000:2300);
    g.chop={seq:g.seq,round:g.round,i,victim:prevOwner,points,text:chop,at,kind,cinemaStart,cinemaEnd,pig,counter:!!revenge};
    g.reaction={seq:g.seq,round:g.round,actor:i,target:prevOwner,kind:revenge?'counter':'chop',at:cinemaEnd,until:cinemaEnd+3400};
    pauseRankReactions(g,at,g.reaction.until);
    // Previously passed seats receive one restricted opportunity per chop.
    g.extra=g.passed.filter(j=>j!==i&&active(g,j));
   }
   g.trickValue+=comboValue(cards,g.rules);
   g.hands[i]=g.hands[i].filter(c=>!cards.includes(c));g.table=sort(cards);g.last=i;g.first=false;g.history.push({i,cards:g.table.slice(),auto,chop,extra});
   if(g.hands[i].length===0){
    const r=nextRank(g);rankSeat(g,i,r);
    if(g.firstWinner===null){
     g.firstWinner=i;
     for(let j=0;j<num;j++)if(j!==i&&!g.placements[j]&&g.hands[j].length===13){rankSeat(g,j,num,true);payRot(g,j,i)}
    }
    applyRankPoints(g);
   }
  }
  let remaining=Array.from({length:num},(_,j)=>j).filter(j=>active(g,j));
  g.extra=g.extra.filter(j=>remaining.includes(j)&&j!==g.last);
  if(remaining.length<=1){
   if(remaining.length===1){
    const last=remaining[0],r=nextRank(g);rankSeat(g,last,r);
    const whites=g.placements.filter(p=>p?.white).length;
    if(!(whites>0&&num-whites===2)){
     const prior=g.placements.findIndex(p=>p&&!p.white&&p.rank===r-1);payRot(g,last,prior);
    }
   }
   applyRankPoints(g);
   g.winner=g.firstWinner??i;g.turn=g.winner;g.table=[];g.passed=[];g.extra=[];g.last=-1;g.trickValue=0;g.trickChops=[];finishLedger(g);
  }else{
   const responders=remaining.filter(j=>j!==g.last&&(!g.passed.includes(j)||isExtra(g,j)));
   const nextFrom=(idx,list)=>{for(let k=1;k<=num;k++){const j=(idx+k+num)%num;if(list.includes(j))return j;}return list[0]};
   if(responders.length===0){
    const lead=remaining.includes(g.last)?g.last:nextFrom(g.last,remaining);
    g.turn=lead;g.table=[];g.passed=[];g.extra=[];g.last=-1;g.trickValue=0;g.trickChops=[];g.history.push({reset:true,i:lead});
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
  const chop=(c,t)=>isChop(c,t,g.rules);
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
   if(j===human&&(!humanPassed||isExtra(g,j)))break;
   if(j!==human&&active(g,j)&&(!g.passed.includes(j)||isExtra(g,j))&&j!==g.last)later.push(j);
  }
  const canFinish=(j,t)=>{
   const c=classify(g.hands[j]);return !!c&&(!isExtra(g,j)||(c.type==='pairs'&&c.n>=8))&&beats(c,t);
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
  if(g.winner!==null||!active(g,i))return null;
  const table=classify(g.table);
  const list=candidates(g.hands[i]).filter(a=>(!g.first||a.includes(g.firstCard??0))&&(!isExtra(g,i)||(classify(a).type==='pairs'&&a.length>=8))&&beats(classify(a),table));
  if(!list.length)return null;
  list.sort((a,b)=>g.table.length?(a.at(-1)-b.at(-1)||b.length-a.length):(b.length-a.length||a.at(-1)-b.at(-1)));
  return bot?teamSuggest(g,i,list,table):list[0];
 }
 const typeName=t=>({single:'Bài lẻ',pair:'Đôi',triple:'Sám',quad:'Tứ quý',straight:'Sảnh',pairs:'Đôi thông'})[t]||'';
 return {sort,rank,suit,label,classify,beats,start,move,suggest,typeName,scoreState,active,totals,deltas,scoreForRank,instantReason,normalizeRules,comboValue,rotValue,isChop,isExtra,canPlay};
}

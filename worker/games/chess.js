// Standalone, JSON-serializable rules; this factory also runs in the browser.
// Rule reference: FIDE Laws of Chess, articles 3, 5 and 9, https://handbook.fide.com/chapter/E012023
export function Chess() {
  const letters = 'abcdefgh';
  const name = {p:'tốt',r:'xe',n:'mã',b:'tượng',q:'hậu',k:'vua'};
  const glyph = {K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
  const orth = [[1,0],[-1,0],[0,1],[0,-1]], diag = [[1,1],[-1,1],[1,-1],[-1,-1]];
  const kingSteps = [...orth,...diag], jumps = [[2,1],[1,2],[-1,2],[-2,1],[-2,-1],[-1,-2],[1,-2],[2,-1]];
  const xy = (x,y) => x>=0&&x<8&&y>=0&&y<8 ? y*8+x : -1;
  const owner = p => !p ? -1 : p===p.toUpperCase() ? 0 : 1;
  const piece = (t,c) => c===0?t.toUpperCase():t;
  const coord = i => letters[i%8]+(1+(i>>3));
  const side = i => i===0?'Trắng':'Đen';
  function attacked(b,s,by) {
    const x=s%8,y=s>>3,has=(dx,dy,t)=>b[xy(x+dx,y+dy)]===piece(t,by);
    if(has(-1,by?1:-1,'p')||has(1,by?1:-1,'p')) return true;
    if(jumps.some(([u,v])=>has(u,v,'n'))||kingSteps.some(([u,v])=>has(u,v,'k'))) return true;
    for(const [dx,dy] of kingSteps) {
      const t=dx&&dy?'b':'r';
      for(let i=1;;i++) {
        const j=xy(x+dx*i,y+dy*i); if(j<0) break;
        if(!b[j]) continue;
        if(b[j]===piece(t,by)||b[j]===piece('q',by)) return true;
        break;
      }
    }
    return false;
  }
  function check(g,c) { const k=g.board.indexOf(piece('k',c)); return k<0||attacked(g.board,k,1-c); }
  function pseudo(g){
    const b=g.board,c=g.turn,out=[];
    for(let from=0;from<64;from++){
      if(owner(b[from])!==c) continue;
      const t=b[from].toLowerCase(),x=from%8,y=from>>3;
      function add(to){
        if(to===-1||owner(b[to])===c||b[to]?.toLowerCase()==='k') return;
        if(t==='p'&&(to<8||to>=56)) for(const promotion of ['q','r','b','n'])out.push({from,to,promotion});
        else out.push({from,to});
      }
      if(t==='p'){
        const step=c?-1:1, f=xy(x,y+step);
        if(f>=0&&!b[f]){add(f); if(y===(c?6:1)&&!b[xy(x,y+2*step)])add(xy(x,y+2*step));}
        for(const dx of [-1,1]){const to=xy(x+dx,y+step); if(to>=0&&(owner(b[to])===1-c||(to===g.ep&&!b[to]&&b[to-step*8]===piece('p',1-c))))add(to);}
      } else if(t==='n') {for(const [dx,dy] of jumps)add(xy(x+dx,y+dy));}
      else if(t==='k'){
        for(const [dx,dy] of kingSteps)add(xy(x+dx,y+dy));
        if(from===(c?60:4)&&!attacked(b,from,1-c)){
          for(const dir of [1,-1]){
            const right=c?(dir===1?'k':'q'):(dir===1?'K':'Q');
            const rook=from+(dir===1?3:-4),mid=from+dir,dest=from+2*dir;
            if(!g.castle.includes(right)||b[rook]!==piece('r',c)||b[mid]||b[dest]||(dir<0&&b[from-3]))continue;
            const transit=b.slice();transit[from]='';transit[mid]=piece('k',c);
            if(!attacked(transit,mid,1-c))add(dest);
          }
        }
      } else {
        const dirs=t==='b'?diag:t==='r'?orth:kingSteps;
        for(const [dx,dy] of dirs) for(let i=1;;i++){
          const to=xy(x+dx*i,y+dy*i);if(to<0)break;add(to);if(b[to])break;
        }
      }
    }
    return out;
  }
  function after(g,m){
    const b=g.board.slice(),p=b[m.from],t=p.toLowerCase(),c=g.turn;
    let taken=b[m.to],castle=g.castle;
    if(t==='p'&&m.to===g.ep&&!taken) {const victim=m.to+(c?8:-8);taken=b[victim];b[victim]='';}
    b[m.from]='';b[m.to]=m.promotion?piece(m.promotion,c):p;
    if(t==='k'){
      castle=castle.replace(c?/[kq]/g:/[KQ]/g,'');
      if(Math.abs(m.to-m.from)===2){const d=m.to>m.from?1:-1,rook=m.from+(d===1?3:-4);b[m.from+d]=b[rook];b[rook]='';}
    }
    for(const [sq,right] of [[0,'Q'],[7,'K'],[56,'q'],[63,'k']])if(m.from===sq||m.to===sq)castle=castle.replace(right,'');
    return {board:b,turn:1-c,castle,ep:t==='p'&&Math.abs(m.from-m.to)===16?(m.from+m.to)/2:-1,half:t==='p'||taken?0:g.half+1};
  }
  function moves(g){return pseudo(g).filter(m=>!check(after(g,m),g.turn));}
  function key(g,ms){const validEp=g.ep>=0&&ms.some(m=>m.to===g.ep&&g.board[m.from]?.toLowerCase()==='p'&&m.from%8!==m.to%8);return g.board.map(p=>p||'.').join('')+'|'+g.turn+'|'+g.castle+'|'+(validEp?g.ep:'-');}
  function claimable(g,ms){return g.half>=100||(g.repeats[key(g,ms)]||0)>=3;}
  function legal(g){if(g.ended)return [];const ms=moves(g);return claimable(g,ms)?[...ms,{claim:true}]:ms;}
  function dead(b){
    const others=b.map((p,i)=>[p.toLowerCase(),i]).filter(([p])=>p&&p!=='k');
    return !others.length||(others.length===1&&'nb'.includes(others[0][0]))||
      (others.every(([p])=>p==='b')&&new Set(others.map(([,i])=>(i%8+(i>>3))%2)).size===1);
  }
  function start(count){
    if(count!==2)throw Error('Cờ vua cần đúng 2 người.');
    const board=[...'RNBQKBNRPPPPPPPP',...Array(32).fill(''),...'pppppppprnbqkbnr'];
    const g={board,turn:0,castle:'KQkq',ep:-1,half:0,ply:0,repeats:{},last:null,ended:false,winner:null,message:'Trắng đi trước.'};
    g.repeats[key(g,[])]=1;return g;
  }
  function apply(g,a){
    if(g.ended||!a||typeof a!=='object'||Array.isArray(a))throw Error('Nước đi không hợp lệ.');
    const ms=moves(g);
    if(a.claim===true&&Object.keys(a).length===1){
      if(!claimable(g,ms))throw Error('Chưa đủ điều kiện yêu cầu hòa.');
      g.ended=true;g.winner=null;g.result='draw-claim';g.message='Hòa theo yêu cầu hợp lệ.';return;
    }
    const m=ms.find(m=>m.from===a.from&&m.to===a.to&&m.promotion===a.promotion&&Object.keys(a).every(k=>['from','to','promotion'].includes(k)));
    if(!m)throw Error('Nước đi không hợp lệ hoặc để vua bị chiếu.');
    const c=g.turn,oldCastle=g.castle,next=after(g,m);
    Object.assign(g,next);g.ply++;g.last={...m};
    const replies=moves(g),k=key(g,replies);
    if(!g.half||g.castle!==oldCastle)g.repeats={};
    const times=g.repeats[k]=(g.repeats[k]||0)+1;
    const threatened=check(g,g.turn);
    if(!replies.length){g.ended=true;g.winner=threatened?c:null;g.result=threatened?'mate':'stalemate';g.message=threatened?side(c)+' thắng do chiếu bí (chiếu hết).':'Hòa: bên đi không còn nước hợp lệ.';}
    else if(dead(g.board)||times>=5||g.half>=150){g.ended=true;g.winner=null;g.result=dead(g.board)?'draw-material':times>=5?'draw-repetition':'draw-75';g.message=dead(g.board)?'Hòa: không đủ quân để chiếu hết.':times>=5?'Hòa: vị trí lặp 5 lần.':'Hòa theo luật 75 nước.';}
    else g.message=side(c)+' '+coord(m.from)+' → '+coord(m.to)+(m.promotion?' (phong '+name[m.promotion]+')':'')+'. '+(threatened?'Chiếu! ':'')+'Lượt '+side(g.turn)+'.';
  }
  // Derive the alert from the position, including old saved games with no extra fields.
  function status(g){
    const checked=check(g,g.turn),checkedIndex=checked?g.board.indexOf(piece('k',g.turn)):-1;
    const kind=g.ended?(g.result==='mate'||g.winner!==null?'mate':'draw'):checked?'check':'';
    return {kind,checkedIndex,checkedSide:checked?g.turn:null,title:kind==='mate'?'Chiếu bí!':kind==='draw'?'Hòa cờ':kind==='check'?'Chiếu vua!':'',sides:[side(0),side(1)]};
  }
  function bot(g){const ms=legal(g);if(!ms.length)return null;
    const val={p:100,n:310,b:325,r:500,q:900,k:9999};let best=-Infinity,chosen=ms[0];
    for(const m of ms){
      if(m.claim)return m;
      const p=g.board[m.from].toLowerCase(),n=after(g,m),enemy=g.board[m.to]?.toLowerCase();
      const take=enemy?val[enemy]:p==='p'&&m.to===g.ep?100:0;
      const dangerous=attacked(n.board,m.to,n.turn),center=7-(Math.abs(m.to%8-3.5)+Math.abs((m.to>>3)-3.5));
      const s=take+(m.promotion?val[m.promotion]-100:0)-(dangerous?val[m.promotion||p]*.65:0)+center*3+(check(n,n.turn)?26:0)+(p==='k'&&Math.abs(m.to-m.from)===2?30:0)+Math.random()*9;
      if(s>best){best=s;chosen=m;}
    }return chosen;
  }
  const css=`.board-chess{width:100%;max-width:36rem;margin:auto;color:#192824}.board-chess .ch-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));border-radius:.45rem;overflow:hidden;outline:3px solid #375448;box-shadow:0 8px 26px #0003}.board-chess .ch-sq{padding:0!important;border:0!important;border-radius:0!important;aspect-ratio:1;display:grid;place-items:center;position:relative;min-height:0!important;min-width:0!important;line-height:1;font-size:clamp(1.55rem,7vw,3.8rem);font-family:'Segoe UI Symbol','DejaVu Sans',serif;cursor:pointer;color:#182822;background:#e8e6ce}.board-chess .ch-dark{background:#729388}.board-chess .ch-white{color:#fff8dd;text-shadow:-1px -1px #28352c,1px -1px #28352c,-1px 1px #28352c,1px 1px #28352c}.board-chess .ch-last{box-shadow:inset 0 0 0 3px #f6cb63}.board-chess .ch-sel{background:#f9d367}.board-chess .ch-target:after{content:'';position:absolute;width:30%;height:30%;border-radius:50%;background:#234d46aa}.board-chess .ch-capture:after{width:85%;height:85%;background:transparent;border:3px solid #8b422b}.board-chess .ch-sq.ch-checked{background:#e06f68;box-shadow:inset 0 0 0 4px #9f1e2d}.board-chess .ch-sq:focus-visible{outline:3px solid #183dd8;outline-offset:-4px;z-index:1}.board-chess .ch-coord{position:absolute;left:3px;top:2px;font:600 clamp(7px,1.6vw,11px) system-ui;color:#20382c;text-shadow:none}.board-chess .ch-panel{padding:10px 2px;color:inherit}.board-chess .ch-note{color:var(--game-muted,#a9bbb2);font:500 .86rem system-ui}.board-chess .ch-opt{display:inline-block;margin:.25rem;padding:.5rem .7rem;background:#f3d487;color:#26352d;border-radius:.5rem}`;
  function render(container,g,{seat,canAct,act}){
    const dom=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
    container.replaceChildren();const wrap=dom('div','board-chess'),grid=dom('div','ch-grid'),panel=dom('div','ch-panel'),note=dom('div','ch-note'),options=dom('div');
    grid.setAttribute('aria-label','Bàn cờ vua');wrap.append(grid,panel);panel.append(note,options);container.append(wrap);
    const ms=canAct?legal(g):[],buttons=[],flip=seat===1,checkedIndex=status(g).checkedIndex;
    let selected=null,locked=false;
    function submit(m){if(!canAct||locked)return;locked=true;Promise.resolve().then(()=>act(m)).finally(()=>{locked=false;}).catch(()=>{});}
    function paint(){
      const targets=ms.filter(m=>m.from===selected);
      buttons.forEach((bt,i)=>{bt.classList.toggle('ch-sel',selected===i);const ok=targets.some(m=>m.to===i);bt.classList.toggle('ch-target',ok);bt.classList.toggle('ch-capture',ok&&!!g.board[i]);bt.setAttribute('aria-pressed',String(selected===i));});
      note.textContent=g.ended?g.message:!canAct?'Chờ đối thủ đi.':selected===null?'Chọn quân của bạn để xem nước đi.':'Chọn ô đích cho '+name[g.board[selected].toLowerCase()]+' '+coord(selected)+'.';
      options.replaceChildren();if(ms.some(m=>m.claim)){const bt=dom('button','ch-opt','Yêu cầu hòa');bt.onclick=()=>submit({claim:true});options.append(bt);}
    }
    for(let r=0;r<8;r++)for(let f=0;f<8;f++){
      const i=xy(flip?7-f:f,flip?r:7-r),p=g.board[i],bt=dom('button','ch-sq'+(((i%8+(i>>3))%2===0)?' ch-dark':'')+(p&&owner(p)===0?' ch-white':''));
      bt.type='button';bt.classList.toggle('ch-last',!!g.last&&(g.last.from===i||g.last.to===i));bt.classList.toggle('ch-checked',i===checkedIndex);bt.setAttribute('aria-label',coord(i)+(p?' '+name[p.toLowerCase()]+' '+side(owner(p)):' trống')+(i===checkedIndex?' · bị chiếu':''));
      if(f===0||r===7)bt.append(dom('span','ch-coord',(f===0?String((i>>3)+1):'')+(r===7?letters[i%8]:'')));
      if(p)bt.append(dom('span','ch-piece',glyph[p]+'\uFE0E'));
      buttons[i]=bt;grid.append(bt);
      bt.onclick=()=>{if(!canAct||locked)return;
        const choices=ms.filter(m=>m.from===selected&&m.to===i);
        if(choices.length===1){submit(choices[0]);return;}
        if(choices.length>1){note.textContent='Phong cấp cho tốt: chọn một quân.';options.replaceChildren();for(const m of choices){const opt=dom('button','ch-opt',name[m.promotion]);opt.onclick=()=>submit(m);options.append(opt);}options.firstChild.focus();return;}
        selected=selected!==i&&p&&owner(p)===g.turn&&ms.some(m=>m.from===i)?i:null;paint();
      };
    }paint();
  }
  return {id:'chess',name:'Cờ vua',minPlayers:2,maxPlayers:2,description:'Hai người, một bàn 64 ô. Bảo vệ vua và chiếu hết đối thủ.',rules:['Trắng đi trước. Chọn một quân rồi chọn ô đích được đánh dấu. Không được để vua mình bị chiếu.','Có nhập thành, bắt tốt qua đường ở ngay nước kế tiếp và phong cấp thành hậu, xe, tượng hoặc mã.','Chiếu hết thì thắng. Hết nước đi khi không bị chiếu thì hòa. Có thể yêu cầu hòa khi vị trí hiện tại đã lặp 3 lần hoặc đủ 50 nước mỗi bên không đi tốt hay ăn quân; không có thủ tục khai trước nước định đi.','Tự hòa khi lặp 5 lần, đủ 75 nước mỗi bên, hoặc trong các thế thiếu quân thường gặp: hai vua, vua và mã/tượng đấu vua, chỉ còn tượng cùng màu ô. Không xử tự động mọi thế khóa quân hoặc dùng đồng hồ thi đấu.'],css,start,legal,apply,bot,render,status};
}

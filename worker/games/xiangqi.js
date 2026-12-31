// Cờ tướng. Coordinate a0 is the upper-left (Black) corner before rotation.
// Piece movement: WXF 2018, ch. 1. Casual repetition rules intentionally differ.
// Kept self-contained so the same rules can be used by Worker and browser.
export function Xiangqi() {
  const rows=['rheakaehr','.........','.c.....c.','p.p.p.p.p','.........','.........','P.P.P.P.P','.C.....C.','.........','RHEAKAEHR'];
  const names={K:'Tướng',A:'Sĩ',E:'Tượng',H:'Mã',R:'Xe',C:'Pháo',P:'Tốt'};
  const glyph={K:'帥',A:'仕',E:'相',H:'傌',R:'俥',C:'炮',P:'兵',k:'將',a:'士',e:'象',h:'馬',r:'車',c:'砲',p:'卒'};
  const side=p=>p==='.'?-1:(p===p.toUpperCase()?0:1), label=s=>s===0?'Đỏ':'Đen';
  const point=i=>String.fromCharCode(97+i%9)+String(9-Math.floor(i/9));
  const key=(b,t)=>b.join('')+t;
  const inBounds=(x,y)=>x>=0&&x<9&&y>=0&&y<10;
  const inPalace=(s,x,y)=>x>=3&&x<=5&&(s===0?y>=7:y<=2);
  const choices=new WeakMap();
  const ortho=[[1,0],[-1,0],[0,1],[0,-1]], diag=[[1,1],[1,-1],[-1,1],[-1,-1]];
  function start(n){
    if(n!==2)throw Error('Cờ tướng cần 2 người chơi.');
    const board=rows.join('').split('');
    return {board,turn:0,ended:false,winner:null,check:false,message:'Đỏ đi trước.',last:null,ply:0,quiet:0,history:[key(board,0)]};
  }
  function targets(b,i) {
    const p=b[i],s=side(p),type=p.toUpperCase(),x=i%9,y=Math.floor(i/9),out=[];
    const add=(a,c)=>{if(inBounds(a,c)&&side(b[9*c+a])!==s)out.push(9*c+a)};
    if(type==='R'||type==='C'){
      for(const [dx,dy] of ortho){
        let screen=false;
        for(let a=x+dx,c=y+dy;inBounds(a,c);a+=dx,c+=dy){
          const j=9*c+a,z=b[j];
          if(z==='.'){if(!screen)out.push(j);continue;}
          if(type==='C'&&!screen){screen=true;continue;}
          if(side(z)!==s)out.push(j);
          break;
        }
      }
    }else if(type==='H'){
      for(const [dx,dy] of ortho)if(inBounds(x+dx,y+dy)&&b[(y+dy)*9+x+dx]==='.')
        for(const sign of [-1,1])add(x+2*dx+dy*sign,y+2*dy+dx*sign);
    }else if(type==='E'){
      for(const [dx,dy] of diag){const a=x+2*dx,c=y+2*dy;if(inBounds(a,c)&&(s===0?c>=5:c<=4)&&b[(y+dy)*9+x+dx]==='.')add(a,c);}
    }else if(type==='A'||type==='K'){
      for(const [dx,dy] of (type==='A'?diag:ortho))if(inPalace(s,x+dx,y+dy))add(x+dx,y+dy);
    }else if(type==='P'){
      add(x,y+(s===0?-1:1));if(s===0?y<=4:y>=5){add(x-1,y);add(x+1,y);}
    }
    return out;
  }
  // Reverse attacks from a king: avoids generating enemy move trees per candidate.
  function attacked(b,k,by) {
    const x=k%9,y=Math.floor(k/9),own=q=>by===0?q:q.toLowerCase();
    const at=(a,c)=>inBounds(a,c)?b[c*9+a]:null;
    for(const [dx,dy] of ortho){
      let screens=0;
      for(let a=x+dx,c=y+dy;inBounds(a,c);a+=dx,c+=dy){
        const p=at(a,c);if(p==='.')continue;
        if(!screens&&(p===own('R')||(!dx&&p===own('K'))))return true;
        if(screens===1){if(p===own('C'))return true;break;}screens++;
      }
      for(const sign of [-1,1]){
        const hx=x-2*dx-sign*dy,hy=y-2*dy-sign*dx;
        if(at(hx,hy)===own('H')&&at(hx+dx,hy+dy)==='.')return true;
      }
    }
    if(at(x,y+(by===0?1:-1))===own('P'))return true;
    if((by===0?y<=4:y>=5)&&(at(x-1,y)===own('P')||at(x+1,y)===own('P')))return true;
    // Advisors/elephants never reach the opposing palace in a legal position.
    return false;
  }
  function legal(g) {
    if(g.ended)return [];
    const b=g.board.slice(),s=g.turn,k=b.indexOf(s===0?'K':'k'),out=[];
    if(k<0)return out;
    for(let i=0;i<90;i++)if(side(b[i])===s){
      const p=b[i];for(const j of targets(b,i)){
        const cap=b[j];if(cap.toUpperCase()==='K')continue;
        b[j]=p;b[i]='.';
        if(!attacked(b,i===k?j:k,1-s))out.push({type:'move',from:i,to:j});
        b[i]=p;b[j]=cap;
      }
    }return out;
  }
  function apply(g,a,_rng){
    if(!a||a.type!=='move'||!Number.isInteger(a.from)||!Number.isInteger(a.to)||!legal(g).some(m=>m.from===a.from&&m.to===a.to))throw Error('Nước cờ không hợp lệ.');
    const s=g.turn,p=g.board[a.from],cap=g.board[a.to];
    g.board[a.to]=p;g.board[a.from]='.';g.turn=1-s;g.last={from:a.from,to:a.to};g.ply++;
    g.quiet=cap==='.'?g.quiet+1:0;
    if(cap!=='.'||(p.toUpperCase()==='P'&&Math.abs(a.from-a.to)===9))g.history=[];
    const pos=key(g.board,g.turn);g.history.push(pos);
    g.check=attacked(g.board,g.board.indexOf(g.turn===0?'K':'k'),s);
    const log=label(s)+' đi '+names[p.toUpperCase()]+' '+point(a.from)+' → '+point(a.to)+'. ';
    if(!legal(g).length){g.ended=true;g.winner=s;g.result=g.check?'mate':'blocked';g.message=log+label(s)+(g.check?' thắng do chiếu bí.':' thắng do đối phương hết nước đi.');}
    else if(g.history.filter(x=>x===pos).length>=3||g.quiet>=120){g.ended=true;g.winner=null;g.result=g.quiet>=120?'draw-quiet':'draw-repetition';g.message=log+(g.quiet>=120?'Hòa sau 120 lượt không bắt quân.':'Hòa do thế cờ lặp ba lần.');}
    else g.message=log+(g.check?'Chiếu tướng! ':'')+'Đến lượt '+label(g.turn)+'.';
    return g;
  }
  // Derive status from board and terminal result without a schema change.
  function status(g){
    const k=g.board.indexOf(g.turn===0?'K':'k'),checked=k>=0&&attacked(g.board,k,1-g.turn);
    const kind=g.ended?(g.winner===null?'draw':g.result==='mate'||(!g.result&&checked)?'mate':'blocked'):checked?'check':'';
    return {kind,checkedIndex:checked?k:-1,checkedSide:checked?g.turn:null,title:kind==='mate'?'Chiếu bí!':kind==='blocked'?'Hết nước đi!':kind==='draw'?'Hòa cờ':kind==='check'?'Chiếu tướng!':'',sides:[label(0),label(1)]};
  }
  function bot(g){
    const moves=legal(g);if(!moves.length)return null;
    const v={R:90,C:47,H:43,E:20,A:20,P:11};
    const board=g.board.slice(),enemyKing=board.indexOf(g.turn===0?'k':'K');
    let best=-Infinity,pick=moves[0];
    for(const m of moves){
      const p=board[m.from],cap=board[m.to],t=p.toUpperCase();
      let score=(v[cap.toUpperCase()]||0)*10 + (4-Math.abs(m.to%9-4))*.5;
      if(t==='P')score+=Math.floor(m.from/9)!==Math.floor(m.to/9)?2:0;
      board[m.from]='.';board[m.to]=p;
      if(attacked(board,enemyKing,g.turn))score+=4;
      if(g.last&&m.to===g.last.from)score-=1;
      board[m.from]=p;board[m.to]=cap;
      score+=Math.random()*2;if(score>best){best=score;pick=m;}
    }return pick;
  }
  const css=`
.board-xiangqi{width:min(100%,610px);margin:auto;color:#33271c;font:15px system-ui}
.board-xiangqi .xq-paper{position:relative;background:linear-gradient(130deg,#f6dfaf,#e8c58c);border:2px solid #856b49;border-radius:14px;aspect-ratio:9/10;overflow:hidden;isolation:isolate}
.board-xiangqi .xq-lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.board-xiangqi .xq-grid{position:absolute;inset:0;display:grid;grid-template:repeat(10,1fr)/repeat(9,1fr)}
.board-xiangqi .xq-cell{position:relative;display:grid;place-items:center;min-width:0;min-height:0;padding:0;border:0;border-radius:0;background:transparent;cursor:default;color:inherit;touch-action:manipulation}
.board-xiangqi .xq-cell:focus-visible{outline:3px solid #14685b;outline-offset:-4px;border-radius:8px;z-index:3}
.board-xiangqi .xq-disk{display:grid;place-items:center;box-sizing:border-box;width:82%;aspect-ratio:1;border:2px solid currentColor;border-radius:50%;background:radial-gradient(circle at 38% 27%,#fff1cb,#dab476);box-shadow:0 1px 3px #4d351277,inset 0 0 0 2px #f7e5be;font:700 clamp(1.1rem,5.2vw,2.35rem)/1 "Noto Serif CJK SC","SimSun",serif;color:#272c31}
.board-xiangqi .xq-red .xq-disk{color:#982c22}
.board-xiangqi .xq-last{background:radial-gradient(circle,#d491284f 59%,transparent 61%)}
.board-xiangqi .xq-picked{background:radial-gradient(circle,#157063a6 62%,transparent 65%)}
.board-xiangqi .xq-go{cursor:pointer}
.board-xiangqi .xq-go:not(.xq-filled)::after{content:"";width:26%;aspect-ratio:1;border-radius:50%;background:#126b5c}
.board-xiangqi .xq-cell.xq-checked .xq-disk{background:radial-gradient(circle,#ffe2d8,#e57668);outline:4px solid #a82032;outline-offset:-2px}.board-xiangqi .xq-go.xq-filled .xq-disk{outline:3px dashed #126b5c}
.board-xiangqi .xq-own{cursor:pointer}
.board-xiangqi .xq-caption{margin:.55rem 0;color:#eee4c9;font-size:.87rem;text-align:center}
`;
  function render(container,g,{seat,canAct,act}){
    const doc=container.ownerDocument,root=doc.createElement('section');root.className='board-xiangqi';
    const frame=doc.createElement('div');frame.className='xq-paper';root.append(frame);
    const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 900 1000');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','xq-lines');frame.append(svg);
    function line(a,b,c,d){const l=doc.createElementNS(ns,'line');for(const [k,v] of Object.entries({x1:50+100*a,y1:50+100*b,x2:50+100*c,y2:50+100*d,stroke:'#745938','stroke-width':2.8}))l.setAttribute(k,String(v));svg.append(l);}
    for(let y=0;y<10;y++)line(0,y,8,y);
    for(let x=0;x<9;x++){if(!x||x===8)line(x,0,x,9);else{line(x,0,x,4);line(x,5,x,9);}}
    for(const y of [0,7]){line(3,y,5,y+2);line(5,y,3,y+2);}
    for(const [x,txt] of [[245,'SỞ HÀ'],[655,'HÁN GIỚI']]){
      const t=doc.createElementNS(ns,'text');for(const [k,v] of Object.entries({x,y:515,'text-anchor':'middle',fill:'#846644','font-size':28,'letter-spacing':4,'font-family':'serif'}))t.setAttribute(k,String(v));t.textContent=txt;svg.append(t);
    }
    const grid=doc.createElement('div');grid.className='xq-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label','Bàn cờ tướng 9 cột, 10 hàng');frame.append(grid);
    const caption=doc.createElement('p');caption.className='xq-caption';caption.setAttribute('aria-live','polite');root.append(caption);
    const buttons=[],flip=seat===1,moves=canAct&&!g.ended?legal(g):[],sig=key(g.board,g.turn),checkedIndex=status(g).checkedIndex;
    const prev=choices.get(container);let selected=canAct&&prev?.sig===sig?prev.selected:null;
    function paint(){
      for(let i=0;i<90;i++){const el=buttons[i],piece=g.board[i];el.classList.toggle('xq-picked',selected===i);el.classList.toggle('xq-own',moves.some(m=>m.from===i));el.classList.toggle('xq-go',moves.some(m=>m.from===selected&&m.to===i));el.setAttribute('aria-pressed',selected===i?'true':'false');el.setAttribute('aria-label',point(i)+' · '+(piece==='.'?'trống':names[piece.toUpperCase()]+' '+label(side(piece)))+(el.classList.contains('xq-go')?' · có thể đi đến':'')+(i===checkedIndex?' · bị chiếu':''));}
      choices.set(container,{sig,selected});
      caption.textContent=g.ended?g.message:!canAct?'Chờ lượt · '+label(g.turn)+' đang đi':selected==null?'Chọn quân của bạn, rồi chọn giao điểm được đánh dấu.':names[g.board[selected].toUpperCase()]+' '+point(selected)+' · Chọn điểm đến.';
    }
    for(let j=0;j<90;j++){
      const i=flip?89-j:j,p=g.board[i],el=doc.createElement('button');el.type='button';el.className='xq-cell';el.dataset.square=point(i);buttons[i]=el;
      if(g.last&&(i===g.last.from||i===g.last.to))el.classList.add('xq-last');if(i===checkedIndex)el.classList.add('xq-checked');
      if(p!=='.'){el.classList.add('xq-filled',side(p)===0?'xq-red':'xq-black');const token=doc.createElement('span');token.className='xq-disk';token.setAttribute('aria-hidden','true');token.textContent=glyph[p];el.append(token);}
      el.addEventListener('click',()=>{if(!canAct||g.ended)return;const move=moves.find(m=>m.from===selected&&m.to===i);if(move){selected=null;paint();act(move);}else{selected=selected===i?null:moves.some(m=>m.from===i)?i:null;paint();}});
      el.addEventListener('keydown',e=>{const step={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];if(!step)return;const x=j%9+step[0],y=Math.floor(j/9)+step[1];if(inBounds(x,y)){e.preventDefault();buttons[flip?89-(9*y+x):9*y+x].focus();}});
      grid.append(el);
    }paint();container.replaceChildren(root);
  }
  return {id:'xiangqi',name:'Cờ tướng',minPlayers:2,maxPlayers:2,description:'Qua sông, chiếm lộ, chiếu bí tướng đối phương.',
    rules:['Đỏ đi trước. Mỗi lượt di chuyển một quân. Không được để tướng bị chiếu hoặc để hai tướng đối mặt trên cột trống.','Tướng, sĩ giữ trong cung; tượng không qua sông và phải thông mắt. Mã không nhảy qua quân chặn chân.','Xe đi thẳng. Pháo đi như xe khi không bắt quân, nhưng phải có đúng một quân làm ngòi để bắt. Tốt chỉ tiến, qua sông được đi ngang.','Chiếu bí hoặc làm đối phương hết nước hợp lệ đều thắng. Luật bàn giải trí: cùng vị trí và lượt lặp 3 lần hoặc 120 lượt liên tiếp không bắt quân thì hòa; không phân xử trường chiếu/trường tróc như giải WXF.'],css,start,legal,apply,bot,render,status};
}

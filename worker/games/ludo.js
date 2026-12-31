// Cờ cá ngựa: rules, moves and board view. The factory is also served to browsers.
export function Ludo() {
  const names = ['Đỏ', 'Vàng', 'Xanh lá', 'Xanh lam'];
  const gate = 50, end = 56;
  const quarter = [[6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8]];
  function rotate(r,c,k) { for(let i=0;i<k;i++) [r,c]=[c,14-r]; return [r,c]; }
  const track = Array.from({length:4},(_,k)=>quarter.map(([r,c])=>rotate(r,c,k))).flat();
  const stable = [[1,1],[1,4],[4,1],[4,4]];
  const rules = [
    'Luật bàn này: 2–4 người, mỗi bên 4 ngựa, dùng một xúc xắc. Bàn 2 người ngồi đối diện. Đỏ đi trước.',
    'Gieo 1 hoặc 6 có thể xuất một ngựa ra ô đầu màu mình, hoặc chọn ngựa khác đi. Số 6 được gieo thêm nếu đã đi được; không có nước đi thì qua lượt.',
    'Đi đúng số ô theo chiều kim đồng hồ. Không nhảy qua bất kỳ ngựa nào, không đứng chung ô. Đến đúng ô có ngựa đối phương trên đường đua (kể cả ô xuất) thì đá ngựa đó về chuồng.',
    'Phải dừng đúng cửa nhà (ô có cổng). Ở cửa: gieo số nào vào bậc đó nếu đường trống. Trong thang nhà, chỉ lên một bậc khi gieo đúng số của bậc kế tiếp. Thang nhà không bị đá.',
    'Ai xếp đủ bốn ngựa vào bậc 3, 4, 5 và 6 trước thì thắng. Đây là biến thể một xúc xắc, không dùng luật đổ đôi.'
  ];
  function color(g,s) { return g.horses.length===2?s*2:s; }
  function ring(g,s,p) { return (color(g,s)*13+p)%52; }
  function where(g,s,i) {
    const p=g.horses[s][i],k=color(g,s);
    if(p<0)return rotate(...stable[i],k);
    if(p<=gate)return track[ring(g,s,p)];
    return rotate(7,p-gate,k);
  }
  function start(count) {
    if(!Number.isInteger(count)||count<2||count>4)throw Error('Cần từ 2 đến 4 người chơi.');
    return {horses:Array.from({length:count},()=>[-1,-1,-1,-1]),turn:0,phase:'roll',die:0,lastRoll:0,ended:false,winner:null,message:'Đỏ đi trước. Gieo xúc xắc để bắt đầu.'};
  }
  function occupant(g,seat,p,skip) {
    for(let s=0;s<g.horses.length;s++)for(let i=0;i<4;i++){
      if(s===seat&&i===skip)continue;
      const h=g.horses[s][i]; if(h<0)continue;
      if(p<=gate&&h<=gate&&ring(g,s,h)===ring(g,seat,p))return [s,i];
      if(p>gate&&h===p&&s===seat)return [s,i];
    }
    return null;
  }
  function path(g,i,die) {
    let p=g.horses[g.turn][i],q;
    if(p<0){ if(die!==1&&die!==6)return null; q=0; }
    else if(p<gate){q=p+die;if(q>gate)return null;}
    else if(p===gate)q=gate+die;
    else {q=p+1;if(q>end||q-gate!==die)return null;}
    for(let t=p+1;t<q;t++)if(occupant(g,g.turn,t,i))return null;
    const hit=occupant(g,g.turn,q,i);if(hit&&hit[0]===g.turn)return null;
    return {q,hit};
  }
  function legal(g) {
    if(g.ended)return [];
    if(g.phase==='roll')return [{type:'roll'}];
    return [0,1,2,3].filter(i=>path(g,i,g.die)).map(horse=>({type:'move',horse}));
  }
  function apply(g,a,rng) {
    if(g.ended)throw Error('Ván đã kết thúc.');
    if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Nước đi không hợp lệ.');
    const s=g.turn,n=names[color(g,s)],next=()=>(s+1)%g.horses.length;
    if(a.type==='roll'){
      if(g.phase!=='roll'||Object.keys(a).length!==1||!Object.hasOwn(a,'type'))throw Error('Chỉ gửi yêu cầu gieo; kết quả do bàn quyết định.');
      if(typeof rng!=='function')throw Error('Thiếu nguồn gieo xúc xắc.');
      const u=rng();if(!(typeof u==='number'&&Number.isFinite(u)&&u>=0&&u<1))throw Error('Nguồn gieo xúc xắc không hợp lệ.');
      const die=1+Math.floor(6*u);
      g.lastRoll=die;g.phase='move';g.die=die;
      if(!legal(g).length){g.phase='roll';g.die=0;g.turn=next();g.message=n+' gieo '+die+', không có nước đi. Đến lượt '+names[color(g,g.turn)]+'.';}
      else g.message=n+' gieo '+die+'. Chọn ngựa để đi.';
      return g;
    }
    if(a.type!=='move'||g.phase!=='move'||Object.keys(a).length!==2||!Object.hasOwn(a,'type')||!Object.hasOwn(a,'horse')||!Number.isInteger(a.horse)||a.horse<0||a.horse>3)throw Error('Chọn lại ngựa hợp lệ.');
    const i=a.horse,v=path(g,i,g.die);if(!v)throw Error('Ngựa này không đi được.');
    const p=g.horses[s][i],die=g.die;
    if(v.hit)g.horses[v.hit[0]][v.hit[1]]=-1;
    g.horses[s][i]=v.q;g.die=0;g.phase='roll';
    const verb=p===-1?'xuất chuồng':v.q===gate?'tới cửa nhà':v.q>gate?'lên bậc '+(v.q-gate):'tiến '+die+' ô';
    g.message=n+': ngựa '+(i+1)+' '+verb+(v.hit?', đá ngựa '+names[color(g,v.hit[0])].toLowerCase()+' về chuồng':'')+'.';
    if(g.horses[s].every(h=>h>=53)){g.winner=s;g.ended=true;g.phase='done';g.message=n+' đã xếp đủ bốn ngựa vào bậc 3–6 và thắng ván!';}
    else {g.turn=die===6?s:next();g.message+=' '+(die===6?n+' được gieo thêm.':'Đến lượt '+names[color(g,g.turn)]+'.');}
    return g;
  }
  function bot(g) {
    const a=legal(g);if(a.length<2)return a[0]||null;
    const score=x=>{const v=path(g,x.horse,g.die),p=g.horses[g.turn][x.horse];return (v.q>gate?400:0)+(v.hit?180:0)+(v.q===gate?75:0)+(p<0?35:0)+v.q;};
    return a.reduce((x,y)=>score(y)>score(x)?y:x);
  }
  const css = `
.board-ludo{--ink:#263437;--line:#d7cbb3;color:var(--ink);max-width:710px;margin:0 auto;font:500 15px/1.45 system-ui,sans-serif}
.board-ludo .lc0{--p:#a9273c;--wash:#f1c6c2}.board-ludo .lc1{--p:#966100;--wash:#ffe19a}.board-ludo .lc2{--p:#217356;--wash:#bfe5c6}.board-ludo .lc3{--p:#1f5e96;--wash:#bcddef}
.board-ludo .l-rail,.board-ludo .l-moves,.board-ludo .l-summary{display:flex;align-items:center;flex-wrap:wrap;gap:.45rem}
.board-ludo .l-rail,.board-ludo .l-summary{background:#fcf7eb;border:1px solid var(--line);border-radius:10px;padding:.55rem .7rem}.board-ludo .l-rail{justify-content:space-between;margin-bottom:.6rem}
.board-ludo .l-chip{color:var(--p);font-weight:750;border-left:3px solid var(--p);padding-left:.4em}.board-ludo .l-die{font-size:1.7rem;line-height:1;vertical-align:middle;color:#4d4037}
.board-ludo .l-grid{display:grid;grid-template:repeat(15,1fr)/repeat(15,minmax(0,1fr));aspect-ratio:1;width:100%;max-width:580px;margin:auto;background:#e8e0cf;border:4px solid #554831;border-radius:12px;overflow:hidden;isolation:isolate;box-shadow:0 3px 8px #1c120d26}
.board-ludo .l-cell{position:relative;min-width:0;min-height:0;display:grid;place-items:center;line-height:1;color:#52483a;font-size:clamp(9px,2.5vw,16px)}
.board-ludo .l-pad{background:var(--wash)}.board-ludo .l-lane,.board-ludo .l-road{box-shadow:inset 0 0 0 .65px #a5967a;background:#fffcf3}
.board-ludo .l-lane,.board-ludo .l-start,.board-ludo .l-gate{background:var(--wash);color:var(--p);font-weight:800}
.board-ludo .l-nest{border-radius:50%;width:75%;height:75%;border:1.5px dashed var(--p);opacity:.4}
.board-ludo .l-piece{position:absolute;inset:4%;display:flex;justify-content:center;align-items:center;background:var(--p);border:1px solid #fff9;border-radius:42%;color:white;font-weight:800;line-height:1;font-size:clamp(10px,3.1vw,21px);padding:0;box-shadow:0 2px 0 #0004}
.board-ludo .l-piece sup{font-size:.60em;margin-left:-.08em}.board-ludo .l-piece.l-click{cursor:pointer;outline:2px solid #27231c;outline-offset:-1px;background:var(--p);z-index:1}
.board-ludo .l-piece.l-click:focus-visible,.board-ludo .l-btn:focus-visible{outline:3px solid #6941ac;outline-offset:1px}
.board-ludo .l-moves{padding:.6rem 0}.board-ludo .l-btn{font:700 14px/1.25 system-ui;color:#fff;background:#315b51;border:0;border-radius:.65rem;padding:.65rem .85rem;cursor:pointer}.board-ludo .l-btn:disabled{background:#687678;color:white;opacity:.7;cursor:not-allowed}
.board-ludo .l-summary{font-size:.86rem;justify-content:space-around}.board-ludo .l-note{margin:.3rem 0 .55rem;color:inherit;background:#f9f4e8;border-radius:.5rem;padding:.45rem .6rem}
`;
  function render(container,g,{seat,canAct,act}) {
    const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node;};
    const root=el('div','board-ludo'), actions=legal(g), who=color(g,g.turn), active=!!canAct&&!g.ended;
    const rail=el('div','l-rail'), title=el('strong','l-chip lc'+who,g.ended?'Thắng: '+names[color(g,g.winner)]:'Lượt '+names[who]);
    const face=el('span','l-die',g.lastRoll?['','⚀','⚁','⚂','⚃','⚄','⚅'][g.lastRoll]:'⚄');
    face.setAttribute('aria-label',g.lastRoll?'Lần gieo gần nhất: '+g.lastRoll:'Chưa gieo');
    rail.append(title,el('span',null,Number.isInteger(seat)&&seat>=0&&seat<g.horses.length?'Bạn: '+names[color(g,seat)]:'Bàn cá ngựa'),face);
    const grid=el('div','l-grid'),cells=new Map();
    grid.setAttribute('aria-label','Bàn cờ cá ngựa, bốn chuồng ở góc và đường đua ở giữa');
    for(let r=0;r<15;r++)for(let c=0;c<15;c++){const tile=el('div','l-cell');grid.append(tile);cells.set(r+','+c,tile);}
    const cell=([r,c])=>cells.get(r+','+c);
    for(const [r,c] of track)cell([r,c]).classList.add('l-road');
    for(let k=0;k<4;k++){
      for(let r=0;r<6;r++)for(let c=0;c<6;c++)cell(rotate(r,c,k)).classList.add('l-pad','lc'+k);
      for(const spot of stable)cell(rotate(...spot,k)).append(el('span','l-nest'));
      const origin=cell(track[k*13]);origin.classList.add('l-start','lc'+k);origin.textContent=['→','↓','←','↑'][k];
      const door=cell(track[(k*13+gate)%52]);door.classList.add('l-gate','lc'+k);door.textContent='⌂';door.title='Cửa nhà '+names[k];
      for(let h=1;h<=6;h++){const lane=cell(rotate(7,h,k));lane.classList.add('l-lane','lc'+k);lane.textContent=''+h;}
    }
    cell([7,7]).textContent='✦';
    const choices=el('div','l-moves');const summary=el('div','l-summary');
    for(let s=0;s<g.horses.length;s++){
      const k=color(g,s);summary.append(el('span','l-chip lc'+k,names[k]+' '+g.horses[s].filter(p=>p>=53).length+'/4'));
      for(let i=0;i<4;i++){
        const p=g.horses[s][i],a=actions.find(x=>x.type==='move'&&x.horse===i), clickable=active&&s===g.turn&&a;
        const b=el(clickable?'button':'span','l-piece lc'+k+(clickable?' l-click':''),'♞');
        const label='Ngựa '+names[k]+' '+(i+1)+', '+(p<0?'chờ xuất chuồng':p>gate?'bậc '+(p-gate):p===gate?'cửa nhà':'trên đường đua');
        b.title=label;b.setAttribute('aria-label',label);b.append(el('sup',null,''+(i+1)));cell(where(g,s,i)).append(b);
        if(clickable){b.type='button';b.onclick=()=>act(a);const alt=el('button','l-btn',(p<0?'Xuất ngựa ':'Đi ngựa ')+(i+1));alt.type='button';alt.onclick=()=>act(a);choices.append(alt);}
      }
    }
    if(!g.ended&&g.phase==='roll'){const b=el('button','l-btn','Gieo xúc xắc');b.type='button';b.disabled=!active;b.onclick=()=>act({type:'roll'});choices.append(b);}
    if(!active&&!g.ended)choices.append(el('span','l-note','Đang chờ '+names[who]+'…'));
    const msg=el('p','l-note',g.message);msg.setAttribute('role','status');root.append(rail,grid,choices,msg,summary);container.replaceChildren(root);
  }
  return {id:'ludo',name:'Cờ cá ngựa',minPlayers:2,maxPlayers:4,description:'Gieo xúc xắc, đua bốn ngựa về chuồng đích.',rules,css,start,legal,apply,bot,render};
}

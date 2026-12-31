import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../worker/games/chess.js';
const E=Chess(), at=s=>'abcdefgh'.indexOf(s[0])+(+s[1]-1)*8,m=(a,b,p)=>({from:at(a),to:at(b),...(p?{promotion:p}:{})});
const play=(g,a,b,p)=>E.apply(g,m(a,b,p)), has=(g,a,b,p)=>E.legal(g).some(x=>x.from===at(a)&&x.to===at(b)&&x.promotion===p);
function fen(f){const [s,t,r,ep,h]=f.split(' '),g=E.start(2);g.board=s.split('/').reverse().flatMap(row=>[...row].flatMap(x=>/\d/.test(x)?Array(+x).fill(''):[x]));return Object.assign(g,{turn:t==='w'?0:1,castle:r==='-'?'':r,ep:ep==='-'?-1:at(ep),half:+h,repeats:{}});}
function perft(g,d){const ms=E.legal(g);if(d===1)return ms.length;return ms.reduce((res,a)=>{const h=structuredClone(g);E.apply(h,a);return res+perft(h,d-1);},0);}
test('initial position, immutable invalid moves and JSON replay',()=>{const g=E.start(2);assert.equal(g.board.filter(Boolean).length,32);assert.deepEqual(g,JSON.parse(JSON.stringify(g)));assert.throws(()=>E.start(3));for(const a of [null,[],{claim:true},m('e2','e5'),m('e7','e5'),{...m('e2','e4'),extra:2}]){const old=JSON.stringify(g);assert.throws(()=>E.apply(g,a));assert.equal(JSON.stringify(g),old);}});
test('perft start and Kiwipete',()=>{for(const [g,expected] of [[E.start(2),[20,400,8902]],[fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0'),[48,2039,97862]]])expected.forEach((n,i)=>assert.equal(perft(g,i+1),n));});
test('castling rights, rook movement and no crossing attacks',()=>{const g=fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0');play(g,'e1','g1');assert.equal(g.board[at('f1')],'R');assert.equal(g.board[at('h1')],'');assert.equal(g.castle,'kq');play(g,'e8','c8');assert.equal(g.board[at('d8')],'r');assert.equal(g.castle,'');const t=fen('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0');assert.ok(!has(t,'e1','g1')&&has(t,'e1','c1'));});
test('en passant timing and pinned pawn',()=>{const g=E.start(2);for(const a of [['e2','e4'],['a7','a6'],['e4','e5'],['d7','d5']])play(g,...a);assert.ok(has(g,'e5','d6'));const t=structuredClone(g);play(t,'h2','h3');play(t,'h7','h6');assert.ok(!has(t,'e5','d6'));play(g,'e5','d6');assert.equal(g.board[at('d5')],'');assert.ok(!has(fen('k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0'),'e5','d6'));});
test('four valid promotion choices',()=>{const g=fen('4k3/P7/8/8/8/8/8/4K3 w - - 0');assert.ok(!has(g,'a7','a8'));for(const p of ['q','r','b','n']){const t=structuredClone(g);play(t,'a7','a8',p);assert.equal(t.board[at('a8')],p.toUpperCase());}});
test('checkmate and terminal state',()=>{const g=E.start(2);for(const a of [['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']])play(g,...a);assert.equal(g.winner,1);assert.ok(g.ended);assert.deepEqual(E.legal(g),[]);assert.throws(()=>play(g,'a2','a3'));});
test('stalemate and dead material',()=>{const g=fen('k7/8/2K5/1Q6/8/8/8/8 w - - 0');play(g,'b5','b6');assert.ok(g.ended&&g.winner===null);const h=fen('7k/8/8/8/8/8/1n6/2B1K3 w - - 0');play(h,'c1','b2');assert.ok(h.ended&&h.winner===null);});
test('threefold current-position claim and automatic fivefold',()=>{const g=E.start(2),cycle=()=>{for(const x of [['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8']])play(g,...x);};cycle();cycle();assert.ok(!g.ended&&E.legal(g).some(x=>x.claim));const t=structuredClone(g);E.apply(t,{claim:true});assert.ok(t.ended);cycle();cycle();assert.ok(g.ended&&g.winner===null);});
test('50/75 move rules, checkmate precedence',()=>{const g=fen('7k/8/8/8/8/8/8/R3K3 w - - 99');play(g,'a1','a2');assert.ok(E.legal(g).some(x=>x.claim));g.half=149;play(g,'h8','g8');assert.ok(g.ended&&g.winner===null);const h=fen('7k/8/5KQ1/8/8/8/8/8 w - - 149');play(h,'g6','g7');assert.equal(h.winner,0);});
test('serialized browser rules and legal bot moves',()=>{const f=Function('return ('+Chess.toString()+')')()(),g=f.start(2);for(let i=0;i<50&&!g.ended;i++){const a=f.bot(g);assert.ok(f.legal(g).some(x=>JSON.stringify(x)===JSON.stringify(a)));f.apply(g,a);}});
test('rendering, board orientation, highlights, submitted moves and four promotion buttons',async()=>{
  const old=globalThis.document;
  class Element{
    children=[];attributes={};classes=new Set();
    classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c)};
    append(...xs){this.children.push(...xs);}
    replaceChildren(...xs){this.children=xs;}
    setAttribute(k,v){this.attributes[k]=v;}
    get firstChild(){return this.children[0];}
    focus(){this.focused=true;}
  }
  globalThis.document={createElement:()=>new Element()};
  try{
    const run=(g,seat,canAct)=>{const host=new Element(),before=JSON.stringify(g),sent=[];
      E.render(host,g,{seat,canAct,act:a=>sent.push(a)});
      const [grid,panel]=host.children[0].children;
      const sq=c=>grid.children.find(b=>b.attributes['aria-label'].startsWith(c+' '));
      assert.equal(grid.children.length,64);assert.equal(JSON.stringify(g),before);
      return {grid,panel,sq,sent};
    };
    const g=E.start(2),view=run(g,0,true);
    assert.ok(view.grid.firstChild.attributes['aria-label'].startsWith('a8 '));
    view.sq('e2').onclick();assert.ok(view.sq('e4').classes.has('ch-target'));view.sq('e4').onclick();await Promise.resolve();
    assert.deepEqual(view.sent,[m('e2','e4')]);assert.equal(g.turn,0);assert.equal(g.board[at('e2')],'P');
    const black=run(g,1,false);assert.ok(black.grid.firstChild.attributes['aria-label'].startsWith('h1 '));black.sq('e2').onclick();black.sq('e4').onclick();await Promise.resolve();assert.deepEqual(black.sent,[]);
    const promo=run(fen('4k3/P7/8/8/8/8/8/4K3 w - - 0'),0,true);
    promo.sq('a7').onclick();promo.sq('a8').onclick();const opts=promo.panel.children[1].children;
    assert.equal(opts.length,4);assert.equal(opts[0].focused,true);assert.deepEqual(promo.sent,[]);opts[0].onclick();await Promise.resolve();assert.equal(promo.sent.length,1);assert.ok(['q','r','b','n'].includes(promo.sent[0].promotion));
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});

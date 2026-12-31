import {HUB_VERSION,GAME_RELEASES} from '../worker/shared/release.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';

// Run the scripts shipped inside the actual HTML, including the injected game factories.
export async function smokePages(worker){
 for(const p of ['/','/chess','/xiangqi','/ludo','/moto']){
  const res=await worker.fetch(new Request('https://test.local'+p),{});assert.equal(res.status,200);
  const html=await res.text(),body=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for(const [link,release] of Object.entries(GAME_RELEASES)){assert.ok(html.includes('href="'+link+'"'));assert.ok(html.includes('href="'+link+'"'+(link===p?' aria-current="page"':'')+' data-game-version="'+release.version+'"'));assert.ok(html.includes('aria-label="Phiên bản '+release.version+'">'+release.version+'</small>'));}
  assert.ok(html.includes('href="'+p+'" aria-current="page"'));assert.ok(html.includes('class="hub-version"')&&html.includes(HUB_VERSION));new vm.Script(body);
  if(p==='/moto'){assert.ok(html.includes('id="race"'));assert.ok(html.includes('id="setup"'));assert.equal([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].length,4);for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);continue;}
  if(p==='/')continue;
  const elements=new Map();const el=id=>{if(!elements.has(id))elements.set(id,{dataset:{},value:id==='capacity'?'2':'',hidden:false,replaceChildren(){},append(){}});return elements.get(id)};
  const store=new Map();const ctx={URLSearchParams,location:{search:''},sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},document:{getElementById:el,addEventListener(){}},setTimeout(){},clearTimeout(){}};
  vm.runInNewContext(body,ctx);
  assert.equal(typeof el('practice').onclick,'function');
  const expression=body.slice(body.lastIndexOf(')((')+2).replace(/\);\s*$/,'');
  const game=vm.runInNewContext(expression,{}),g=game.start(2);
  assert.ok(game.legal(g).length>0);assert.equal(game.id,p.slice(1));
 }
}

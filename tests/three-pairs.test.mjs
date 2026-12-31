import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import worker,{Engine} from '../worker/index.js';
import {threePairsPath,threePairsSha256} from '../worker/games/tien-len/three-pairs-media.js';
const E=Engine(),env={},url='https://test.local'+threePairsPath;
test('silent alpha webm is served independently with correct bytes, HEAD, range, cache',async()=>{
 const r=await worker.fetch(new Request(url),env);
 assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'video/webm');
 const bytes=Buffer.from(await r.arrayBuffer());assert.equal(bytes.length,1090929);assert.equal(createHash('sha256').update(bytes).digest('hex'),threePairsSha256);assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3');
 assert.ok(gzipSync(bytes).length<1500000);
 const head=await worker.fetch(new Request(url,{method:'HEAD'}),env);assert.equal(head.headers.get('content-length'),String(bytes.length));assert.equal((await head.arrayBuffer()).byteLength,0);
 const part=await worker.fetch(new Request(url,{headers:{range:'bytes=0-99'}}),env);assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes 0-99/'+bytes.length);assert.deepEqual(Buffer.from(await part.arrayBuffer()),bytes.subarray(0,100));
 const suffix=await worker.fetch(new Request(url,{headers:{range:'bytes=-50'}}),env);assert.equal(suffix.status,206);assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),bytes.subarray(-50));
 assert.equal((await worker.fetch(new Request(url,{headers:{range:'bytes=99999999-'}}),env)).status,416);
 assert.equal((await worker.fetch(new Request(url,{headers:{'if-none-match':r.headers.get('etag')}}),env)).status,304);
 assert.equal((await worker.fetch(new Request(url,{method:'POST'}),env)).status,405);
 const html=await (await worker.fetch(new Request('https://test.local/'),env)).text();assert.ok(html.includes('data-src="'+threePairsPath+'"'));assert.ok(html.includes('pointer-events:none'));assert.ok(html.includes('prefers-reduced-motion'));
});
function game(table,cards){
 const g=E.start([{name:'A'},{name:'B'}]);Object.assign(g,{hands:[[50,47,46],[...cards,44]],table,last:0,turn:1,first:false,winner:null,firstWinner:null,instantWin:null,placements:[null,null],rankPoints:[0,0],chopPoints:[0,0],scoreHistory:[],passed:[],seq:0,chop:null,history:[]});return g;
}
test('only three-pairs chopping pigs triggers long video, other legal chops use correct B points',()=>{
 const pairs=[0,1,4,5,8,9],quad=[0,1,2,3],four=[0,1,4,5,8,9,12,13];
 for(const [table,cards,kind,points] of [[[50],pairs,'three-pairs',2],[[48],pairs,'three-pairs',1],[[50],quad,'quad',2],[[48,50],four,'other-pairs',3],[[48,50],quad,'quad',3],[[50],four,'other-pairs',2]]){
  const g=game(table,cards);E.move(g,1,cards);assert.equal(g.chop.kind,kind);assert.equal(g.chop.points,points);assert.deepEqual(g.chopPoints,[-points,points]);
 }
 const g=game([48,50],pairs);assert.throws(()=>E.move(g,1,pairs));assert.equal(g.chop,null);
 const h=game([],pairs);E.move(h,1,pairs);assert.equal(h.chop,null);
 const ordinaryBomb=game([12,13,16,17,20,21],four.map(c=>c+24));E.move(ordinaryBomb,1,four.map(c=>c+24).filter(c=>c<48));assert.notEqual(ordinaryBomb.chop.kind,'three-pairs');
});

// Synthetic shuffles for tests only, never imported by the Worker.
import assert from 'node:assert/strict';
import {Engine} from '../worker/games/tien-len/engine.js';
const E=Engine();
export function ordinaryDeck(){
 for(;;){const d=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]]}
 if([0,1,2,3].every(i=>!E.instantReason(d.slice(i*13,i*13+13))))return d;}
}
export function withDeck(deck,fn){
 assert.equal(deck.length,52);assert.equal(new Set(deck).size,52);
 const src=Array.from({length:52},(_,i)=>i),choices=[];
 for(let i=51;i>0;i--){const j=src.indexOf(deck[i]);assert.ok(j>=0&&j<=i);choices.push(j);[src[i],src[j]]=[src[j],src[i]]}assert.deepEqual(src,deck);
 const original=crypto.getRandomValues;
 crypto.getRandomValues=function(buf){if(buf instanceof Uint32Array&&buf.length===1&&choices.length){buf[0]=choices.shift();return buf}return original.call(this,buf)};
 const restore=()=>{crypto.getRandomValues=original;assert.equal(choices.length,0,'entire synthetic deck consumed')};
 try{const out=fn();if(out&&typeof out.then==='function')return out.finally(restore);restore();return out}catch(e){crypto.getRandomValues=original;throw e}
}
export function deckWith(seats){
 const used=new Set(seats.flat());assert.equal(used.size,seats.flat().length);const available=Array.from({length:52},(_,i)=>i).filter(c=>!used.has(c));return [...seats.flatMap(h=>{assert.equal(h.length,13);return h}),...available];
}

import {api,view} from './games/tien-len/api.js';
import {Engine} from './games/tien-len/engine.js';
import {tienLenPage} from './games/tien-len/page.js';
import {motoPage} from './games/moto-page.js';
import {reactionMedia} from './games/tien-len/reaction-media.js';
import {threePairsMedia,threePairsPath} from './games/tien-len/three-pairs-media.js';
import {Chess} from './games/chess.js';
import {Xiangqi} from './games/xiangqi.js';
import {Ludo} from './games/ludo.js';
import {boardApi} from './shared/rooms.js';
import {boardPage} from './shared/board-page.js';
export {Engine,api,view};
const factories=new Map([['chess',Chess],['xiangqi',Xiangqi],['ludo',Ludo]]);
const registry=new Map([...factories].map(([id,f])=>[id,f()]));
export default {async fetch(req,env){
 const path=new URL(req.url).pathname;
 if(path===threePairsPath)return threePairsMedia(req);
 const reaction=reactionMedia(req,path);if(reaction)return reaction;
 if(path.startsWith('/api/'))return api(req,env);
 const m=path.match(/^\/board\/api\/(chess|ludo|xiangqi)\/([a-z]+)$/);
 if(m)return boardApi(req,env,registry.get(m[1]),m[2]);
 const id=path.replace(/^\/|\/$/g,''),f=factories.get(id);
 const moto=id==='moto';
 if(path!=='/'&&!f&&!moto)return new Response('Không tìm thấy',{status:404});
 if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405});
 return new Response(req.method==='HEAD'?null:moto?motoPage():f?boardPage(f):tienLenPage(),{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin'}})
}};

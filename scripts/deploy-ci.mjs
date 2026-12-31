// Scoped CI deployment: only update the existing giaitri Worker, no routing or
// D1 management API calls. Never log or write the API token.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {HUB_VERSION,GAME_RELEASES} from '../worker/shared/release.js';
const root=new URL('../.cloudflare/output/v1/workers/default/',import.meta.url);
const cfg=JSON.parse(await readFile(new URL('worker.config.json',root),'utf8'));
const db=process.env.TIENLEN_D1_ID;
assert.match(db||'',/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,'D1 ID required from repository variables');
assert.equal(cfg.name,'giaitri');assert.equal(cfg.env.DB.type,'d1');assert.equal(cfg.env.DB.id,db);
assert.equal(cfg.env.DB.name,'tien-len-mien-nam-v5');assert.deepEqual(Object.keys(cfg.env),['DB']);
assert.equal(cfg.workersDev,true);assert.equal(cfg.previewUrls,false);
assert.equal(cfg.manifest.mainModule,'index.js');assert.equal(Object.keys(cfg.manifest.modules||{}).length,0,'unexpected extra modules');
assert.match(cfg.compatibilityDate,/^\d{4}-\d{2}-\d{2}$/);
const bundle=await readFile(new URL('bundle/index.js',root));
assert.ok(bundle.length>0);
const sha=createHash('sha256').update(bundle).digest('hex');
console.log('Verified build:',HUB_VERSION,bundle.length+' bytes','SHA256',sha);
if(process.argv.includes('--verify-artifact'))process.exit(0);
const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN;
assert.match(account||'',/^[a-f0-9]{32}$/i,'Cloudflare account ID required');
assert.ok(token,'Cloudflare API token required');
const path='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/giaitri';
async function request(url,init={}){
 const res=await fetch(url,{...init,headers:{Authorization:'Bearer '+token,...init.headers}});
 const data=await res.json();
 if(!res.ok||data.success!==true){const safe=JSON.stringify(data.errors||[]).split(token).join('[REDACTED]');throw Error('Cloudflare HTTP '+res.status+' '+safe)}
 return data.result;
}
const before=await request(path+'/deployments');
assert.ok(before.deployments?.[0]?.versions?.length,'existing Worker deployment required');
const meta={main_module:'index.js',compatibility_date:cfg.compatibilityDate,observability:cfg.observability||{enabled:false},bindings:[{type:'d1',name:'DB',id:db}]};
const form=new FormData();
form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}));
form.append('index.js',new Blob([bundle],{type:'application/javascript+module'}),'index.js');
const out=await request(path,{method:'PUT',body:form});
assert.equal(out.id,'giaitri');
const norm=x=>String(x||'').replaceAll('-','').toLowerCase();
assert.ok(out.deployment_id,'deployment version missing');
let deployment;
for(let attempt=0;attempt<10;attempt++){
 const r=await request(path+'/deployments');deployment=r.deployments?.[0];
 if(deployment?.versions?.length===1&&deployment.versions[0].percentage===100&&norm(deployment.versions[0].version_id)===norm(out.deployment_id))break;
 await new Promise(r=>setTimeout(r,1000));
}
assert.ok(deployment?.versions?.length===1&&deployment.versions[0].percentage===100&&norm(deployment.versions[0].version_id)===norm(out.deployment_id),'new version not active');
console.log('Deployed Giaitri Worker',deployment.versions[0].version_id,'100%');
const origin='https://giaitri.anhembanker.workers.dev';
let ok=false;
for(let attempt=0;attempt<12;attempt++){
 const checks=await Promise.all(Object.entries(GAME_RELEASES).map(async([p,r])=>{try{const resp=await fetch(origin+p+'?ci='+Date.now(),{cache:'no-store'});const html=await resp.text();return resp.ok&&html.includes(HUB_VERSION)&&html.includes('data-game-version="'+r.version+'"')}catch{return false}}));
 if(checks.every(Boolean)){ok=true;break}
 await new Promise(r=>setTimeout(r,2500));
}
assert.ok(ok,'deployment active but public version check did not converge');
console.log('Live verification: all five tabs passed',HUB_VERSION);

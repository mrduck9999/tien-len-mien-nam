import {smokePages} from './smoke-pages.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import worker from '../.cloudflare/output/v1/workers/default/bundle/index.js';
import { db } from './local-db.mjs';

const config = JSON.parse(await readFile(new URL('../.cloudflare/output/v1/workers/default/worker.config.json',import.meta.url),'utf8'));
assert.equal(config.name,'giaitri');
assert.equal(config.env.DB.id,process.env.TIENLEN_D1_ID);
assert.equal(config.workersDev,true);
assert.equal(config.previewUrls,false);
const env={DB:db()};
const response=await worker.fetch(new Request('https://test.local/'),env);
assert.equal(response.status,200);
const html=await response.text();
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
new vm.Script(script);
const E=vm.runInNewContext(script.split(';(function Client')[0]+';Engine()');
assert.equal(E.classify([0,1,2,3]).type,'quad');
assert.equal(typeof E.suggest,'function');
assert.ok(html.includes('function teamSuggest'));
const r=await worker.fetch(new Request('https://test.local/api/create',{
  method:'POST',body:JSON.stringify({name:'CI QA',timeoutSeconds:0,showOpponentCounts:false}),
  headers:{'content-type':'application/json'}
}),env);
assert.equal(r.status,200);
const created=await r.json();
assert.equal(created.rules.showOpponentCounts,false);
console.log('Cloudflare build smoke test passed (config, bundled browser Engine, isolated local SQLite API).');

await smokePages(worker);
console.log('Validated five tabs and embedded browser game factories.');

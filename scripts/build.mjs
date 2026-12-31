import {build} from 'vite';
import {copyFile,cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
await build({root,configFile:false,build:{emptyOutDir:false,outDir:'dist/server',minify:false,lib:{entry:'worker/index.js',formats:['es'],fileName:()=> 'index.js'}}});
await mkdir(new URL('../dist/.openai/',import.meta.url),{recursive:true});
await copyFile(new URL('../.openai/hosting.json',import.meta.url),new URL('../dist/.openai/hosting.json',import.meta.url));
await cp(new URL('../drizzle/',import.meta.url),new URL('../dist/drizzle/',import.meta.url),{recursive:true});
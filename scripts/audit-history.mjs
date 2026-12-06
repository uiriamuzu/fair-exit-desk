import { execFileSync } from 'node:child_process';
import { existsSync,readFileSync } from 'node:fs';
import { createPrivateKey,createPublicKey } from 'node:crypto';
const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024});
const blobs=new Map();
for(const line of git('rev-list','--objects','--all').toString().trim().split('\n')){
  const pos=line.indexOf(' '); if(pos>=0)blobs.set(line.slice(0,pos),line.slice(pos+1));
}
const localKey=existsSync('.env')?readFileSync('.env','utf8').match(/^CG_API_KEY\s*=\s*([^\r\n]+)/m)?.[1].trim().replace(/^['"]|['"]$/g,''):undefined;
let scanned=0, findings=0;
for(const [oid,path] of blobs){
  if(git('cat-file','-t',oid).toString().trim()!=='blob')continue;
  scanned++;
  const body=git('cat-file','blob',oid).toString();
  let flagged=/(^|\/)(?:\.env|\.local\/|[^/]*-keypair\.json$)/.test(path)&&!path.endsWith('.env.example');
  flagged ||= Boolean(localKey&&body.includes(localKey));
  for(const match of body.matchAll(/\[\s*(?:\d{1,3}\s*,\s*){63}\d{1,3}\s*\]/g)){
    const bytes=JSON.parse(match[0]);if(bytes.some(n=>n>255))continue;
    const raw=Buffer.from(bytes);
    const seed=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),raw.subarray(0,32)]),format:'der',type:'pkcs8'});
    if(createPublicKey(seed).export({format:'der',type:'spki'}).subarray(-32).equals(raw.subarray(32)))flagged=true;
  }
  if(flagged){findings++; console.error('Review Git blob',oid,path);}
}
console.log(scanned,'unique historical blobs inspected;',findings,'findings. Current local API key check:',localKey?'performed':'unavailable');
if(findings)process.exitCode=1;

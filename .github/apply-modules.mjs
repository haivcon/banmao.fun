import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const modules=JSON.parse(fs.readFileSync(new URL('./modules.json',import.meta.url)));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024}).trimEnd();
const managed=new Set();
for(const m of modules){
  const source=path.resolve(process.argv[2],process.argv[3]==="local"?"banmao."+m.name:m.name);
  if(!fs.existsSync(path.join(source,'.git'))){console.log('Not configured',m.name);continue}
  const rev=git('-C',source,'rev-parse','HEAD');
  const scope=[...m.directories,...m.files];
  const tree=(repo,ref)=>git('-C',repo,'ls-tree','-rz',ref,'--',...scope).split('\0').filter(Boolean).map(row=>{
    const [,name]=/^100644 blob [a-f0-9]{40}\t(.+)$/.exec(row)??[];
    if(!name||name.split('/').some(s=>!/^[-\w\[\]@][\w. @\[\]-]*$/.test(s)||/[. ]$/.test(s))||
       !(m.files.includes(name)||m.directories.some(d=>name.startsWith(d+'/'))))throw Error('Invalid path '+row);
    return name;
  });
  const incoming=tree(source,'HEAD'),current=tree('.','HEAD');
  for(const f of m.required)if(!incoming.includes(f))throw Error('Missing '+f);
  const paths=[...new Set([...incoming,...current])];
  for(const file of paths){
    const key=file.toLowerCase();
    if(managed.has(key))throw Error('Conflicting path '+file);
    managed.add(key);
  }
  git('fetch','--quiet','--no-tags','--no-recurse-submodules',source,'HEAD');
  git('--literal-pathspecs','restore','--source='+rev,'--staged','--worktree','--',...paths);
  console.log(m.name,rev,incoming.length);
}
for(const f of git('diff','--cached','--no-renames','--name-only','-z').split('\0').filter(Boolean))
  if(!managed.has(f.toLowerCase()))throw Error('Unexpected file '+f);

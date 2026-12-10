'use strict';
// Public post metadata only. No login, API key or private account lookup.
const fs=require('node:fs');
const path='player-avatars.json';
const records=JSON.parse(fs.readFileSync('data.json','utf8')).records;
const aliases={'brack rabbit':'black rabbit','black rabbit':'black rabbit','被神眷顾的小初':'被神眷顧的小初'};
const display={'black rabbit':'Black Rabbit','sour':'기플','hmmm':'Hmmm'};
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
function key(raw){
  const s=String(raw??'').trim();
  if(!s||/^noname(?:\b|[\d._-])/i.test(s)||/^deleted\d*$/i.test(s)||s==='不明')return '';
  return aliases[s.toLowerCase()]||aliases[s]||s.toLowerCase();
}
function post(raw){
  try{
    const u=new URL(raw),h=u.hostname.replace(/^www\./,'').toLowerCase();
    if(h==='youtu.be'||h==='youtube.com'||h==='m.youtube.com'){
      const id=h==='youtu.be'?u.pathname.split('/')[1]:u.searchParams.get('v')||/^\/(?:shorts|live)\/([^/]+)/.exec(u.pathname)?.[1];
      if(/^[\w-]{11}$/.test(id||''))return {provider:'youtube',id};
    }
    if(h==='bilibili.com'){
      const id=/\/video\/(BV[A-Za-z0-9]+|av\d+)/.exec(u.pathname)?.[1];
      if(id)return {provider:'bilibili',id};
    }
    if(h==='x.com'||h==='twitter.com'){
      const m=/^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/.exec(u.pathname);
      if(m)return {provider:'x',id:m[2],handle:m[1].toLowerCase()};
    }
  }catch{}
}
function safeImage(raw){
  try{
    const u=new URL(String(raw).replace(/^http:/,'https:'));
    if(u.protocol==='https:'&&(['yt3.googleusercontent.com','yt3.ggpht.com','pbs.twimg.com'].includes(u.hostname)||/^i[0-9]+\.hdslb\.com$/.test(u.hostname)))return u.href;
  }catch{}
  return '';
}
function youtubeAccount(raw){
  try{
    const u=new URL(raw),p=u.pathname.split('/').filter(Boolean);
    if(!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))return '';
    if(p[0]==='channel'&&/^UC[\w-]{22}$/.test(p[1]||''))return 'https://www.youtube.com/channel/'+p[1];
    if(p[0]?.startsWith('@')&&p[0].length>1)return 'https://www.youtube.com/'+p[0];
    if(['user','c'].includes(p[0])&&p[1])return 'https://www.youtube.com/'+p[0]+'/'+p[1];
  }catch{}
  return '';
}
const blocked=new Set();
async function request(url,type='json'){
  const host=new URL(url).hostname;
  if(blocked.has(host))return null;
  try{
    const r=await fetch(url,{signal:AbortSignal.timeout(8000),headers:{'User-Agent':'NogachaLibrary/1.0 (public profile metadata)','Accept-Language':'en-US,en;q=0.8'}});
    if([429,403].includes(r.status)){blocked.add(host);console.warn('Provider restricted requests:',host,r.status);return null;}
    if(!r.ok)return null;
    return type==='json'?await r.json():await r.text();
  }catch{return null;}
}
function metaImage(html){
  for(const tag of (html||'').match(/<meta\b[^>]*>/gi)||[]){
    if(!/\b(?:property|name)\s*=\s*["'](?:og:image|twitter:image)["']/i.test(tag))continue;
    const content=/\bcontent\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const image=safeImage(content?.replace(/&amp;/g,'&'));if(image)return image;
  }
  return '';
}
async function metadata(p){
  if(p.provider==='youtube'){
    const d=await request('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+p.id));
    const account=youtubeAccount(d?.author_url);
    if(account&&d.author_name)return {account,name:d.author_name,provider:p.provider,post:p.id};
  }
  if(p.provider==='bilibili'){
    const query=p.id.startsWith('BV')?'bvid='+p.id:'aid='+p.id.slice(2);
    const d=await request('https://api.bilibili.com/x/web-interface/view?'+query);
    const o=d?.data?.owner;
    if(d?.code===0&&o?.mid&&o.name)return {account:String(o.mid),name:o.name,image:safeImage(o.face),provider:p.provider,post:p.id};
  }
  // X profile pages may restrict automated requests; only use public metadata.
  if(p.provider==='x'){
    const d=await request('https://publish.twitter.com/oembed?omit_script=true&url='+encodeURIComponent('https://x.com/'+p.handle+'/status/'+p.id));
    if(d?.author_name&&d?.author_url&&new RegExp('/'+p.handle+'/?$','i').test(d.author_url))return {account:p.handle,name:d.author_name,provider:p.provider,post:p.id};
  }
  return null;
}
async function imageFor(m){
  if(m.image)return m.image;
  if(m.provider==='youtube')return metaImage(await request(m.account,'html'));
  if(m.provider==='x')return metaImage(await request('https://x.com/'+m.account,'html'));
  return '';
}
const groups=new Map(),owners=new Map();
for(const r of records){
  const k=key(r.player);if(!k)continue;
  if(!groups.has(k))groups.set(k,{names:new Set([norm(k),norm(display[k])].filter(Boolean)),posts:new Map()});
  const g=groups.get(k);g.names.add(norm(r.player));
  const p=post(r.url);if(!p)continue;
  const id=p.provider+':'+p.id;g.posts.set(id,p);
  if(!owners.has(id))owners.set(id,new Set());owners.get(id).add(k);
}
let previous={};try{previous=JSON.parse(fs.readFileSync(path,'utf8')).players||{}}catch{}
const result={};
async function resolve(k,g){
  const old=previous[k];
  if(old&&safeImage(old.image)&&g.posts.has(old.provider+':'+old.post)&&owners.get(old.provider+':'+old.post)?.size===1)result[k]=old;
  if(result[k]&&Date.now()-Date.parse(old.checked||0)<30*86400000)return;
  const candidates=[...g.posts.values()].filter(p=>owners.get(p.provider+':'+p.id)?.size===1);
  for(const provider of ['youtube','bilibili','x']){
    const votes=new Map();
    for(const p of candidates.filter(x=>x.provider===provider).slice(0,6)){
      const m=await metadata(p);if(!m)continue;
      if(!votes.has(m.account))votes.set(m.account,[]);votes.get(m.account).push(m);
      if(g.names.has(norm(m.name))){
        const image=await imageFor(m);if(image){result[k]={image,provider,post:m.post,checked:new Date().toISOString()};return;}
      }
    }
    if(votes.size===1){
      const ms=[...votes.values()][0];
      if(ms.length>=2){const image=await imageFor(ms[0]);if(image){result[k]={image,provider,post:ms[0].post,checked:new Date().toISOString()};return;}}
    }
  }
}
async function main(){
  const queue=[...groups.entries()].sort((a,b)=>b[1].posts.size-a[1].posts.size);
  let next=0;
  await Promise.all(Array.from({length:3},async()=>{while(next<queue.length){const [k,g]=queue[next++];await resolve(k,g);}}));
  const ordered=Object.fromEntries(Object.entries(result).sort(([a],[b])=>a.localeCompare(b)));
  const body=JSON.stringify({players:ordered},null,2)+'\n';
  if(!fs.existsSync(path)||fs.readFileSync(path,'utf8')!==body)fs.writeFileSync(path,body);
  console.log('Verified avatar images:',Object.keys(ordered).length,'/',groups.size);
}
main().catch(e=>{console.error(e);process.exitCode=1});

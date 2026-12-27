'use strict';
// Public JDB / BE sources. Never treat an error page as a valid game resource.
const resourceRequests=new Map();
function gameResource(repo,path,parse,ttl=900000){
 const key=repo+'/'+path;
 const old=resourceRequests.get(key);
 if(old&&old.until>Date.now())return old.promise;
 const promise=(async()=>{
  const urls=['https://raw.githubusercontent.com/JarJarBlink/'+repo+'/main/'+path,
              'https://cdn.jsdelivr.net/gh/JarJarBlink/'+repo+'@main/'+path];
  for(const url of urls){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
   try{
    const result=await fetch(url,{cache:'no-cache',referrerPolicy:'no-referrer',signal:controller.signal});
    if(result.ok){
     const value=await result.text();
     if(value.trim()&&!/^\s*</.test(value))return parse(value);
    }
   }catch(_){}finally{clearTimeout(timer)}
  }
  throw Error('Unavailable game data '+key);
 })();
 resourceRequests.set(key,{promise,until:Date.now()+ttl});
 promise.catch(()=>{if(resourceRequests.get(key)?.promise===promise)resourceRequests.delete(key)});
 return promise;
}
function gameOptions(raw){
 const opts={};
 for(const row of raw.split(/\r?\n/)){
  const a=row.split(',');
  if(/^\d+$/.test(a[0])&&/^\d+$/.test(a[1]))opts[a[0]]=a.slice(0,20).map(Number);
 }
 if(Object.keys(opts).length<1000||!opts[0]||!opts[13000]||!opts[34000])throw Error('Incomplete map options');
 return opts;
}
function gameData(cc,path,parse=JSON.parse){return gameResource('JDB','static/data/'+cc+'/'+path,parse)}
const Calendar=(()=>{
 function parse(text){
  const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  if(lines.shift().trim()!=='[start]'||lines.pop()?.trim()!=='[end]')throw Error('Incomplete calendar');
  const byId=new Map();
  for(const line of lines){
   if(!line.trim())continue;
   const fields=line.trim().split('\t');let i=0;
   function number(){
    const s=fields[i++];
    if(!/^-?\d+$/.test(s))throw Error('Invalid calendar row');
    return Number(s);
   }
   function list(fn){
    const n=number();
    if(n<0||n>2000)throw Error('Invalid recurrence count');
    return Array.from({length:n},fn);
   }
   const rule={start:number()*1e4+number(),end:number()*1e4+number(),min:number(),max:number(),flag:number()};
   rule.blocks=list(()=>({windows:list(()=>[number()*1e4+number(),number()*1e4+number()]),
    days:list(number),week:number(),times:list(()=>[number(),number()])}));
   for(const id of list(number)){
    if(!byId.has(id))byId.set(id,[]);
    byId.get(id).push(rule);
   }
  }
  if(byId.size<100)throw Error('Empty calendar');
  return byId;
 }
 function clock(cc,now=Date.now()){
  const local=cc==='en',d=new Date(+now+(local?0:32400000));
  const y=local?d.getFullYear():d.getUTCFullYear(),m=(local?d.getMonth():d.getUTCMonth())+1,day=local?d.getDate():d.getUTCDate();
  const time=(local?d.getHours():d.getUTCHours())*100+(local?d.getMinutes():d.getUTCMinutes());
  const annual=(m*100+day)*1e4+time;
  const two=n=>String(n).padStart(2,'0');
  return {day,time,annual,stamp:y*1e8+annual,week:1<<(local?d.getDay():d.getUTCDay()),
          label:two(m)+'/'+two(day)+' '+two(Math.floor(time/100))+':'+two(time%100)};
 }
 function within(value,[start,end]){
  return start<end?value>=start&&value<end:value>=start||value<end;
 }
 function active(r,c,v){
  if(r.flag||v<r.min||v>r.max||c.stamp<r.start||c.stamp>=r.end)return false;
  return !r.blocks.length||r.blocks.some(b=>
   (!b.week||(b.week&c.week))&&(!b.days.length||b.days.includes(c.day))&&
   (!b.windows.length||b.windows.some(w=>within(c.annual,w)))&&
   (!b.times.length||b.times.some(t=>within(c.time,t))));
 }
 function isOpen(ref,crown,feed,c){
  if(!ref)return '';
  const {parent,id,index}=ref,group=Math.floor(parent/1000);
  if(!(feed.crowns[parent]>=crown)||!(feed.counts[id]>index))return '';
  if([0,13,34].includes(group))return 'permanent';
  // Outbreaks and Enigma maps depend on account-specific discoveries.
  if([22,25,38].includes(group))return '';
  if(!feed.rules.get(parent)?.some(r=>active(r,c,feed.version)))return '';
  return group===37?'permanent':'event';
 }
 async function load(cc){
  const [rules,options,summary,versions]=await Promise.all([
   gameResource('BE',cc+'_sale.tsv',parse,300000),gameData(cc,'DataLocal/Map_option.csv',gameOptions),
   gameData(cc,'map_summary.json'),gameResource('JDB','static/update_data/ver.json',JSON.parse)]);
  const version=Math.floor(Number(versions[cc]?.[0])/10);
  if(!(version>=100000&&version<999999&&summary[0]?.n))throw Error('Bad version');
  const counts={},crowns={};
  for(const [id,o] of Object.entries(options))crowns[id]=o[1];
  for(const [id,o] of Object.entries(summary))counts[id]=o.n;
  return {rules,version,counts,crowns,when:Date.now()};
 }
 return {parse,clock,active,isOpen,load};
})();
if(typeof module!=='undefined')module.exports=Calendar;

// The edition is a facet of advanced search. "All" works without any feed.
const feedCache=new Map();
const feedRequests=new Map();
function editionControls(f){
 const editions=['all','kr','ja','en'];
 const labels=[tr('전체','すべて','All'),tr('한국판','韓国版','KR'),tr('일본판','日本版','JP'),tr('영문판','英語版','EN')];
 const heading=tr('현재 도전 가능','現在挑戦できるステージ','Available now');
 const strip=choiceStrip('schedule-cc',heading,editions,f.cc||'all','data-edition',v=>esc(labels[editions.indexOf(v)]));
 return '<div class="edition-filter"><div class="edition-label"><span>'+esc(heading)+'</span><small class="schedule-status" role="status"></small></div>'+strip+'</div>';
}
function loadEdition(cc){
 if(feedRequests.has(cc))return feedRequests.get(cc);
 const promise=Calendar.load(cc).then(feed=>{feedCache.set(cc,feed);return feed})
   .finally(()=>feedRequests.delete(cc));
 feedRequests.set(cc,promise);
 return promise;
}
function mountEditionFilter(content){
 const f=labState(),strip=content.querySelector('.schedule-cc');
 const status=content.querySelector('.schedule-status'),box=content.querySelector('#lab-results');
 let serial=0,timer=0;
 const refresh=async(force=false)=>{
  if(!content.isConnected)return;
  clearTimeout(timer);
  const ticket=++serial,cc=f.cc||'all';
  const current=()=>content.isConnected&&ticket===serial&&cc===(f.cc||'all');
  let feed=feedCache.get(cc);
  const busy=value=>{
   box.inert=value;box.setAttribute('aria-busy',String(value));
   status.classList.toggle('is-loading',value);
  };
  status.replaceChildren();
  if(cc==='all'){busy(false);labResults(true);return}
  if(force||!feed||Date.now()-feed.when>=300000){
   if(!feed){
    busy(true);
    if(!box.querySelector('.lab-result'))labResults();
    status.textContent=tr('일정 불러오는 중…','読み込み中…','Loading…');
   }
   try{
    feed=await loadEdition(cc);
   }catch(_){
    if(!current())return;
    feedCache.delete(cc);
    busy(false);
    status.innerHTML='<button type="button" class="retry-edition">'+esc(tr('일정 다시 불러오기','再読み込み','Retry schedule'))+'</button>';
    status.firstChild.onclick=()=>refresh(true);
    labResults(true);
    return;
   }
  }
  if(!current())return;
  busy(false);
  const clock=Calendar.clock(cc);
  status.textContent=clock.label+' '+(cc==='en'?tr('기기 시간','端末時刻','Local time'):'UTC+9');
  labResults(true);
  timer=setTimeout(()=>refresh(),60100-Date.now()%60000);
 };
 strip.addEventListener('click',event=>{
  const b=event.target.closest('[data-edition]');
  if(!b||b.value===(f.cc||'all'))return;
  f.cc=b.value;f.limit=40;
  moveChoice(b);refresh();
 });
 box.syncTime=refresh;
 if(f.cc&&f.cc!=='all')refresh();
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)document.getElementById('lab-results')?.syncTime?.();
});

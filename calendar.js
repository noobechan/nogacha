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

const feedCache=new Map();
function schedulePage(f){
 f.cc??=lang==='jp'?'ja':lang;f.kind??='all';f.q??='';f.limit??=40;
 const tabs=(key,label,rows)=>choiceStrip('schedule-'+key,label,rows.map(([v])=>v),f[key],
  'data-choice="'+key+'"',v=>esc(rows.find(([id])=>id===v)[1]));
 const search=tr('스테이지 검색','ステージ検索','Search stages');
 return '<section class="lab-panel lab-standard schedule">'+
  tabs('cc',tr('게임 버전','ゲーム版','Edition'),[['kr',tr('한국판','韓国版','KR')],['ja',tr('일본판','日本版','JP')],['en',tr('영문판','英語版','EN')]])+
  '<label class="query"><span>'+esc(search)+'</span><input data-schedule type="search" autocomplete="off" placeholder="'+esc(search)+'" aria-label="'+esc(search)+'" value="'+esc(f.q)+'"></label>'+
  tabs('kind',tr('개최 기간','開催期間','Availability'),[['all',tr('전체','すべて','All')],['event',tr('기간 한정','期間限定','Events')],['permanent',tr('상시','常設','Permanent')]])+
  labSelect('category',tr('스테이지 분류','ステージ区分','Category'),labCats(),f.category)+
  '<p class="schedule-status" role="status"></p></section><div id="open-stages"></div>'+
  '<p class="lab-muted schedule-note">'+esc(tr('공개 일정 기준입니다. 진도·클리어 제한은 계정마다 다르며 EX는 선행 스테이지 클리어가 필요합니다.','公開日程に基づきます。進行度やクリア制限はアカウントごとに異なります。EXには前のステージのクリアが必要です。','Based on published schedules. Progress and clear limits vary by account. EX stages require clearing their parent stage.'))+
  ' <a href="https://github.com/JarJarBlink/BE" target="_blank" rel="noopener">BE</a> · <a href="https://jarjarblink.github.io/JDB/event.html" target="_blank" rel="noopener">JDB</a></p>';
}
function scheduleRows(feed,f,clock){
 const q=searchKey(f.q),events=[],permanent=[];
 for(const [key,g] of stages){
  const r=g.row;if(!labCategoryMatch(r.category,f.category))continue;
  const ref=stageIdentity(r);
  if(!ref)continue;
  const crown=Math.min(...g.crowns.keys()),kind=Calendar.isOpen(ref,crown,feed,clock);
  if(!kind||(f.kind!=='all'&&kind!==f.kind))continue;
  if(q&&![stageLabel(r),mapLabel(r),r.stage,r.map,r.names?.en,r.names?.kr,translated('stages',key),translated('stages',key,'en'),translated('maps',r.map),translated('maps',r.map,'en')].some(s=>searchKey(s).includes(q)))continue;
  (kind==='event'?events:permanent).push({key,crown,kind,ex:ref.parent!==ref.id});
 }
 return events.concat(permanent);
}
const scheduleRenderState=new WeakMap();
function drawSchedule(reason='refresh'){
 const box=$('open-stages');if(!box)return;
 const f=labState(),feed=feedCache.get(f.cc),note=$('app').querySelector('.schedule-status');
 const status=label=>{
  if(label===note.textContent)return;
  note.textContent=label;
  animateFreshItems([note]);
 };
 // Keep the old height and scroll position until the next edition has loaded.
 // Inert rows cannot be opened as if they belonged to the selected edition.
 box.inert=!feed;
 box.setAttribute('aria-busy',String(!feed));
 note.classList.toggle('is-loading',!feed);
 if(!feed){
  status(tr('일정을 불러오는 중…','開催情報を読み込み中…','Loading schedule…'));
  return;
 }
 const c=Calendar.clock(f.cc),rows=scheduleRows(feed,f,c);
 const zone=f.cc==='en'?tr('기기 시간','端末時刻','Local time'):'UTC+9';
 status(c.label+' '+zone+' · '+tr('검색 결과 ','検索結果 ','Results · ')+rows.length);
 const visible=rows.slice(0,f.limit),previous=scheduleRenderState.get(box);
 const key=JSON.stringify([f.cc,rows.length,visible.map(r=>r.key)]);
 if(previous?.key===key)return;
 const more=rows.length>f.limit?'<div class="stage-rank-more"><button type="button" data-open-more>'+tr('더 보기','もっと見る','Show more')+'</button></div>':'';
 const entry=x=>previewEntry(x.key,x.crown,true,x.ex);
 const list=box.querySelector('.directory');
 const append=reason==='more'&&list&&previous&&previous.rows.every((r,i)=>r.key===visible[i]?.key);
 const start=append?previous.rows.length:0;
 if(append){
  list.querySelector('.stage-rank-more')?.remove();
  list.insertAdjacentHTML('beforeend',visible.slice(start).map(entry).join('')+more);
 }else{
  box.innerHTML=rows.length?'<div class="directory">'+visible.map(entry).join('')+more+'</div>':
   '<p class="lab-muted">'+tr('검색 결과 없음','検索結果なし','No results')+'</p>';
 }
 scheduleRenderState.set(box,{key,rows:visible});
 animateFreshItems([...box.querySelectorAll('.stage-preview,.lab-muted')].slice(start));
}
let scheduleTimer=0;
function mountSchedule(content){
 const f=labState(),box=content.querySelector('#open-stages'),note=content.querySelector('.schedule-status');
 const search=content.querySelector('[data-schedule]');
 let serial=0,frame=0;
 search.addEventListener('input',()=>{
  f.q=search.value;f.limit=40;
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{if(content.isConnected)drawSchedule('filter')});
 });
 async function refresh(){
  clearTimeout(scheduleTimer);
  const cc=f.cc,request=++serial;
  if(Date.now()-(feedCache.get(cc)?.when||0)>=300000)feedCache.delete(cc);
  try{
   if(!feedCache.has(cc)){
    drawSchedule();
    feedCache.set(cc,await Calendar.load(cc));
   }
   if(!content.isConnected||request!==serial)return;
   drawSchedule();
  }catch(_){
   if(!content.isConnected||request!==serial)return;
   scheduleRenderState.delete(box);
   box.inert=false;
   box.setAttribute('aria-busy','false');
   note.classList.remove('is-loading');
   note.textContent=tr('일정을 확인할 수 없습니다.','開催情報を取得できません。','Schedule unavailable.');
   box.innerHTML='<button data-open-retry class="lab-action" type="button">'+tr('다시 시도','再試行','Retry')+'</button>';
   animateFreshItems([note,box]);
  }
  scheduleTimer=setTimeout(()=>{if(content.isConnected)refresh()},60100-Date.now()%60000);
 }
 content.addEventListener('click',e=>{
  const tab=e.target.closest('[data-choice]');
  if(tab){
   const key=tab.dataset.choice;
   if(f[key]===tab.value)return;
   f[key]=tab.value;f.limit=40;
   moveChoice(tab);
   refresh();
  }else if(e.target.closest('[data-open-more]')){f.limit+=60;drawSchedule('more')}
  else if(e.target.closest('[data-open-retry]'))refresh();
 });
 box.syncTime=refresh;
 refresh();
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)document.getElementById('open-stages')?.syncTime?.();
});

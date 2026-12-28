'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Style only Japanese runs, including untranslated names on KR/EN pages.
// Keep digits, Latin text and Hangul on their original font and stroke.
const hanText=value=>String(value??'').split(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆〻・･]+|\p{Script=Hangul}+)/u).map((part,i)=>{
  if(i%2===0)return esc(part);
  if(/^\p{Script=Hangul}/u.test(part))return lang==='jp'?'<span class="ko-font-run">'+esc(part)+'</span>':esc(part);
  return '<span class="han-glyph" lang="ja">'+esc(part)+'</span>';
}).join('');
const href=(view='',key='',star='')=>'#/'+[view,key,star].map(encodeURIComponent).join('/').replace(/\/+$/,'');
// Prefer natural lexical boundaries, but allow an oversized chunk to wrap inside.
const japaneseWords=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'word'}):null;
const smartNameCache=new Map();
const jpParticle=/^(?:の|に|を|が|は|で|と|へ|も|や|から|まで|より|など|だけ|でも|には|では|とは|への|との)$/u;
const jpOpening=/^[（(「『【［〈《〔｛{]+$/u;
const jpClosing=/^[）)」』】］〉》〕｝}、。，．！？!?：:；;ー々％%]+$/u;
const katakana=/^[\p{Script=Katakana}ー・･]+$/u;
function smartNameParts(value,locale){
  const parts=String(value??'').split(/(\s+)/u).filter(Boolean);
  return parts.flatMap(part=>{
    if(/^\s+$/u.test(part)||/[\p{Script=Hangul}]/u.test(part)||!japaneseWords||
      (!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(part)&&
        !(locale==='jp'&&/\p{Script=Han}/u.test(part))))return [part];
    const words=Array.from(japaneseWords.segment(part),x=>x.segment),groups=[];
    let prefix='';
    for(const word of words){
      if(jpOpening.test(word)){prefix+=word;continue;}
      const previous=groups[groups.length-1];
      if(previous&&!prefix&&(jpParticle.test(word)||jpClosing.test(word)||
        (katakana.test(previous)&&katakana.test(word))||
        (/^(?:第|全|約)?[0-9０-９]+$/u.test(previous)&&/^(?:号機|号|階|回|章|冠|枠|体|周年|丁目|番|倍|円|秒|分)$/u.test(word))||
        (/^(?:第|全|約)$/u.test(previous)&&/^[0-9０-９]+$/u.test(word))||
        (/^(?:超|極|超極)$/u.test(previous)&&/^(?:極|難度|難易度)$/u.test(word)))){
        groups[groups.length-1]+=word;
      }else{
        groups.push(prefix+word);prefix='';
      }
    }
    if(prefix){if(groups.length)groups[groups.length-1]+=prefix;else groups.push(prefix);}
    return groups;
  });
}
function wrapName(value){
  const raw=String(value??''),key=lang+'|'+raw;
  if(smartNameCache.has(key))return smartNameCache.get(key);
  const parts=smartNameParts(raw,lang);
  const html=parts.map((part,index)=>/^\s+$/u.test(part)?esc(part):
    '<span class="smart-name-part">'+hanText(part)+'</span>'+
    (index+1<parts.length&&!/^\s+$/u.test(parts[index+1])?'<wbr>':'')).join('');
  if(smartNameCache.size>=10000)smartNameCache.clear();
  smartNameCache.set(key,html);return html;
}
const anchor=(view,key,label,cls='link')=>`<a class="${cls}" href="${esc(href(view,key))}">${['map','stage'].includes(view)&&cls!=='back'?'<span class="semantic-name">'+wrapName(label)+'</span>':hanText(label)}</a>`;
function browserLanguage(locale=globalThis.navigator?.language||globalThis.navigator?.languages?.[0]||''){return /^ja(?:[-_]|$)/i.test(String(locale))?'jp':'kr'}
function resolveSiteTheme(override,dark){return override==='light'||override==='dark'?override:dark?'dark':'light'}
let lang=browserLanguage(),manualTheme=null;
let updated='',loaded=false,loadError=false,region='all';

// The current visit owns one complete snapshot. No page-navigation data requests.
const bootAssetUrls=new Map(),bootAssetImages=new Map(),bootPlayerImages=new Map();
let bootAssetsReady=false,startupPromise=null,refreshPromise=null,startupSerial=0;
const bootCacheFallbacks=new Set();
let refreshNotice='';
const bootBlankImage='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
function bootAssetSrc(url){
 // Let the browser retry slow, same-site category art after the startup budget.
 if(!bootAssetsReady)return url;
 return bootAssetUrls.get(url)||(bootAssetList().includes(url)?url:'');
}
function bootCategorySrc(url){return bootAssetSrc(url)||bootBlankImage}
function bootIconFile(f,locale){const file=f?.icons?.[locale]||f?.icons?.ja||f?.icons?.kr||f?.icons?.en||f?.icons?.tw;return typeof file==='string'&&/^uni\d{3,}_[fcsu]00\.png$/.test(file)&&file.startsWith('uni'+String(f.id).padStart(3,'0')+'_')?file:''}
function bootAvatarUrl(key){
 const url=avatarManifest[key]?.image;
 if(!trustedAvatarImage(url))return '';
 return /^https:\/\/(?:yt3\.googleusercontent\.com|yt3\.ggpht\.com)\//i.test(url)?url.replace(/=s\d+(?=-|$)/,'=s240'):url;
}
// The ten local category images are shared across every first view. Unit
// thumbnails use browser lazy loading. Profiles have a separate visibility queue.
function bootAssetList(){return Object.values(catAssets)}
// Prepare the actual entry route first, then the common ranking artwork.
// Keep external hosts bounded: a missing portrait must not prevent access.
async function warmRankingArtwork(serial=startupSerial){
 if(typeof Image!=='function'||document.hidden)return;
 const route=locationRoute(),jobs=[],seen=new Set(),addUnit=(id,priority='auto')=>{
  const url=unitArtwork(id);if(!url||seen.has(url))return;
  seen.add(url);jobs.push({url,priority});
 };
 const addPlayer=(p,priority='auto')=>{
  if(!p)return;const url=bootAvatarUrl(p.key);if(!url||seen.has(url))return;
  seen.add(url);jobs.push({url,priority,key:p.key});
 };
 if(route.view==='unit')addUnit(route.key,'high');
 if(route.view==='stage'){
  const g=stages.get(route.key),crown=Number(route.star)||[...(g?.crowns.keys()||[])].sort((x,y)=>x-y)[0];
  for(const row of (g?.crowns.get(crown)||[]).slice(0,12))for(const id of recordUnitKeys(row.units))if(isUnit(id))addUnit(id,'high');
 }
 if(route.view==='player')addPlayer(players.find(p=>p.key===route.key),'high');
 for(const entry of unitRanking().slice(0,40))addUnit(entry.id,route.view==='units'?'high':'auto');
 for(const p of players.slice(0,32))addPlayer(p,route.view==='players'?'high':'auto');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
 let next=0,ready=0;
 const worker=async()=>{
  while(!ctrl.signal.aborted&&serial===startupSerial&&next<jobs.length){
   const j=jobs[next++];
   if(await bootDirectImage(j.url,ctrl.signal,j.priority)){
    ready++;if(j.key)bootPlayerImages.set(j.key,bootAssetUrls.get(j.url)||j.url);
   }
  }
 };
 try{await Promise.allSettled(Array.from({length:Math.min(8,jobs.length)},worker))}
 finally{clearTimeout(timer)}
 if(serial===startupSerial)window.NogachaStartupArtwork={requested:jobs.length,ready};
}
function waitForDrawableImage(img){
 img.loading='eager';img.fetchPriority='high';
 const finish=()=>{if(img.naturalWidth&&img.classList.contains('unit-icon'))img.classList.add('is-loaded');return !!img.naturalWidth};
 if(typeof img.decode==='function')return img.decode().then(finish,finish);
 if(img.complete)return Promise.resolve(finish());
 return new Promise(resolve=>{const done=()=>{img.removeEventListener('load',done);img.removeEventListener('error',done);resolve(finish())};img.addEventListener('load',done,{once:true});img.addEventListener('error',done,{once:true})});
}
// Wait for real pixels in the first viewport, including direct detail URLs.
// Leave ordinary image fallback intact when a third-party host times out.
async function bootPrepareVisibleImages(serial=startupSerial){
 if(typeof Image!=='function'||document.hidden)return;
 const root=$('app');if(!root)return;
 const viewport=window.innerHeight||document.documentElement.clientHeight,visible=el=>{
  const r=el.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<viewport+120;
 };
 const ctrl=new AbortController();let timer;
 const tasks=Array.from(root.querySelectorAll('img')).filter(visible).map(waitForDrawableImage);
 const profiles=Array.from(root.querySelectorAll('.player-avatar[data-avatar-player]')).filter(el=>visible(el)&&!el.querySelector('img'));
 for(const el of profiles){
  const key=el.dataset.avatarPlayer,p=players.find(p=>p.key===key);if(!p)continue;
  let task=avatarPending.get(key);
  if(!task){task=bootLoadPlayer(p,ctrl.signal).then(()=>bootPlayerImages.get(key)).catch(()=>undefined).finally(()=>{if(avatarPending.get(key)===task)avatarPending.delete(key)});avatarPending.set(key,task)}
  tasks.push(task.then(url=>{if(serial!==startupSerial||!url||!el.isConnected)return false;showProfile(el,url);const img=el.querySelector('img');return img?waitForDrawableImage(img):false}));
 }
 try{await Promise.race([Promise.allSettled(tasks),new Promise(resolve=>{timer=setTimeout(resolve,4200)})])}
 finally{clearTimeout(timer);ctrl.abort()}
}
// One progress paint per frame; phase changes and error/completion remain immediate.
let bootProgressPending=null,bootProgressFrame=0,bootProgressLabel='';
let bootOverall=0,bootMediaAssets=0,bootMediaFonts=0;
function bootResetOverall(){bootOverall=0;bootMediaAssets=0;bootMediaFonts=0;bootProgressLabel='';if(bootProgressFrame)cancelAnimationFrame(bootProgressFrame);bootProgressFrame=0;bootProgressPending=null}
function bootOverallProgress(label,value){bootOverall=Math.max(bootOverall,Math.min(100,Math.floor(value)));bootStatus(label,bootOverall,100)}
function bootStageProgress(label,start,end,done,total){bootOverallProgress(label,start+(end-start)*Math.min(1,Math.max(0,done/Math.max(1,total))))}
function bootMediaProgress(kind,done,total,serial=startupSerial){
 if(serial!==startupSerial||loadError)return;
 const ratio=Math.min(1,Math.max(0,done/Math.max(1,total)));
 if(kind==='assets')bootMediaAssets=Math.max(bootMediaAssets,ratio);
 else bootMediaFonts=Math.max(bootMediaFonts,ratio);
 // The local artwork may be ready before any sheet data. Keep the visible
 // percentage on its current phase until the record index has been built.
 if(bootOverall>=68)bootOverallProgress(tr('아이콘과 글꼴을 준비하는 중…','アイコンとフォントを準備中…'),68+18*bootMediaAssets+9*bootMediaFonts);
}
// Smooth the visible counter against the same target as the compositor bar.
// The native progress value and screen-reader status always reflect real work.
let meterFrame=0,meterValue=0;
function bootCounter(ratio,error){
 const count=$('boot-count');
 const write=n=>{const label=error?'':(n>=1?100:Math.floor(Math.max(0,n)*100+1e-8))+'%';if(count.textContent!==label)count.textContent=label};
 if(meterFrame)cancelAnimationFrame(meterFrame);
 meterFrame=0;
 if(!ratio||error||typeof requestAnimationFrame!=='function'||typeof reducedMotion==='undefined'||document.hidden||reducedMotion.matches){
  meterValue=ratio;write(ratio);return;
 }
 const start=performance.now(),from=meterValue;
 const step=now=>{
  const part=Math.min(1,Math.max(0,(now-start)/230));
  meterValue=part===1?ratio:from+(ratio-from)*part;
  write(meterValue);
  meterFrame=part<1?requestAnimationFrame(step):0;
 };
 meterFrame=requestAnimationFrame(step);
}
function paintBootStatus(){
 bootProgressFrame=0;
 const state=bootProgressPending;bootProgressPending=null;if(!state)return;
 const {label,done,total,error}=state,screen=$('site-boot');if(!screen)return;
 const setText=(id,value)=>{const el=$(id);if(el&&el.textContent!==value)el.textContent=value};
 setText('boot-title',tr('접속 준비 중','接続準備中'));
 setText('boot-status',label);
 const progress=$('boot-progress'),max=Math.max(1,total),value=Math.max(0,Math.min(done,max));
 const aria=tr('접속 준비 진행률','接続準備の進捗');if(progress.getAttribute('aria-label')!==aria)progress.setAttribute('aria-label',aria);
 if(progress.max!==max)progress.max=max;if(progress.value!==value)progress.value=value;
 const fill=$('boot-progress-fill'),ratio=value/max,transform='scaleX('+ratio+')';
 if(fill&&fill.style.transform!==transform)fill.style.transform=transform;
 bootCounter(ratio,error);
 setText('boot-retry',tr('다시 시도','再試行'));
 if($('boot-retry').hidden===error)$('boot-retry').hidden=!error;
 if(screen.getAttribute('aria-busy')!==String(!error))screen.setAttribute('aria-busy',String(!error));
 bootProgressLabel=label;
}
function bootStatus(label,done=0,total=1,error=false){
 if(!error&&!bootProgressFrame&&label===bootProgressLabel){const progress=$('boot-progress');if(progress&&progress.max===total&&progress.value===done)return}
 bootProgressPending={label,done,total,error};
 if(label!==bootProgressLabel||error||done>=total||typeof requestAnimationFrame!=='function'){
  if(bootProgressFrame)cancelAnimationFrame(bootProgressFrame);paintBootStatus();
 }else if(!bootProgressFrame)bootProgressFrame=requestAnimationFrame(paintBootStatus);
}
function bootYieldPaint(){
 if(typeof requestAnimationFrame!=='function'||document.hidden)return Promise.resolve();
 return new Promise(resolve=>{
  let first=0,second=0,timer=0,settled=false;
  const finish=()=>{if(settled)return;settled=true;clearTimeout(timer);if(first)cancelAnimationFrame(first);if(second)cancelAnimationFrame(second);resolve()};
  timer=setTimeout(finish,100);
  first=requestAnimationFrame(()=>{first=0;second=requestAnimationFrame(finish)});
 });
}
function bootBegin(){
 bootAssetUrls.clear();bootAssetImages.clear();bootPlayerImages.clear();bootAssetsReady=false;
 document.body.setAttribute('data-site-loading','');
 const wrap=document.querySelector('.wrap');if(wrap)wrap.inert=true;
 const screen=$('site-boot');if(screen){screen.hidden=false;screen.classList.remove('is-finished')}
 bootResetOverall();bootOverallProgress(tr('공략 데이터를 불러오는 중…','攻略データを読み込み中…'),0);
}
async function bootFinish(){
 // Let the final real 100% transition finish before fading the loading screen.
 const fill=$('boot-progress-fill');
 if(fill&&typeof fill.getAnimations==='function'&&!document.hidden&&!reducedMotion.matches){
  const motion=fill.getAnimations().filter(animation=>animation.playState==='running'||animation.pending);
  if(motion.length){
   let timer;try{await Promise.race([Promise.all(motion.map(animation=>animation.finished.catch(()=>{}))),new Promise(resolve=>{timer=setTimeout(resolve,360)})])}finally{clearTimeout(timer)}
  }
 }
 if(meterFrame)cancelAnimationFrame(meterFrame);meterFrame=0;$('boot-count').textContent='100%';
 document.body.removeAttribute('data-site-loading');
 const wrap=document.querySelector('.wrap');if(wrap)wrap.inert=false;
 const screen=$('site-boot');if(screen){screen.setAttribute('aria-busy','false');screen.classList.add('is-finished');setTimeout(()=>{if(loaded)screen.hidden=true},290)}
 enterVisiblePage();
}
function validSheetSnapshot(v){
 if(!v||!Number.isFinite(Date.parse(v.updated))||!Array.isArray(v.records)||v.records.length<1500)return false;
 const ids=new Set(),cats=new Set();
 for(const r of v.records){if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||!categories.includes(r.category)||!r.map||!r.stage||!Array.isArray(r.units)||!r.units.every(u=>typeof u==='string')||![1,2,3,4].includes(Number(r.crown))||!Number.isInteger(r.slots)||r.slots<1||r.slots>11||(r.slots===11&&r.url!=='未出'))return false;ids.add(r.id);cats.add(r.category)}
 return cats.size===categories.length;
}
async function bootJson(path,validate,{allowCache=true,rawFirst=false}={}){
 const cacheName='nogacha-startup-data-v1';
 const readCache=async()=>{try{const cache=await caches.open(cacheName),r=await cache.match(path);if(r){const v=await r.json();if(validate(v))return v}}catch(_){}return null};
 if(allowCache&&globalThis.navigator?.onLine===false){
  const saved=await readCache();if(saved){bootCacheFallbacks.add(path);return saved}
 }
 const overlay=path==='jdb-translations.json';
 const direct=(path==='data.json'||overlay)&&allowCache?await readCache():null;
 const raw='https://raw.githubusercontent.com/noobechan/nogacha/main/'+path;
 const nonce=Date.now()+'-'+Math.random().toString(36).slice(2);
 for(const url of (rawFirst?[raw,path]:[path,raw])){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),path==='player-avatars.json'?2500:10000);
  try{
   const r=await fetch(url+'?fresh='+nonce,{cache:'no-store',signal:ctrl.signal});
   if(!r.ok)continue;
   const copy=r.clone(),v=await r.json();if(!validate(v))continue;
   if(direct?.direct&&Date.parse(direct.updated)>Date.parse(v.updated))return direct;
   if(overlay&&direct&&Date.parse(direct.report?.generatedUtc)>Date.parse(v.report?.generatedUtc))return direct;
   try{const cache=await caches.open(cacheName);await cache.put(path,copy)}catch(_){}
   bootCacheFallbacks.delete(path);return v;
  }catch(_){}finally{clearTimeout(timer)}
 }
 const saved=allowCache?await readCache():null;if(saved){bootCacheFallbacks.add(path);return saved;}
 throw Error('Unavailable '+path);
}
function bootMergeFamilies(seed,overlay){
 const families={...seed,...overlay};
 for(const [key,f] of Object.entries(families)){
  const prior=seed[key];if(prior?.id!==f.id)continue;
  if(!f.icons&&prior.final?.ja===f.final?.ja&&prior.final?.kr===f.final?.kr)families[key]={...f,icons:prior.icons};
  if(!Number.isInteger(f.rarity)&&Number.isInteger(prior.rarity))families[key]={...families[key],rarity:prior.rarity};
 }
 return families;
}
let familySeed={},lastLabelCheck=0;
function validOverlay(v){
 const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 return object(v?.translations?.maps)&&object(v.translations.stages)&&object(v.translations.units)&&object(v.unitFamilies)&&
  (!('unitCatalog' in v)||(object(v.unitCatalog)&&Object.keys(v.unitCatalog).length>=300&&
   Object.entries(v.unitCatalog).every(([key,f])=>Number.isInteger(f?.id)&&key==='catalog:'+f.id&&object(f.final)&&Array.isArray(f.aliases))));
}
function installOverlay(overlay){
 const published=window.NogachaJDBResult;
 if(published?.report?.generatedUtc&&Date.parse(published.report.generatedUtc)>Date.parse(overlay.report?.generatedUtc))return false;
 if(published?.report?.generatedUtc&&published.report.generatedUtc===overlay.report?.generatedUtc&&syncedCatalog===published.unitCatalog)return false;
 syncedCatalog=overlay.unitCatalog||null;
 jdb=overlay.translations;
 jdbFamilies=bootMergeFamilies(familySeed,overlay.unitFamilies);
 // Old sheet aliases and new, unused units resolve to the same localized ID.
 for(const [key,family] of Object.entries(jdbFamilies)){
  const current=syncedCatalog?.['catalog:'+family.id];
  if(current)jdbFamilies[key]=current;
 }
 window.NogachaJDBResult={...overlay,unitFamilies:jdbFamilies};
 return true;
}
function bootDirectImage(url,signal,priority='auto'){
 return new Promise(resolve=>{
  if(signal.aborted){resolve(false);return}
  if(bootAssetImages.has(url)&&bootAssetUrls.has(url)){resolve(true);return}
  const img=new Image(),serial=startupSerial;let settled=false;
  const finish=ok=>{
   if(settled)return;
   settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);img.onload=img.onerror=null;
   if(ok&&serial===startupSerial){
    bootAssetImages.set(url,img);bootAssetUrls.set(url,url);

   }else img.removeAttribute('src');
   resolve(ok&&serial===startupSerial);
  };
  const abort=()=>finish(false),timer=setTimeout(abort,priority==='high'?6200:4500);
  signal.addEventListener('abort',abort,{once:true});
  img.decoding='async';img.referrerPolicy='no-referrer';img.fetchPriority=priority;img.onload=()=>{if(typeof img.decode==='function')img.decode().then(()=>finish(true),()=>finish(!!img.naturalWidth));else finish(true)};img.onerror=()=>finish(false);img.src=url;
 });
}
// Prefer the verified manifest. Only try public account lookup if necessary.
async function bootLoadPlayer(p,signal){
 const tryImage=async url=>{
  if(!url||signal.aborted)return false;
  if(!bootAssetUrls.has(url)&&!await bootDirectImage(url,signal))return false;
  const src=bootAssetUrls.get(url);if(!src)return false;
  bootPlayerImages.set(p.key,src);return true;
 };
 const direct=bootAvatarUrl(p.key),original=avatarManifest[p.key]?.image;
 if(await tryImage(direct))return true;
 if(trustedAvatarImage(original)&&original!==direct&&await tryImage(original))return true;
 if(signal.aborted)return false;
 const urls=await resolvePlayerAvatar(p,true,signal);
 for(const url of urls){if(await tryImage(url))return true}
 return false;
}
async function bootPreloadAssets(serial=startupSerial){
 const urls=bootAssetList(),ctrl=new AbortController();
 let done=0;
 const timer=setTimeout(()=>ctrl.abort(),4500);
 try{
  await Promise.all(urls.map(async url=>{
   try{await bootDirectImage(url,ctrl.signal)}
   finally{bootMediaProgress('assets',++done,urls.length,serial)}
  }));
 }finally{clearTimeout(timer)}
 if(serial!==startupSerial||loadError)return;
 bootAssetsReady=true;
 window.NogachaStartupAssets={requested:urls.length,ready:urls.filter(url=>bootAssetUrls.has(url)).length};
}
async function bootPreloadFonts(){
 if(!document.fonts?.load)return;
 const load=(weight,family,sample)=>document.fonts.load(weight+' 16px "'+family+'"',sample).catch(()=>[]);
 const tasks=[load(400,'SquareRound','기캐플'),load(700,'SquareRound','기캐플')];
 if(lang==='jp')for(const weight of [400,700])tasks.push(load(weight,'KRMixedJapanese','日本語かな'));
 let timer;
 try{await Promise.race([Promise.all(tasks),new Promise(resolve=>{timer=setTimeout(resolve,2200)})])}
 finally{clearTimeout(timer)}
}

const tr=(kr,jp,en)=>lang==='kr'?kr:lang==='jp'?jp:en??Reference.ui[kr]??kr;
const slotLabelFor=n=>tr(n+'덱',n+' 枠',n+(+n===1?' slot':' slots'));
function navItems(){return [
  ['',tr('홈','ホーム')],['decks',tr('스테이지 랭킹','ステージランキング')],
  ['units',tr('유닛 순위','キャラランキング')],['players',tr('플레이어 순위','プレイヤーランキング')]];}
const title=v=>navItems().find(([key])=>key===v)?.[1]||'';
// Compact Japanese navigation labels; preserve complete page titles.
const navLabel=(view,name)=>lang==='en'?({decks:'Stages',units:'Units',players:'Players'})[view]||name:lang==='jp'?({'decks':'ステージ順位','units':'キャラ順位','players':'プレイヤー順位'})[view]||name:name;
function syncTimestamp(raw){
  if(!raw)return '';
  // Display the source snapshot's actual timestamp in the common KR/JP UTC+9 timezone.
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;
  const date=new Date(raw);if(!Number.isFinite(date.getTime()))return '';
  return new Date(date.getTime()+9*3600000).toISOString().slice(0,19).replace('T',' ');
}
const syncLabel=()=>{const stamp=syncTimestamp(updated);return stamp?tr('마지막 새로고침: ','最終更新: ')+stamp:''};
const none=()=>tr('기록 없음','記録なし');
const stageText=()=>tr('스테이지','ステージ');
const playerText=()=>tr('플레이어','プレイヤー');
const unitText=()=>tr('유닛','キャラ');
const countText=()=>tr('덱 수','枠数');
const dateText=()=>tr('등록일','登録日');
const heading=(s,wrap=false)=>`<h1>${wrap?wrapName(s):hanText(s)}</h1>`;
const table=(heads,rows)=>`<div class="tablebox"><table><thead><tr>${heads.map(h=>`<th>${h===countText()?`<span class="deck-reference-label">${hanText(h)}</span>`:h===dateText()?`<span class="date-reference-label"><span>${hanText(h)}</span></span>`:hanText(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${heads.length}">${none()}</td></tr>`}</tbody></table></div>`;
const postLink=url=>/^https?:\/\//i.test(url)?`<a class="post-link" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${tr('게시물 열기','投稿を開く')}" title="${tr('게시물 열기','投稿を開く')}">🔗</a>`:'—';
const row=(...cells)=>'<tr>'+cells.map(c=>`<td>${c}</td>`).join('')+'</tr>';
const list=items=>`<div class="directory">${items.join('')||none()}</div>`;
function stageIcon(r){
  const src=catAssets[r.category]&&bootAssetSrc(catAssets[r.category]);
  return src?`<img class="stage-category-icon" src="${src}" alt="${esc(catLabel(r.category))}" width="19" height="19" decoding="async">`:'';
}
const crownIcon='<svg class="crown-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l5 4 4-6 4 6 5-4-2 13H5z"/></svg>';
const crownCount=r=>Number(r?.crown)||1;
const crownLabel=n=>tr(n+'관','冠'+n,'Crown '+n);
function hasCrowns(r){
  const group=stages.get(stageKey(r));
  return !!group&&[...group.crowns.keys()].some(n=>n>1);
}
function crownBadge(n){
  return '<span class="record-crown" role="img" aria-label="'+esc(crownLabel(n))+'" title="'+esc(crownLabel(n))+'">'+crownIcon.repeat(Math.max(1,Math.min(4,n)))+'</span>';
}
function crownRange(values){
  const ns=[...new Set([...values].map(Number).filter(n=>Number.isInteger(n)&&n>0))].sort((a,b)=>a-b);
  const ranges=[];
  for(let i=0;i<ns.length;){let end=i;while(end+1<ns.length&&ns[end+1]===ns[end]+1)end++;ranges.push(end===i?String(ns[i]):ns[i]+'~'+ns[end]);i=end+1;}
  return ranges.join(', ');
}
function crownRangeLabel(range){return tr('왕관 '+range,range.replace(/\d+/g,n=>'冠'+n),'Crowns '+range);}
function crownRangeBadge(values){
  const levels=[...new Set([...values].map(Number).filter(n=>Number.isInteger(n)&&n>0))];
  if(levels.length===1)return crownBadge(levels[0]);
  const range=crownRange(levels);if(!range)return '';
  const label=crownRangeLabel(range);
  return '<span class="record-crown crown-range" role="img" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+crownIcon+'<span>'+esc(range)+'</span></span>';
}
function stageLink(r,cls='link',showMap=false,record=null,crowns=null){
  const levels=crowns?[...crowns].map(Number).sort((a,b)=>a-b):[];
  const crown=levels[0]??(record?crownCount(record):null);
  const badge=hasCrowns(r)?(levels.length?crownRangeBadge(levels):record?crownBadge(crown):''):'';
  const text=showMap?`<span class="stage-map-name">${wrapName(mapLabel(r))}</span><span class="stage-map-title">${wrapName(stageLabel(r))}${badge?' '+badge:''}</span>`:wrapName(stageLabel(r))+(badge?' '+badge:'');
  return `<a class="${cls} stage-item" href="${esc(href('stage',stageKey(r),crown??''))}">${stageIcon(r)}<span class="stage-item-text">${text}</span></a>`;
}
const stageMapLink=(r,record=null,crowns=null)=>stageLink(r,'stage-map-link',true,record,crowns);
const unitIconRoot='https://jarjarblink.github.io/JDB/static/img/unit_icon/';
function unitArtwork(u){
  const f=unitFamily(canonicalUnit(u)),file=bootIconFile(f,lang==='jp'?'ja':lang);
  return file&&unitIconRoot+file;
}
function unitIcon(u,eager=false){
  const src=unitArtwork(u);
  if(!src)return '<span class="unit-icon-frame" aria-hidden="true"><img class="unit-icon is-loaded unit-icon-unknown" src="assets/unknown-unit.png?v=7" alt="" width="104" height="79" decoding="async"></span>';  return '<span class="unit-icon-frame" aria-hidden="true"><span class="unit-icon-placeholder">?</span><img class="unit-icon" src="'+esc(src)+'" alt="" width="104" height="79" '+(eager?'loading="eager"':'loading="lazy"')+' decoding="async" referrerpolicy="no-referrer" onerror="this.hidden=true" onload="this.classList.add(\'is-loaded\')"></span>';
}
function unitRarityMarkup(u){const rarity=unitRarity(u);return rarity?'<small class="unit-rarity">'+hanText(rarity)+'</small>':''}
function unitLink(u,cls='link'){
  u=canonicalUnit(u);
  return '<a class="'+esc(cls)+' unit-visual-link" href="'+esc(href('unit',u))+'">'+unitIcon(u)+'<span class="unit-visual-label">'+unitRarityMarkup(u)+'<span class="unit-visual-name">'+wrapName(unitLabel(u))+'</span></span></a>';
}
const rankCell=(rank,previous)=>rank===previous?'':String(rank);
let unitRankSource=null,unitRankCache=[];
function unitRanking(){
  if(unitRankSource===units)return unitRankCache;
  const sorted=[...units].sort(([a,x],[b,y])=>y.count-x.count||a.localeCompare(b,'ja'));
  let previous=-1,rank=0;
  unitRankSource=units;
  return unitRankCache=sorted.map(([id,entry],i)=>{if(entry.count!==previous){previous=entry.count;rank=i+1}return {id,entry,rank:entry.count?rank:null};});
}
function playerRankingView(scope=region,filtered=true){
  const custom=filtered&&locationRoute().view==='players'?labPlayerView(scope):null;if(custom)return custom;
  const subset=scope==='kr'?players.filter(p=>KOREAN_PLAYERS.has(p.key)):players;
  let previous=-1,rank=0;
  return subset.map((p,i)=>{if(p.count!==previous){previous=p.count;rank=i+1}return {...p,rank};});
}
const catLabel=c=>names[lang][c]||c;
const backCopy=label=>'<span class="back-copy"><span class="back-chevron">‹</span> <span class="back-label">'+hanText(label)+'</span></span>';
const back=(v,k,s,star)=>'<div class="detail-back-nav"><a class="back" href="'+esc(href(v,k,star))+'" data-previous-page>'+backCopy(tr('이전','前へ'))+'</a><a class="back" href="'+esc(href(v,k,star))+'">'+backCopy(s)+'</a></div>';
const queryLabel=k=>({stage:tr('스테이지 검색','ステージ検索'),unit:tr('유닛 검색','キャラ検索'),player:tr('플레이어 검색','プレイヤー検索')})[k];
const queryBox=k=>`<label class="query"><span>${esc(queryLabel(k))}</span><input type="search" data-query="${k}" aria-label="${esc(queryLabel(k))}" placeholder="${esc(queryLabel(k))}" autocomplete="off"></label><div class="suggestions" id="results-${k}"></div>`;
// Search ignores spacing, punctuation, case, width and hiragana/katakana differences.
// Suggestions belong only to Home. Search other pages in place and
// keep their rank order, active category and locale-aware aliases.
function listQuery(kind){
 const q=labState().q||'',label=esc(queryLabel(kind));
 return '<label class="query list-query"><span>'+label+'</span><input type="search" data-query="'+kind+'" data-list-query placeholder="'+label+'" aria-label="'+label+'" value="'+esc(q)+'" autocomplete="off"></label>';
}
function matchingIds(kind,q){
 const key=searchKey(q);
 if(!key)return null;
 const ids=new Set();
 for(const entry of searchIndex(kind,true))if(entry.keys.some(s=>s.includes(key)))ids.add(entry.item.id);
 return ids;
}
function rankMatches(kind,items,id){
 const ids=matchingIds(kind,labState().q);
 return ids?items.filter(x=>ids.has(id(x))):items;
}
function filterList(input){
 const state=labState(),q=input.value;
 if((state.q||'')===q)return;
 state.q=q;state.limit=40;
 const view=locationRoute().view;
 if(view==='tools'){labResults(true);return}
 const host=$('app').querySelector(progressiveSelector);if(!host)return;
 const before=labListSnapshot();
 const src=view==='decks'?stageRankSourceForPage():view==='units'?unitRankSourceForPage():playerRankSourceForPage();
 host.dataset.stageRankCount='0';
 resetProgressiveTable(host,src,view==='decks'?4:3);
 if(view==='players')observePlayerAvatars(host);
 labListAnimate(before);
}
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
const searchKey=s=>normalize(s).replace(/[\s\p{P}\p{S}]/gu,'').replace(/[\u3041-\u3096]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60));
// Damerau-Levenshtein-style substring distance: insertion, deletion, substitution and adjacent swaps.
// A free prefix/suffix permits a typo within a longer name.
// Reuse three small rows across all candidates for a single query. Fall back
// to code points for supplementary characters, preserving the original metric.
function typoDistance(query,limit){
  const letters=s=>/[\uD800-\uDBFF]/.test(s)?Array.from(s):s;
  const a=letters(query);
  let older=[],prev=[],next=[];
  return target=>{
    const b=letters(target);
    if(!a.length||!b.length)return a.length||b.length;
    for(let j=0;j<=b.length;j++)prev[j]=0;
    let best=Infinity;
    for(let i=1;i<=a.length;i++){
      best=next[0]=i;
      for(let j=1;j<=b.length;j++){
        // Avoid allocating per-cell objects or spreading a large array.
        let cost=prev[j-1]+(a[i-1]===b[j-1]?0:1);
        if(prev[j]+1<cost)cost=prev[j]+1;
        if(next[j-1]+1<cost)cost=next[j-1]+1;
        if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]&&older[j-2]+1<cost)cost=older[j-2]+1;
        next[j]=cost;
        if(cost<best)best=cost;
      }
      const temp=older;older=prev;prev=next;next=temp;
      if(best>limit)return Infinity;
    }
    return best;
  };
}
// Keep the unfiltered text index when a leaderboard changes its visible
// subset. Results are intersected with the ranked list or record predicate.
const searchIndexes=new Map();
const searchSource=kind=>kind==='stage'?stages:kind==='unit'?units:players;
function* searchEntries(kind,filtered=false,scope='all',cats=[]){
  const add=(id,label,fields,meta='',rank=null,korean=false,count=null)=>{
    const keys=[...new Set([label,...fields].map(searchKey).filter(Boolean))];
    return {item:{id,label,meta,rank,korean,count},keys};
  };
  if(kind==='stage'){
    const ranks=new Map((filtered?labStageRanking():stageRanking()).map(({g,rank})=>[stageKey(g.row),rank]));
    for(const [id,{row:r}] of stages){
      if(cats.length&&!cats.includes(r.category))continue;
      const map=mapLabel(r),group=typeof mapFamily==='function'?mapFamily(r):null;
      yield add(id,stageLabel(r),[group?.label(),r.subCategory,r.stage,r.names?.kr,r.names?.en,translated('stages',id),translated('stages',id,'en'),r.map,map,translated('maps',r.map),translated('maps',r.map,'en')],map,ranks.get(id)??null);
    }
  }else if(kind==='unit'){
    for(const {id:u,rank,entry} of (filtered?labUnitRanking():unitRanking()))yield add(u,unitLabel(u),[u,translated('units',u),translated('units',u,'ja'),...unitAliases(u)],'',rank,false,entry.count);
  }else if(kind==='player'){
    for(const p of playerRankingView(scope,filtered))yield add(p.key,p.name,[p.key,...p.raws],'',p.rank,KOREAN_PLAYERS.has(p.key),p.count);
  }
}
function searchIndex(kind,all=false){
 const view=all?'':locationRoute().view;
 const filtered=kind==='stage'&&view==='decks'||kind==='player'&&view==='players'||kind==='unit'&&view==='units';
 const scope=kind==='player'&&filtered?region:'all',cats=filtered?labCategories(labState().category):[];
 const source=searchSource(kind),key=JSON.stringify([lang,scope,cats]);
 const cacheKey=cats.length||scope!=='all'?kind+':subset':lang+':'+kind;
 const prior=searchIndexes.get(cacheKey);
 if(prior?.source===source&&prior.key===key)return prior.items;
 const items=Array.from(searchEntries(kind,filtered,scope,cats));
 searchIndexes.set(cacheKey,{key,source,items});return items;
}
// Break up normalization and Japanese word segmentation so the loader can
// paint between chunks. Abandon work if a newer dataset or locale wins.
async function warmSearch(){
 if(typeof requestAnimationFrame!=='function'||document.hidden)return;
 const locale=lang,key=JSON.stringify([locale,'all',[]]);
 let start=performance.now();
 for(const kind of ['stage','unit','player']){
  const source=searchSource(kind),cacheKey=locale+':'+kind,items=[];
  if(searchIndexes.get(cacheKey)?.source===source)continue;
  for(const entry of searchEntries(kind)){
   items.push(entry);
   if(kind!=='player')wrapName(entry.item.label);
   if(kind==='stage')wrapName(entry.item.meta);
   if(items.length%16===0&&performance.now()-start>=7){
    if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
    else await new Promise(resolve=>setTimeout(resolve,0));
    if(lang!==locale||source!==searchSource(kind)||document.hidden)return;
    start=performance.now();
   }
  }
  searchIndexes.set(cacheKey,{key,source,items});
 }
}
function searchResults(kind,input){
  const q=searchKey(input),direct=[],similar=[];
  if(!q)return {direct,similar};
  const length=Array.from(q).length;
  const limit=length<3||length>100?0:length<6?1:length<10?2:3;
  const distance=limit&&typoDistance(q,limit);
  for(const {item,keys} of searchIndex(kind)){
    let score=Infinity;
    for(const key of keys){
      if(key===q){score=0;break}
      const at=key.indexOf(q);
      if(at>=0)score=Math.min(score,1+Math.min(at,20)/100+Math.min(key.length-q.length,40)/1000);
    }
    if(score<Infinity){direct.push({...item,score});continue}
    if(!limit)continue;
    for(const key of keys){
      if(key.length<length-limit)continue;
      const d=distance(key);
      if(d<=limit)score=Math.min(score,d/length+Math.min(Math.abs(key.length-length),20)/500);
    }
    if(score<Infinity)similar.push({...item,score});
  }
  // Relevance first, then rank; preserve Korean-first ordering among tied ranks.
  const order=(a,b)=>a.score-b.score||(a.rank??Infinity)-(b.rank??Infinity)||Number(b.korean)-Number(a.korean)||a.label.localeCompare(b.label,lang==='jp'?'ja':lang==='en'?'en':'ko');
  // Keep tied players together and Korean members first inside each tied group,
  // even when spelling relevance differs. Group order follows its best match.
  const grouped=items=>{
    items.sort(order);
    const groups=new Map();
    for(const item of items){
      const key=item.rank===null?'unranked:'+item.id:'rank:'+item.rank;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(item);
    }
    return [...groups.values()].flatMap(group=>group.sort((a,b)=>Number(b.korean)-Number(a.korean)||order(a,b)));
  };
  return {direct:(kind==='unit'?direct.sort(order):grouped(direct)).slice(0,40),similar:(kind==='unit'?similar.sort(order):grouped(similar)).slice(0,8)};
}
function playerSearchPlatforms(p){
  const known=new Set();
  for(const r of p?.posts||[]){
    const h=(/^https?:\/\/([^/:?#]+)(?:[/:?#]|$)/i.exec(String(r.url))?.[1]||'').toLowerCase().replace(/^www\./,'');
    if(['youtube.com','m.youtube.com','youtu.be'].includes(h))known.add('YouTube');
    else if(['x.com','twitter.com','mobile.twitter.com'].includes(h))known.add('X (Twitter)');
    else if(['bilibili.com','m.bilibili.com','b23.tv'].includes(h))known.add('Bilibili');
    else if(['imgur.com','i.imgur.com'].includes(h))known.add('Imgur');
    else if(['tiktok.com','vm.tiktok.com','vt.tiktok.com'].includes(h))known.add('TikTok');
    else if(['nicovideo.jp','sp.nicovideo.jp','nico.ms'].includes(h))known.add('Niconico');
    else if(['instagram.com','instagr.am'].includes(h))known.add('Instagram');
    else if(['facebook.com','fb.watch','m.facebook.com'].includes(h))known.add('Facebook');
  }
  const provider=avatarManifest[p?.key]?.provider;
  if(provider==='youtube')known.add('YouTube');
  if(provider==='x'||provider==='twitter')known.add('X (Twitter)');
  if(provider==='bilibili')known.add('Bilibili');
  return ['YouTube','X (Twitter)','Bilibili','Imgur','TikTok','Niconico','Instagram','Facebook'].filter(x=>known.has(x)).join(' / ')||tr('플랫폼 미확인','プラットフォーム不明');
}
function searchResultMeta(kind,item){
  if(kind==='stage')return item.meta;
  let label='';
  if(kind==='unit'){
    const rarity=unitRarity(item.id);
    label=rarity?rarity+tr(' 캐릭터','キャラ'):tr('등급 미확인','レア度不明');
  }else if(kind==='player')label=playerSearchPlatforms(players.find(p=>p.key===item.id));
  const rank=item.rank!=null?'#'+item.rank:kind==='unit'?'#N/A':'';
  return [label,rank].filter(Boolean).join(' · ');
}
function searchResultLead(kind,item){
  if(kind==='stage'){const r=stages.get(item.id)?.row;return r?stageIcon(r):'';}
  if(kind==='unit')return unitIcon(item.id);
  if(kind==='player'){const p=players.find(x=>x.key===item.id);return p?playerAvatar(p):'';}
  return '';
}
function searchCount(kind,item){
  if(kind==='stage'){
    const group=stages.get(item.id);
    const counts=group?[...group.crowns.values()].flatMap(rows=>rows.map(r=>Number(r.slots))).filter(n=>n>0&&n<=10):[];
    if(!counts.length)return '—';
    const low=Math.min(...counts),high=Math.max(...counts);
    return slotLabelFor(low===high?low:low+'~'+high);
  }
  const n=item.count??0;
  return kind==='unit'?tr(n+'회',n+'回',n+(n===1?' use':' uses')):tr(n+'개',n+'件',n+(n===1?' clear':' clears'));
}
const closingSearches=new WeakMap();
function closeSearch(box){
  if(!box.firstElementChild||!box.animate||reducedMotion.matches){
    box.innerHTML='';return;
  }
  if(closingSearches.has(box))return;
  box.inert=true;
  const style=getComputedStyle(box);
  const motion=box.animate([
    {maxHeight:box.offsetHeight+'px',marginTop:style.marginTop,marginBottom:style.marginBottom,opacity:1},
    {maxHeight:'0px',marginTop:'0px',marginBottom:'0px',opacity:0}
  ],{duration:190,easing:'cubic-bezier(.25,.7,.25,1)'});
  closingSearches.set(box,motion);
  motion.onfinish=()=>{
    if(closingSearches.get(box)!==motion)return;
    closingSearches.delete(box);box.replaceChildren();box.inert=false;
  };
}
function search(input){
  // Keep the input face independent of the search results and current locale.
  input.dataset.inputScript=/\p{Script=Hangul}/u.test(input.value)?'ko':'default';
  if(input.dataset.listQuery!==undefined){filterList(input);return}
  const kind=input.dataset.query,box=$('results-'+kind);
  if(!searchKey(input.value)){closeSearch(box);return}
  if(closingSearches.has(box)){
    closingSearches.get(box).cancel();closingSearches.delete(box);box.inert=false;
  }
  const {direct,similar}=searchResults(kind,input.value);
  const group=(label,items,cls)=>'<div class="search-group '+cls+'"><div class="search-group-title">'+esc(label)+'</div>'+(items.length?items.map(item=>{
    const meta=searchResultMeta(kind,item),count=searchCount(kind,item);
    const field=kind==='unit'?tr('사용 횟수','使用回数'):kind==='player'?tr('공략 개수','攻略数','Clears'):countText();
    const metric='<b class="search-count" aria-label="'+esc(field+' '+count)+'">'+esc(count)+'</b>';
    return '<a class="search-result search-result-'+kind+'" href="'+esc(href(kind,item.id))+'">'+searchResultLead(kind,item)+'<span class="search-name">'+wrapName(item.label)+'</span>'+(meta?'<small class="search-meta">'+hanText(meta)+'</small>':'')+metric+'</a>';
  }).join(''):'<span class="search-empty">'+esc(tr('검색 결과 없음','検索結果なし'))+'</span>')+'</div>';
  const markup=group(tr('검색 결과','検索結果'),[...direct,...similar],'direct-results');
  if(box.innerHTML===markup)return;
  box.innerHTML=markup;
  if(box.querySelectorAll)animateFreshItems(box.querySelectorAll('.search-result,.search-empty'),6);
  if(kind==='player')observePlayerAvatars(box,true);
}
const catAssets = {
  "旧レ": "assets/categories/legend.svg?v=2",
  "真レ": "assets/categories/true-legend.svg?v=2",
  "零レ": "assets/categories/zero-legend.svg?v=2",
  "他": "assets/categories/other.svg?v=2",
  "超獣": "assets/categories/behemoth.svg?v=2",
  "強襲": "assets/categories/gauntlet.svg?v=2",
  "コラボ": "assets/categories/collab.svg?v=2",
  "塔": "assets/categories/tower.svg?v=2",
  "開眼": "assets/categories/crazed.svg?v=2",
  "降臨": "assets/categories/advent.svg?v=2"
};
function home(){
  const cards=categories.map(c=>`<a class="card" href="${esc(href('category',c))}"><img class="category-icon" src="${esc(bootCategorySrc(catAssets[c]))}" alt=""><span>${wrapName(catLabel(c))}</span></a>`);
  return `<div class="hero"><div class="hero-copy">${heading(tr('기캐플 공략 기록','無課金攻略記録'))}${['stage','unit','player'].map(queryBox).join('')}</div></div>
    <section class="home-categories"><div class="grid">${cards.join('')}</div></section>`;
}
function directoryEntry(url,label,count,number,group=false){
 const badge=number?'<span class="map-number">'+number+'</span>':'';
 const desc=group?tr('맵 '+count+'개',count+'マップ',count+(count===1?' map':' maps')):tr('스테이지 '+count+'개',count+'ステージ',count+(count===1?' stage':' stages'));
 return '<a class="entry group-entry" href="'+esc(url)+'">'+badge+'<span class="directory-label scroll-name">'+hanText(label)+'</span>'+
  '<small aria-label="'+esc(desc)+'">'+count+'</small></a>';
}
function mapEntry(key,ids,number){
 return directoryEntry(href('map',key),mapLabel(stages.get(ids[0]).row),ids.length,number);
}
function categoryDirectorySource(c){
 const entries=[...maps].filter(([,ids])=>stages.get(ids[0]).row.category===c);
 if(categories.slice(0,3).includes(c))return listSource(entries,([key,ids],i)=>mapEntry(key,ids,i+1));
 return categoryGroups(c,entries);
}
function mapSelection(ids,star){
 // Maps show the recorded levels up to 3. Some regional maps contain
 // only a 4-crown record. Keep those stages reachable without an empty tab.
 const all=[...new Set(ids.flatMap(id=>[...stages.get(id).crowns.keys()]))].sort((a,b)=>a-b);
 const levels=all.filter(n=>n<=3);
 return {levels,selected:levels.includes(+star)?+star:levels[0]??all[0]};
}
function mapDirectorySource(key,star){
 const ids=maps.get(key)||[],{selected}=mapSelection(ids,star);
 return listSource(ids.filter(id=>stages.get(id).crowns.has(selected)),id=>previewEntry(id,selected));
}
function progressiveDirectory(kind,source){
 const first=source.rows(0,source.batch);
 return '<div class="directory" data-list-kind="'+kind+'" data-stage-rank-count="'+first.length+'">'+(first.join('')||none())+(source.length>first.length?moreListMarkup():'')+'</div>';
}
function categoryPage(c){return back('','',title(''))+heading(catLabel(c),true)+progressiveDirectory('category-directory',categoryDirectorySource(c))}
function mapPage(key,star){
 const ids=maps.get(key)||[];if(!ids.length)return none();
 const r=stages.get(ids[0]).row;
 const {levels,selected}=mapSelection(ids,star);
 return mapBreadcrumb(r)+heading(mapLabel(r),true)+crownPicker('map-crowns',levels,selected)+progressiveDirectory('map-directory',mapDirectorySource(key,selected));
}
function starSelector(key,stars,selected){
  if(stars.length===1&&stars[0]===1)return '';
  const max=Math.max(...stars);
  const label=crownLabel;
  return '<div class="star-selector" role="group" aria-label="'+esc(tr('왕관 선택','冠の選択'))+'">'+Array.from({length:max},(_,i)=>{
    const n=i+1,filled=n<=selected,cls='star-choice'+(filled?' filled':'');
    if(!stars.includes(n))return '<span class="'+cls+' unavailable" aria-disabled="true" title="'+esc(label(n))+'">'+crownIcon+'</span>';
    return '<a class="'+cls+'" href="'+esc(href('stage',key,n))+'" aria-current="'+(n===selected?'true':'false')+'" aria-label="'+esc(label(n))+'" title="'+esc(label(n))+'">'+crownIcon+'</a>';
  }).join('')+'</div>';
}
function stageSelection(key,requested){
 if(!stages.has(key)&&key.split('|').length===4){requested=key.split('|').pop();key=key.slice(0,key.lastIndexOf('|'))}
 const g=stages.get(key);if(!g)return null;
 const stars=[...g.crowns.keys()].sort((a,b)=>a-b),selected=g.crowns.has(Number(requested))?Number(requested):stars[0];
 return {key,g,stars,selected};
}
function stageCardsSource(key,requested){
 const selection=stageSelection(key,requested);
 return listSource(selection?.g.crowns.get(selection.selected)||[],record=>{
    const p=playerKey(record.player);
    const name=p&&p!=='__unknown__'?anchor('player',p,valueLabel(record.player)):hanText(valueLabel(record.player));
    const url=postLink(record.url);
    const slots=esc(record.slots),date=esc(valueLabel(record.date));
  const rawUnits=recordUnitKeys(record.units);
  const slotCount=/^\d+$/.test(String(record.slots))&&Number(record.slots)>0?Math.min(10,Number(record.slots)):0;
  const unitItems=rawUnits.some(isUnit)?rawUnits:(slotCount?Array.from({length:slotCount},()=>rawUnits[0]||'不明'):rawUnits);
  const chips=unitItems.map(u=>isUnit(u)?unitLink(u,'unit-chip'):'<span class="unit-chip unit-visual-link">'+unitIcon(u)+'<span class="unit-visual-label">'+hanText(unitLabel(u))+'</span></span>').join('');
    const lineup='<div class="stage-unit-chips">'+(chips||'<span class="muted">—</span>')+'</div>';
    const slotLabel=/^\d+$/.test(String(record.slots))?slotLabelFor(slots):slots;
    return '<article class="stage-record-card"><div class="stage-record-head"><span class="stage-slot" aria-label="'+esc(countText()+': '+record.slots)+'">'+slotLabel+'</span><span class="stage-record-player" aria-label="'+esc(playerText()+': '+valueLabel(record.player))+'">'+name+'</span><span class="stage-record-date" aria-label="'+esc(dateText()+': '+valueLabel(record.date))+'">'+date+'</span><span class="stage-record-post">'+url+'</span></div>'+lineup+'</article>';
  },12);
}
function stageHeader(selection,info=false){
 const {key,g,stars,selected}=selection,r=g.row,name=stageLabel(r);
 const title=info?wrapName(name):'<a class="stage-info-link" href="'+esc(href('info',key,selected))+'" aria-label="'+esc(name+' · '+tr('스테이지 정보','ステージ情報','Stage details'))+'">'+wrapName(name)+'</a>';
 const picker=info?'':starSelector(key,stars,selected);
 return '<div class="unit-detail-hero stage-detail-hero'+(info?' db-title':'')+'"><span class="stage-detail-icon" aria-hidden="true">'+stageIcon(r)+'</span>'+
  '<div class="unit-detail-copy stage-detail-title"><h1>'+title+'</h1></div>'+picker+'</div>';
}
function stagePage(key,requested){
 const selection=stageSelection(key,requested);if(!selection)return none();
 const r=selection.g.row,source=stageCardsSource(key,requested),entries=source.rows(0,source.batch);
 const cards='<div class="stage-record-cards" data-list-kind="stage-record-cards" data-stage-rank-count="'+entries.length+'">'+(entries.length?entries.join(''):'<div class="stage-record-card">'+esc(none())+'</div>')+(source.length>entries.length?moreListMarkup():'')+'</div>';
 return back('map',mapKey(r),mapLabel(r))+stageHeader(selection)+
    cards+'<p class="stage-evolution-note">'+esc(tr('진화 형태는 고려하지 않습니다.','進化形態は考慮しません。'))+'</p>';
}
const STAGE_RANK_BATCH=40;
const progressiveSelector='[data-list-kind]';
const progressiveSources=new WeakMap();
function listSource(items,render,batch=STAGE_RANK_BATCH){
 return {length:items.length,batch,rows:(start,count)=>items.slice(start,start+count).map((item,i)=>render(item,start+i,items))};
}
function moreListMarkup(){return '<div class="stage-rank-more"><button type="button" data-stage-rank-more>'+esc(tr('더 보기','もっと見る'))+'</button></div>'}
function progressiveTable(kind,heads,source,recordCount=null,tail=''){
 const first=source.rows(0,source.batch);
 return '<div class="'+kind+'" data-list-kind="'+kind+'" data-stage-rank-count="'+first.length+'"'+(recordCount===null?'':' data-record-count="'+recordCount+'"')+'>'+table(heads,first)+(source.length>first.length?moreListMarkup():'')+tail+'</div>';
}
function stageRankSourceForPage(){const ranked=rankMatches('stage',labStageRanking(),x=>stageKey(x.g.row));return {length:ranked.length,batch:STAGE_RANK_BATCH,rows:(start,count)=>stageRankRows(ranked,start,count)}}
function progressiveSource(container){
 const saved=progressiveSources.get(container);if(saved)return saved;
 const r=locationRoute();let source;
 switch(container.dataset.listKind){
  case 'unit-ranking-table':source=unitRankSourceForPage();break;
  case 'player-ranking-table':source=playerRankSourceForPage();break;
  case 'unit-detail-table':source=unitDetailSource(r.key,labState(r));break;
  case 'player-detail-table':source=playerDetailSource(r.key,labState(r)).source;break;
  case 'stage-record-cards':source=stageCardsSource(r.key,r.star);break;
  case 'group-directory':source=groupMaps(r.key,r.star);break;
  case 'category-directory':source=categoryDirectorySource(r.key);break;
  case 'map-directory':source=mapDirectorySource(r.key,labState(r).mapCrown??r.star);break;
  default:source=stageRankSourceForPage();
 }
 if(source)progressiveSources.set(container,source);return source;
}
function resetProgressiveTable(host,source,columns,recordCount=null){
 stopStageRankLoading();
 const count=Math.max(source.batch,Number(host.dataset.stageRankCount)||0),rows=source.rows(0,count);
 host.querySelector('tbody').innerHTML=rows.join('')||'<tr><td colspan="'+columns+'">'+none()+'</td></tr>';
 host.dataset.stageRankCount=String(rows.length);
 if(recordCount!==null)host.dataset.recordCount=String(recordCount);
 progressiveSources.set(host,source);
 host.querySelector('.stage-rank-more')?.remove();
 if(rows.length<source.length)host.querySelector('.tablebox').insertAdjacentHTML('afterend',moreListMarkup());
 observeStageRanking(host);
}

function stageRankRows(ranked,start=0,count=STAGE_RANK_BATCH){
  return ranked.slice(start,start+count).map(({g,rank},offset)=>{
    const i=start+offset;
    return row(rankCell(rank,ranked[i-1]?.rank),stageMapLink(g.row,g.best),esc(g.best.slots),esc(valueLabel(g.best.date)));
  });
}
function rankingTabs(key,label,choices,value){
 const active=choices[1][0]===value?'second':'first';
 return '<div class="seg-toggle player-tabs" role="group" aria-label="'+esc(label)+'" data-active="'+active+'">'+
  choices.map(([k,text])=>'<button type="button" data-'+key+'="'+k+'" aria-pressed="'+(k===value)+'">'+esc(text)+'</button>').join('')+'</div>';
}
function changeTieOrder(button){
 const order=button.dataset.tieOrder,f=labState(),host=$('app').querySelector('.stage-ranking-table');
 if(!host||!['old','new'].includes(order)||order===(f.tieOrder||'old'))return;
 f.tieOrder=order;
 const tabs=button.parentElement,before=labListSnapshot();
 tabs.dataset.active=order==='new'?'second':'first';
 for(const b of tabs.children)b.setAttribute('aria-pressed',String(b===button));
 resetProgressiveTable(host,stageRankSourceForPage(),4);
 labListAnimate(before);
}
function rankPage(){
  const tabs=rankingTabs('tie-order',tr('동순위 내 등록일 정렬','同順位内の登録日順','Date order within ties'),[
   ['old',tr('등록순','登録順','Oldest')],['new',tr('최신순','新着順','Newest')]
  ],labState().tieOrder||'old');
  return heading(title('decks'))+listQuery('stage')+tabs+progressiveTable('stage-ranking-table',['#',stageText(),countText(),dateText()],stageRankSourceForPage());
}
// Only materialize the next slice near the end of the displayed list.
let stageRankObserver=null,stageRankFrame=0;
function stopStageRankLoading(){
  stageRankObserver?.disconnect();stageRankObserver=null;
  if(stageRankFrame)cancelAnimationFrame(stageRankFrame);
  stageRankFrame=0;
}
// Extra result batches use the same visual language without animating offscreen rows.
function animateFreshItems(nodes,limit=8){
 if(typeof reducedMotion==='undefined'||reducedMotion.matches||document.hidden||document.body?.hasAttribute('data-site-loading'))return;
 const targets=[];
 for(const el of nodes||[]){if(targets.length>=limit)break;if(!el?.getBoundingClientRect||typeof el.animate!=='function')continue;const r=el.getBoundingClientRect();if(r.height&&r.bottom>0&&r.top<window.innerHeight+40)targets.push(el)}
 for(const [i,el] of targets.entries())el.animate([{transform:'translate3d(0,7px,0)',opacity:el.matches('tr')?1:.92},{transform:'translate3d(0,0,0)',opacity:1}],{duration:300,delay:Math.min(i,4)*8,easing:'cubic-bezier(.20,.70,.25,1)',fill:'backwards'});
}
function appendStageRankRows(container,count){
  if(!container?.isConnected)return;
  const source=progressiveSource(container);if(!source)return;
  const start=Number(container.dataset.stageRankCount)||0,next=source.rows(start,count??source.batch);
  const more=container.querySelector('.stage-rank-more');
  if(!next.length){more?.remove();stopStageRankLoading();return}
  const body=container.querySelector('tbody');
  if(body)body.insertAdjacentHTML('beforeend',next.join(''));
  else if(more)more.insertAdjacentHTML('beforebegin',next.join(''));
  else return;
  const end=start+next.length;container.dataset.stageRankCount=String(end);
  if(count===undefined)animateFreshItems(Array.from((body||container).children||[]).slice(start,end));
  if(container.dataset.listKind==='player-ranking-table')observePlayerAvatars(container,true);
  if(container.dataset.listKind==='player-detail-table')alignPlayerDateHeading(container);
  if(end>=source.length){more?.remove();stopStageRankLoading();}
}
// Align only the player date heading with the actual rendered date text.
let playerDateObserver=null;
function alignPlayerDateHeading(host){
  const label=host?.querySelector('.date-reference-label>span');
  const lines=host?.querySelectorAll('tbody td:nth-child(3) .player-record-line');
  const date=lines&&Array.from(lines).find(line=>/\d/.test(line.textContent));
  if(!label||!date||!document.createRange)return;
  const range=document.createRange();
  range.selectNodeContents(date);
  const target=range.getBoundingClientRect();
  range.selectNodeContents(label);
  const current=range.getBoundingClientRect();
  const box=label.getBoundingClientRect(),width=parseFloat(getComputedStyle(label).width);
  if(!target.width||!current.width||!box.width||!width)return;
  const scale=box.width/width;
  const previous=parseFloat(label.style.getPropertyValue('--player-date-shift'))||0;
  const shift=previous+(target.left-current.left)/scale;
  if(Math.abs(shift-previous)>.05)label.style.setProperty('--player-date-shift',shift.toFixed(3)+'px');
}
function observePlayerDateHeading(host){
  playerDateObserver?.disconnect();playerDateObserver=null;
  if(host?.dataset.listKind!=='player-detail-table')return;
  const align=()=>{if(host.isConnected)alignPlayerDateHeading(host)};
  align();
  if(typeof ResizeObserver==='function'){
    playerDateObserver=new ResizeObserver(align);
    const table=host.querySelector('table');
    const header=host.querySelector('thead th:nth-child(3)');
    const date=host.querySelector('tbody td:nth-child(3)');
    for(const element of [table,header,date])if(element)playerDateObserver.observe(element);
  }
  if(document.fonts?.ready)document.fonts.ready.then(align);
}
function observeStageRanking(container){
  stopStageRankLoading();
  observePlayerDateHeading(container);
  const more=container?.querySelector('.stage-rank-more');
  if(!more||typeof IntersectionObserver!=='function')return;
  const observer=new IntersectionObserver(entries=>{
    if(!entries.some(e=>e.isIntersecting)||stageRankFrame||!container.isConnected)return;
    stageRankFrame=requestAnimationFrame(()=>{
      stageRankFrame=0;
      if(stageRankObserver!==observer||!container.isConnected)return;
      appendStageRankRows(container);
      // Recheck after each bounded batch, even if the sentinel remains visible.
      if(stageRankObserver===observer&&more.isConnected){observer.unobserve(more);observer.observe(more);}
    });
  },{rootMargin:'0px 0px 450px 0px'});
  stageRankObserver=observer;observer.observe(more);
}
function unitRankCell(rank,previous){return rank===null?(previous===null?'':'<span class="unit-unranked-mark">N/A</span>'):rankCell(rank,previous)}
function unitRankSourceForPage(){return listSource(rankMatches('unit',labUnitRanking(),x=>x.id),({id,entry,rank},i,ranked)=>row(unitRankCell(rank,ranked[i-1]?.rank),unitLink(id,'unit-ranking-link'),entry.count))}
function unitPage(){return heading(title('units'))+listQuery('unit')+progressiveTable('unit-ranking-table',['#',unitText(),tr('사용 횟수','使用回数')],unitRankSourceForPage())}
function unitDetailSource(u,f){
 const info=units.get(canonicalUnit(u));if(!info)return listSource([],()=> '');
 const cats=labCategories(f.category),keys=[...info.stages];
 const selected=cats.length?keys.filter(key=>cats.includes(stages.get(key)?.row.category)):keys;
 return listSource(selected,key=>{const r=stages.get(key).row;return row('<div class="map-scroll" tabindex="0" aria-label="'+esc(tr('맵 이름 가로 스크롤','マップ名の横スクロール'))+'">'+anchor('map',mapKey(r),mapLabel(r))+'</div>',stageLink(r,'link',false,null,info.stageCrowns.get(key)))});
}
function unitDbHeading(u){
 const family=unitFamily(u),name=unitDisplayLabel(u);
 if(!Number.isInteger(family?.id)||family.id<0)return heading(name,true);
 const preferred=lang==='jp'?'ja':lang;
 const locales=unitCatalog()['catalog:'+family.id]?.locales||[];
 // Region-exclusive units have no detail page in some languages.
 const cc=locales.length&&!locales.includes(preferred)?locales[0]:preferred;
 const form='fcsu'.indexOf(bootIconFile(family,cc).match(/_([fcsu])00\.png$/)?.[1]||'?');
 const url='https://jarjarblink.github.io/JDB/u000.html?cc='+cc+'&unit='+family.id+(form>=0?'&form='+form:'');
 return '<h1><a class="unit-db-link" href="'+esc(url)+'" target="_blank" rel="noopener" aria-label="'+esc(name+' · JDB')+'">'+wrapName(name)+'</a></h1>';
}
function unitDetail(u){
  const routeKey=u;u=canonicalUnit(u);
  const info=units.get(u);if(!info)return none();
  return back('units','',title('units'))+'<div class="unit-detail-hero">'+unitIcon(u,true)+'<div class="unit-detail-copy">'+unitDbHeading(u)+
    `<p>${tr('사용 기록','使用記録')} ${info.count} · ${stageText()} ${info.stages.size}</p></div></div>`+
    (()=>{const source=unitDetailSource(u,labState({view:'unit',key:routeKey,star:''}));return progressiveTable('unit-detail-table',[tr('맵','マップ'),stageText()],source,source.length)})();
}
// Resolve public profile pictures only from the player's recorded post links.
const avatarPending=new Map(),avatarFailures=new Map();
let avatarManifest={};
const trustedAvatarImage=url=>{try{const u=new URL(url);return u.protocol==='https:'&&(['yt3.googleusercontent.com','yt3.ggpht.com','pbs.twimg.com'].includes(u.hostname)||/^i[0-9]+\.hdslb\.com$/.test(u.hostname));}catch(_){return false}};
let avatarObserver=null;
const profileQueue={active:0,limit:6,items:[]},lookupQueue={active:0,limit:2,items:[]};
const avatarNameKey=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
function avatarCandidates(p){
  const names=new Set([p.name,p.key,...p.raws].map(avatarNameKey).filter(Boolean));
  const videoIds=new Set(),xPosts=new Map();
  for(const r of p.posts){
    try{
      const u=new URL(r.url),host=u.hostname.toLowerCase().replace(/^www\./,''),path=u.pathname;
      let id='';
      if(host==='youtu.be')id=path.split('/')[1];
      else if(host==='youtube.com'||host==='m.youtube.com')id=u.searchParams.get('v')||(/^\/(?:shorts|live)\/([^/]+)/.exec(path)?.[1]||'');
      if(/^[A-Za-z0-9_-]{11}$/.test(id))videoIds.add(id);
      if(host==='x.com'||host==='twitter.com'){
        const m=/^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/.exec(path);
        if(m){const handle=m[1].toLowerCase();if(!xPosts.has(handle))xPosts.set(handle,new Set());xPosts.get(handle).add(m[2]);}
      }
    }catch(_){}
  }
  // Do not guess a handle from a display name or choose between conflicting accounts.
  let x='';
  if(xPosts.size===1){
    const [handle,ids]=[...xPosts][0];
    const other=players.some(q=>q.key!==p.key&&q.posts.some(r=>new RegExp('^https?://(?:www\\.)?(?:x|twitter)\\.com/'+handle+'/status/','i').test(String(r.url))));
    if(!other&&(ids.size>=2||names.has(avatarNameKey(handle))))x=handle;
  }
  return {names,videoIds:[...videoIds].slice(0,6),x};
}
function youtubeAvatarAccount(authorUrl){
  try{
    const u=new URL(authorUrl);
    if(!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))return '';
    const path=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if(path[0]==='channel'&&/^UC[A-Za-z0-9_-]{22}$/.test(path[1]||''))return path[1];
    if(path[0]?.startsWith('@')&&path[0].length>1)return path[0].slice(1);
    if(['user','c'].includes(path[0])&&path[1])return path[1];
  }catch(_){}
  return '';
}
const avatarUrl=(provider,account)=>'https://unavatar.io/'+provider+'/'+encodeURIComponent(account)+'?fallback=false';
async function resolvePlayerAvatar(p,skipDirect=false,signal){
  const direct=skipDirect?'':avatarManifest[p.key]?.image;
  const {names,videoIds,x}=avatarCandidates(p);
  const urls=trustedAvatarImage(direct)?[direct]:[];
  if(x)urls.push(avatarUrl('x',x));
  if(urls.length&&trustedAvatarImage(urls[0]))return urls;
  const accounts=new Map();
  for(const id of videoIds){
    if(signal?.aborted)break;
    // Exclude videos attributed to more than one sheet player.
    if(players.some(q=>q.key!==p.key&&q.posts.some(r=>String(r.url||'').includes(id))))continue;
    const ctrl=new AbortController(),abort=()=>ctrl.abort(),timer=setTimeout(abort,4500);
    signal?.addEventListener('abort',abort,{once:true});
    try{
      const res=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+id),{signal:ctrl.signal});
      if(!res.ok)continue;
      const data=await res.json();
      const account=youtubeAvatarAccount(data.author_url);
      if(account){
        if(names.has(avatarNameKey(data.author_name))){urls.unshift(avatarUrl('youtube',account));return [...new Set(urls)];}
        accounts.set(account,(accounts.get(account)||0)+1);
      }
    }catch(_){}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
  }
  if(accounts.size===1){const [account,count]=[...accounts][0];if(count>=2)urls.unshift(avatarUrl('youtube',account));}
  return [...new Set(urls)];
}
function playerAvatar(p,lazy=false){
 const url=bootAssetsReady&&bootPlayerImages.get(p.key);
 return '<span class="player-avatar'+(url?' has-avatar':'')+'" data-avatar-player="'+esc(p.key)+'" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0z"/></svg>'+(url?'<img src="'+esc(url)+'" alt="" width="96" height="96" '+(lazy?'loading="lazy" ':'')+'decoding="async" referrerpolicy="no-referrer" onerror="this.parentElement.classList.remove(&quot;has-avatar&quot;);this.remove();">':'')+'</span>';
}
// Share a single lookup between ranking rows, suggestions, history and details.
// A disconnected row must never be painted after a filter or navigation change.
function showProfile(el,url){
 if(!el.isConnected||!url||el.querySelector('img'))return;
 const img=new Image(96,96);
 img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
 img.onload=()=>el.classList.add('has-avatar');
 img.onerror=()=>img.remove();
 el.appendChild(img);img.src=url;
}
function drainProfiles(queue){
 while(queue.active<queue.limit&&queue.items.length){
  const el=queue.items.shift();if(!el.isConnected)continue;
  const key=el.dataset.avatarPlayer,ready=bootPlayerImages.get(key);
  if(ready){showProfile(el,ready);continue}
  if((avatarFailures.get(key)||0)>Date.now())continue;
  avatarFailures.delete(key);
  let task=avatarPending.get(key);
  if(!task){
   const p=players.find(p=>p.key===key);if(!p)continue;
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
   queue.active++;
   task=bootLoadPlayer(p,ctrl.signal).catch(()=>false).then(ok=>{
    if(!ok)avatarFailures.set(key,Date.now()+120000);
    return bootPlayerImages.get(key);
   }).finally(()=>{
    clearTimeout(timer);avatarPending.delete(key);queue.active--;drainProfiles(queue);
   });
   avatarPending.set(key,task);
  }
  task.then(url=>{
   if(url)showProfile(el,url);
   else if(el.isConnected&&!avatarFailures.has(key)&&!avatarPending.has(key))queueProfile(el);
  });
 }
}
function queueProfile(el){
 const queue=bootAvatarUrl(el.dataset.avatarPlayer)?profileQueue:lookupQueue;
 queue.items.push(el);drainProfiles(queue);
}
function observePlayerAvatars(root,append=false){
 if(!loaded)return;
 if(!append){avatarObserver?.disconnect();avatarObserver=null}
 for(const queue of [profileQueue,lookupQueue])queue.items=queue.items.filter(el=>el.isConnected);
 if(!root)return;
 const els=Array.from(root.querySelectorAll('.player-avatar[data-avatar-player]')).filter(el=>!el.querySelector('img'));
 if(!els.length)return;
 if(typeof IntersectionObserver!=='function'){els.forEach(queueProfile);return}
 if(!avatarObserver)avatarObserver=new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting&&e.target.isConnected){avatarObserver?.unobserve(e.target);queueProfile(e.target)}
 },{rootMargin:'220px 0px'});
 for(const el of els){
  if(bootPlayerImages.has(el.dataset.avatarPlayer))showProfile(el,bootPlayerImages.get(el.dataset.avatarPlayer));
  else avatarObserver.observe(el);
 }
}
function playerRankingLink(p){
  const name=valueLabel(p.name);
  const koMetrics=lang==='jp'&&/[\p{Script=Hangul}A-Za-z0-9]/u.test(name)&&!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name);
  return '<a class="link player-ranking-link'+(koMetrics?' ko-player-metrics':'')+'" href="'+esc(href('player',p.key))+'">'+playerAvatar(p,true)+'<span class="player-ranking-name">'+wrapName(name)+'</span></a>';
}
function playerRankSourceForPage(scope=region){return listSource(rankMatches('player',playerRankingView(scope),p=>p.key),(p,i,ranked)=>'<tr data-player="'+esc(p.key)+'">'+[rankCell(p.rank,ranked[i-1]?.rank),playerRankingLink(p),p.count].map(c=>'<td>'+c+'</td>').join('')+'</tr>')}
function playerRows(scope=region){const source=playerRankSourceForPage(scope);return source.rows(0,source.length)}
const avatarAttribution='<p class="avatar-attribution"><a href="https://unavatar.io" target="_blank" rel="noopener">Avatars provided by Unavatar</a></p>';
function playerPage(){
  const tabs=rankingTabs('region',tr('플레이어 분류','プレイヤー区分'),[['all',tr('전체','全体')],['kr',tr('한국','韓国','KR')]],region);
  return heading(title('players'))+listQuery('player')+tabs+progressiveTable('player-ranking-table',['#',playerText(),tr('기록 수','記録数')],playerRankSourceForPage(),null,avatarAttribution);
}
function playerRecordSource(posts){
  // Exactly one display row per stage and slot count, regardless of lineup or post.
  // Keep all distinct date/link pairs in matching order inside that row.
  const groups=new Map();
  for(const r of posts){
    const key=JSON.stringify([stageKey(r),String(r.slots)]);
    if(!groups.has(key))groups.set(key,{r,crowns:new Set(),entries:new Map()});
    const g=groups.get(key),crown=crownCount(r),entryKey=JSON.stringify([r.date,r.url]);
    g.crowns.add(crown);
    if(!g.entries.has(entryKey))g.entries.set(entryKey,{r,crowns:new Set()});
    g.entries.get(entryKey).crowns.add(crown);
  }
  return listSource([...groups.values()],g=>{
    const entries=[...g.entries.values()];
    const dateList=entries.map(({r})=>'<span class="player-record-line">'+esc(valueLabel(r.date))+'</span>').join('');
    const linkList=entries.map(({r,crowns})=>'<span class="player-record-line"'+(hasCrowns(g.r)?' title="'+esc(crownRangeLabel(crownRange(crowns)))+'"':'')+'>'+postLink(r.url)+'</span>').join('');
    return '<tr class="player-stage-start"><td class="player-record-stage">'+stageMapLink(g.r,null,g.crowns)+'</td><td>'+esc(g.r.slots)+'</td><td><div class="player-record-lines">'+dateList+'</div></td><td><div class="player-record-lines">'+linkList+'</div></td></tr>';
  });
}
function playerRecordRows(posts){const source=playerRecordSource(posts);return source.rows(0,source.length)}
function playerDetailSource(key,f){
 const p=players.find(x=>x.key===key),posts=p?labPlayerPosts(p,f):[];
 return {source:playerRecordSource(posts),count:posts.length};
}
function playerDetail(key){
  const p=players.find(x=>x.key===key);if(!p)return none();
  const {source,count}=playerDetailSource(key,labState({view:'player',key,star:''}));
  return back('players','',title('players'))+'<div class="unit-detail-hero player-detail-hero">'+playerAvatar(p)+'<div class="unit-detail-copy">'+heading(valueLabel(p.name),true)+`<p>${tr('전체 순위','総合順位')} #${p.rank} · ${tr('기록','記録')} ${p.count}</p></div></div>`+
    progressiveTable('player-detail-table',[stageText(),countText(),dateText(),tr('링크','link')],source,count,avatarAttribution);
}
const mainPages=['','decks','units','players'];
function locationRoute(){
  const [view='',key='',star='']=(typeof location==='undefined'?'':location.hash).slice(2).split('/').map(s=>{try{return decodeURIComponent(s);}catch{return ''; }});
  // Bookmarks from the previous release open the merged search.
  return {view,key:view==='tools'&&key==='schedule'?'combo':key,star};
}
function routeIndex(v){return mainPages.indexOf(v);}
function transitionKind(from,to,reason='route'){
  if(reason==='language')return 'language';
  if(routeIndex(from.view)>=0&&routeIndex(to.view)>=0&&from.view!==to.view)return routeIndex(to.view)>routeIndex(from.view)?'next':'prev';
  if(from.view===to.view&&from.key===to.key)return 'fade';
  return 'rise';
}
let renderedRoute={view:'',key:'',star:''};
// A visit (history entry), not a page URL, owns its settings.
const historyPageCache=new Map();
let pendingPageSnapshot=null,activePageKey=null,activePageEntry=null,pageSaveTimer=0,pageReady=false;
const historyPageKey=id=>'nogacha:visit-state:v3:'+id;
let pageEntrySequence=0,lastSavedEntry=null,lastSavedPage='';
function newPageEntry(){return Date.now().toString(36)+'-'+(++pageEntrySequence).toString(36)+'-'+Math.random().toString(36).slice(2);}
function readHistoryPage(id){
  if(historyPageCache.has(id))return historyPageCache.get(id);
  try{return JSON.parse(sessionStorage.getItem(historyPageKey(id))||'null')}catch(_){return null}
}
function saveHistoryPage(){
  if(!loaded||!pageReady||!activePageEntry||activePageKey!==labKey(renderedRoute)||pendingPageSnapshot)return;
  const app=$('app'),filters={...labState(renderedRoute)};
  const panel=app.querySelector('.lab-detail-tools details');
  if(panel)filters.open=labPanelExpanded(panel);
  const snapshot={
    route:activePageKey,filters,region:pendingRegion??region,
    queries:Array.from(app.querySelectorAll('input[data-query]'),input=>({kind:input.dataset.query,value:input.value})),
    rankCount:Number(app.querySelector(progressiveSelector)?.dataset.stageRankCount)||0,
    scroll:window.scrollY
  };
  const copy=JSON.stringify(snapshot);
  if(lastSavedEntry===activePageEntry&&lastSavedPage===copy)return;
  lastSavedEntry=activePageEntry;lastSavedPage=copy;
  historyPageCache.set(activePageEntry,JSON.parse(copy));
  try{sessionStorage.setItem(historyPageKey(activePageEntry),copy)}catch(_){}
}
function queueHistoryPageSave(delay=0){
  clearTimeout(pageSaveTimer);
  const id=activePageEntry;
  pageSaveTimer=setTimeout(()=>{if(activePageEntry===id&&labKey(locationRoute())===activePageKey)saveHistoryPage()},delay);
}
function prepareHistoryPage(route,id,restore=false){
  const key=labKey(route);
  if(activePageEntry===id&&activePageKey===key)return;
  clearTimeout(pageSaveTimer);
  saveHistoryPage();
  labResetPageState();
  pageReady=false;
  activePageKey=key;
  activePageEntry=id;
  const snapshot=restore?readHistoryPage(id):null;
  pendingPageSnapshot=snapshot?.route===key?snapshot:null;
  if(pendingPageSnapshot){
    labFilters.set(key,{...pendingPageSnapshot.filters});
    region=pendingPageSnapshot.region==='kr'?'kr':'all';
  }
}
function restoreHistoryPage(route){
  if(!loaded||activePageKey!==labKey(route))return;
  const s=pendingPageSnapshot;
  pendingPageSnapshot=null;
  pageReady=true;
  if(!s)return;
  const app=$('app'),rankTable=app.querySelector(progressiveSelector);
  const count=Number(rankTable?.dataset.stageRankCount)||0;
  if(rankTable&&s.rankCount>count)appendStageRankRows(rankTable,s.rankCount-count);
  for(const q of s.queries||[]){
    const input=Array.from(app.querySelectorAll('input[data-query]')).find(el=>el.dataset.query===q.kind);
    if(input){input.value=q.value;if(q.value)search(input);}
  }
  window.scrollTo({top:Number(s.scroll)||0,left:0,behavior:'instant'});
}
// A single rounded clip reveals the high-contrast labels exactly under the
// moving selection. No timer, background hand-off or layout transitions.
let navFrame=0,previousNavView=null;
function moveNavIndicator(){
  navFrame=0;
  const nav=$('nav'),active=nav.querySelector('[aria-current="page"]'),indicator=nav.querySelector('.nav-indicator');
  if(!active||!indicator){
    nav.classList.remove('nav-ready');previousNavView=null;return;
  }
  const box=indicator.getBoundingClientRect(),link=active.getBoundingClientRect();
  if(!box.width||!box.height)return;
  const x=value=>100*value/box.width+'%',y=value=>100*value/box.height+'%';
  const clip='inset('+[y(link.top-box.top),x(box.right-link.right),y(box.bottom-link.bottom),x(link.left-box.left)].join(' ')+' round 10px)';
  if(indicator.dataset.clip!==clip){
    indicator.style.transitionDuration=previousNavView!==null&&previousNavView!==active.dataset.view?'':'0s';
    indicator.style.clipPath=clip;
    indicator.dataset.clip=clip;
  }
  previousNavView=active.dataset.view;
  nav.classList.add('nav-ready');
}
function scheduleNavIndicator(){
  if(!navFrame)navFrame=requestAnimationFrame(moveNavIndicator);
}
function updateNav(active){
  const nav=$('nav'),items=navItems(),indicator=nav.querySelector('.nav-indicator');
  const links=nav.querySelectorAll('a[data-view]');
  if(indicator.children.length!==items.length){
    indicator.replaceChildren(...items.map(()=>{
      const label=document.createElement('span');label.className='nav-label';return label;
    }));
  }
  items.forEach(([view,name],i)=>{
    const a=links[i],label=navLabel(view,name),current=active===view?'page':'false';
    if(a.textContent!==label)a.textContent=label;
    if(indicator.children[i].textContent!==label)indicator.children[i].textContent=label;
    if(a.getAttribute('aria-label')!==name)a.setAttribute('aria-label',name);
    if(a.getAttribute('aria-current')!==current)a.setAttribute('aria-current',current);
  });
  scheduleNavIndicator();
}
// Cache bounded, locale-specific markup; invalidate on any data/translation change.
const pageMarkupCache=new Map();
function clearRenderCache(){pageMarkupCache.clear();smartNameCache.clear();searchIndexes.clear()}
function cachedPageMarkup(route,build){
  const filters=['player','unit'].includes(route.view)?labState(route):null;
  const key=JSON.stringify([lang,route.view,route.key,route.star,route.view==='map'?labState(route).mapCrown:null,filters?[labCategories(filters.category),filters.sort||'recent',filters.max,filters.crown,!!filters.proven]:['players','decks','units','catalog'].includes(route.view)?[route.view==='players'?region:route.view==='decks'?labState(route).tieOrder||'old':'',labCategories(labState(route).category),labState(route).q||'']:'']);
  if(pageMarkupCache.has(key)){
    const html=pageMarkupCache.get(key);pageMarkupCache.delete(key);pageMarkupCache.set(key,html);return html;
  }
  const html=build();
  if(pageMarkupCache.size>=8)pageMarkupCache.delete(pageMarkupCache.keys().next().value);
  pageMarkupCache.set(key,html);return html;
}
let pendingLanguage=null,languageFrame=0;
function updateLanguageToggle(language){
  const segment=language==='jp'?'second':language==='en'?'third':'first';
  if($('language-toggle').dataset.active!==segment)$('language-toggle').dataset.active=segment;
  for(const l of ['kr','jp','en']) if($(l).getAttribute('aria-pressed')!==String(l===language))$(l).setAttribute('aria-pressed',l===language);
}
function render(){
  const route=locationRoute(),{view:v,key,star}=route;
  if(activePageKey!==labKey(route)){syncHistoryRoute();return;}
  const active=({stage:'',info:'',group:'',category:'',map:'',unit:'units',catalog:'units',player:'players',translations:'',tools:''})[v]??v;
  const brand=tr('기캐플 공략 기록','無課金攻略記録');
  $('to-top').setAttribute('aria-label',tr('맨 위로','ページの先頭へ'));$('to-top').title=tr('맨 위로','ページの先頭へ');
  const locale=lang==='kr'?'ko':lang==='jp'?'ja':'en';
  if(document.documentElement.lang!==locale)document.documentElement.lang=locale;
  if(document.title!==brand)document.title=brand;
  if($('brand').textContent!==brand)$('brand').textContent=brand;
  if($('sync').textContent)$('sync').textContent='';
  updateLanguageToggle(pendingLanguage??lang);
  updateNav(active);
  window.quickNavigation?.sync(v,lang);
  const pages={'':home,category:()=>categoryPage(key),group:()=>groupPage(key,star),info:()=>stageInfoPage(key,star),map:()=>mapPage(key,labState(route).mapCrown??star),stage:()=>stagePage(key,star),decks:rankPage,tools:()=>labPage(key),
    units:unitPage,catalog:unitPage,unit:()=>unitDetail(key),players:playerPage,player:()=>playerDetail(key)};
  const content=document.createElement('div');content.className='page-content';
  content.innerHTML=loaded?(v==='tools'?labPage(key):cachedPageMarkup(route,Object.hasOwn(pages,v)?pages[v]:home)):loadError?'<div class="lab-panel">'+tr('기록을 불러오지 못했습니다.','記録を読み込めませんでした。')+' <button data-lab-action="retry">'+tr('다시 시도','再試行')+'</button></div>':tr('기록을 불러오는 중…','読み込み中…');
  if(loaded&&bootCacheFallbacks.has('data.json')){
    const warning=document.createElement('p');warning.className='lab-muted lab-panel';warning.setAttribute('role','status');warning.textContent=tr('최신 공략 데이터를 불러오지 못해 저장된 이전 데이터를 표시하고 있습니다.','最新の攻略データを読み込めなかったため、保存済みのデータを表示しています。');content.prepend(warning);
  }
  stopStageRankLoading();
  $('app').replaceChildren(content);
  // Promote only above-the-fold portraits on first navigation and direct links.
  const priorityCount=v==='units'?16:v==='stage'?20:v==='unit'?1:0;
  if(priorityCount)for(const img of Array.from(content.querySelectorAll('img.unit-icon')).slice(0,priorityCount)){
    img.loading='eager';img.fetchPriority='high';
    // A cached portrait can already be drawable before its load event runs.
    if(img.complete&&img.naturalWidth)img.classList.add('is-loaded');
  }
  observeStageRanking(content.querySelector(progressiveSelector));
  observePlayerAvatars(v==='players'||v==='player'?content:null);
  renderedRoute=route;
  applyTheme();
  if(loaded){
    labEnhance(content,route);
    if(v==='map')mountMapPicker(content,route);
    if(v==='info')hydrateStageInfo(content,key,star);
    if(v==='tools'&&key==='combo')mountEditionFilter(content);
  }
  restoreHistoryPage(route);
}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
  const theme=resolveSiteTheme(manualTheme,systemTheme.matches);
  if(document.documentElement.dataset.theme!==theme)document.documentElement.dataset.theme=theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#000000':'#ffffff');
  $('theme-toggle').dataset.active=theme==='dark'?'second':'first';
  for(const [id,label] of [['light',tr('라이트 모드','ライトモード')],['dark',tr('다크 모드','ダークモード')]]){
    $(id).setAttribute('aria-pressed',theme===id);$(id).setAttribute('aria-label',label);$(id).title=label;
  }
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let pageAnimations=[],filterSerial=0,pendingRegion=null,filterAnimations=[];
const ease='cubic-bezier(.20,.70,.25,1)';
function clearPageMotion(){
  labCancelListMotion();
  pageAnimations.forEach(animation=>animation.cancel());pageAnimations=[];
}
function animatePage(reason='route'){
  ++filterSerial;pendingRegion=null;filterAnimations.forEach(a=>a.cancel());filterAnimations=[];
  clearPageMotion();
  if(reason==='language'){renderPreservingSearch();enterVisiblePage('language');return;}
  const restoring=!!pendingPageSnapshot;
  render();
  if(reason==='route'&&!restoring)window.scrollTo({top:0,left:0,behavior:'instant'});
  enterVisiblePage();
}
// Start at the moment the loader lets the real page show. Keep one batch of
// layout reads separate from compositor writes, even on a restored long list.
function enterVisiblePage(reason='route'){
  const content=$('app').firstElementChild;
  if(!content||reducedMotion.matches||document.hidden||typeof content.animate!=='function')return;
  const targets=[],limit=20,viewport=window.innerHeight;
  const collect=el=>{
    if(!el||targets.length>=limit||el.matches('.stage-rank-more'))return;
    const rect=el.getBoundingClientRect();
    if(rect.height&&rect.bottom>0&&rect.top<viewport)targets.push(el);
    return rect.top>=viewport;
  };
  for(const section of content.children){
    if(targets.length>=limit)break;
    const rect=section.getBoundingClientRect();
    if(!rect.height||rect.bottom<=0||rect.top>=viewport)continue;
    const rows=section.matches('.directory,.stage-record-cards,#lab-results,.lab-history-list')?section.children:
      section.querySelector('tbody')?.rows||section.querySelector('.grid,.lab-home-grid')?.children;
    if(!rows){collect(section);continue}
    collect(section.querySelector('thead'));
    for(const item of rows)if(targets.length>=limit||collect(item))break;
  }
  pageAnimations=targets.map((el,i)=>el.animate([
    {transform:'translate3d(0,'+(reason==='language'?4:12)+'px,0)',opacity:reason==='language'||el.matches('tr,thead')?1:.92},
    {transform:'translate3d(0,0,0)',opacity:1}
  ],{duration:376,delay:Math.min(i,6)*8,easing:ease,fill:'backwards'}));
}
function transitionPage(reason='route'){animatePage(reason);}
function transitionPlayerFilter(next){
  if(!['all','kr'].includes(next)||next===(pendingRegion??region))return;
  const serial=++filterSerial;
  const app=$('app'),body=app.querySelector('.player-ranking-table tbody'),toggle=app.querySelector('.player-tabs');
  const viewport=window.innerHeight,buffer=160,nearViewport=top=>top>=-buffer&&top<=viewport+buffer;
  // Snapshot the visual position before cancelling an interrupted filter animation.
  const oldRows=body?[...body.querySelectorAll('tr')]:[],positions=new Map();
  for(const row of oldRows){const top=row.getBoundingClientRect().top;if(top>viewport+buffer)break;if(nearViewport(top))positions.set(row.dataset.player,top)}
  clearPageMotion();
  filterAnimations.forEach(a=>a.cancel());filterAnimations=[];pendingRegion=null;
  if(toggle){toggle.dataset.active=next==='kr'?'second':'first';toggle.querySelectorAll('button[data-region]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.region===next)));}
  if(next===region){if(!reducedMotion.matches)for(const row of oldRows){const before=positions.get(row.dataset.player);if(before===undefined||typeof row.animate!=='function')continue;const delta=before-row.getBoundingClientRect().top;if(Math.abs(delta)>.5)filterAnimations.push(row.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],{duration:265,easing:ease}))}return}
  if(!body||reducedMotion.matches||!body.animate){region=next;renderPreservingSearch();return}
  pendingRegion=next;
  const targetKeys=new Set(playerRankingView(next).map(p=>p.key));
  const leaving=oldRows.filter(r=>!targetKeys.has(r.dataset.player)&&nearViewport(positions.get(r.dataset.player)));
  const exit=leaving.map(r=>r.animate([{opacity:1},{opacity:0,transform:'translateX(8px)'}],{duration:140,easing:ease,fill:'forwards'}));
  filterAnimations=exit;
  const finish=()=>{
    if(serial!==filterSerial||locationRoute().view!=='players'||!body.isConnected)return;
    pendingRegion=null;filterAnimations=[];
    region=next;
    resetProgressiveTable(body.closest(progressiveSelector),playerRankSourceForPage(),3);
    observePlayerAvatars(body);
    const nextPositions=[];for(const r of body.querySelectorAll('tr')){const before=positions.get(r.dataset.player),rect=r.getBoundingClientRect(),after=rect.top;if(after>viewport+buffer&&before===undefined)break;if(nearViewport(after)||before!==undefined)nextPositions.push({r,before,after,scale:r.offsetHeight?rect.height/r.offsetHeight:1})}
    for(const {r,before,after,scale} of nextPositions){
      if(!nearViewport(after)&&!(before!==undefined&&nearViewport(before)))continue;
      const delta=before===undefined?8:Math.max(-320,Math.min(320,(before-after)/(scale||1)));
      if(delta===0&&before!==undefined)continue;
      filterAnimations.push(r.animate([{transform:'translateY('+delta+'px)',opacity:before===undefined?.9:1},{transform:'translateY(0)',opacity:1}],{duration:376,easing:ease}));
    }
  };
  Promise.all(exit.map(a=>a.finished.catch(()=>{}))).then(finish);
}
// Touch scrolls names and lineups natively. Only mouse drags need pointer capture.
// The crown picker is a separate single-value gesture.
const panSelectors='.preview-team.has-more,.scroll-name,.stage-map-name,.stage-map-title,.unit-detail-table .stage-item-text,.map-scroll,.search-name,.search-meta,.unit-visual-name,.player-ranking-name,.stage-record-player,.unit-detail-copy h1,.page-content>h1';
function panTarget(target){
 const el=target.closest(panSelectors);
 return el&&el.scrollWidth>el.clientWidth+1?el:null;
}
function previewFade(el){
 el.classList.toggle('fade-start',el.scrollLeft>1);
 el.classList.toggle('fade-end',el.scrollLeft+el.clientWidth<el.scrollWidth-1);
}
$('app').addEventListener('scroll',e=>{
 if(e.target.matches?.('.preview-team.has-more'))previewFade(e.target);
},{passive:true,capture:true});
$('app').addEventListener('keydown',e=>{
 if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key)||e.altKey||e.metaKey||e.ctrlKey)return;
 const direction=e.key==='ArrowRight'?1:-1;
 const b=e.target.closest('.schedule-tabs button');
 if(b){
  const buttons=[...b.parentElement.children];
  const next=e.key==='Home'?buttons[0]:e.key==='End'?buttons.at(-1):buttons[buttons.indexOf(b)+direction];
  e.preventDefault();
  if(next){next.focus({preventScroll:true});next.click()}
  return;
 }
 const target=panTarget(e.target)||[...e.target.querySelectorAll(panSelectors)].find(el=>el.scrollWidth>el.clientWidth+1);
 if(!target)return;
 e.preventDefault();
 const left=e.key==='Home'?0:e.key==='End'?target.scrollWidth:target.scrollLeft+direction*target.clientWidth*.72;
 target.scrollTo({left,behavior:reducedMotion.matches?'instant':'smooth'});
});
let panGesture=null,dragClick=null;
$('app').addEventListener('pointerdown',e=>{
 dragClick=null;
 if(e.button!==0||!e.isPrimary)return;
 const strip=e.target.closest('.crown-picker');
 const el=strip||(e.pointerType==='mouse'&&panTarget(e.target));
 if(!el)return;
 const rect=el.getBoundingClientRect();
 const team=el.matches('.preview-team.has-more');
 if(team)el.scrollTo({left:el.scrollLeft,behavior:'instant'});
 panGesture={el,team,strip,id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,scale:el.offsetWidth/rect.width,active:false};
});
$('app').addEventListener('dragstart',e=>{if(panGesture)e.preventDefault()});
document.addEventListener('pointermove',e=>{
 const p=panGesture;if(!p||e.pointerId!==p.id||!p.el.isConnected)return;
 const dx=e.clientX-p.x;
 if(!p.active){
  if(Math.abs(dx)<(p.team?2:5)||Math.abs(dx)<Math.abs(e.clientY-p.y))return;
  p.active=true;
  if(p.el.isConnected)p.el.setPointerCapture(e.pointerId);
  window.getSelection()?.removeAllRanges();
  p.el.classList.add('is-panning');
 }
 if(p.strip){
  const rect=p.el.getBoundingClientRect(),n=p.el.children.length;
  p.index=Math.max(0,Math.min(n-1,Math.floor(n*(e.clientX-rect.left)/rect.width)));
  p.el.style.setProperty('--choice',p.index);
 }else{
  const left=p.left-dx*p.scale;
  p.el.scrollLeft=left;
  // A short strip can reach either edge before the pointer stops.
  // Reset the origin there so reversing direction responds immediately.
  if(p.team&&(left<0||left>p.el.scrollWidth-p.el.clientWidth)){
   p.left=p.el.scrollLeft;p.x=e.clientX;
  }
 }
});
function finishPan(e){
 const p=panGesture;if(!p||p.id!==e.pointerId)return;
 if(e.type==='lostpointercapture'&&e.target!==p.el)return;
 panGesture=null;
 if(!p.active)return;
 p.el.classList.remove('is-panning');
 dragClick=p.el;
 if(p.strip){
  if(e.type==='pointerup')p.el.children[p.index].click();
  else moveChoice(p.el.querySelector('[aria-pressed="true"]'));
 }
}
$('app').addEventListener('wheel',e=>{
 const team=e.target.closest('.preview-team.has-more');
 if(!team||e.ctrlKey||e.metaKey||e.deltaX||e.shiftKey||!e.deltaY)return;
 const before=team.scrollLeft;
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?team.clientWidth:1);
 if(delta<0?before<=0:before+team.clientWidth>=team.scrollWidth-1)return;
 e.preventDefault();
 team.scrollBy({left:delta,behavior:!reducedMotion.matches&&Math.abs(delta)>32?'smooth':'instant'});
},{passive:false});
document.addEventListener('pointerup',finishPan);
document.addEventListener('pointercancel',finishPan);
document.addEventListener('lostpointercapture',finishPan);
document.addEventListener('click',e=>{
 if(!dragClick||!e.detail)return;
 if(dragClick.contains(e.target)||e.target.contains(dragClick)){
  e.preventDefault();e.stopImmediatePropagation();
 }
 dragClick=null;
},true);

// Native horizontal swipe gestures only on root pages; don't hijack tables, controls or text fields.
let swipeStart=null;
$('app').addEventListener('touchstart',event=>{
  const t=event.touches[0];
  swipeStart=event.touches.length===1&&routeIndex(locationRoute().view)>=0&&t.clientX>22&&t.clientX<window.innerWidth-22&&!panTarget(event.target)&&!event.target.closest('.tablebox,.suggestions,.lab-dual-track,input,button,a')?{x:t.clientX,y:t.clientY}:null;
},{passive:true});
$('app').addEventListener('touchcancel',()=>{swipeStart=null},{passive:true});
$('app').addEventListener('touchend',event=>{
  if(!swipeStart)return;const t=event.changedTouches[0],dx=t.clientX-swipeStart.x,dy=t.clientY-swipeStart.y;swipeStart=null;
  if(Math.abs(dx)<65||Math.abs(dx)<Math.abs(dy)*1.6)return;
  const i=routeIndex(locationRoute().view),next=i+(dx<0?1:-1);
  if(i>=0&&next>=0&&next<mainPages.length)navigateSiteHash(href(mainPages[next]));
},{passive:true});
const topButton=$('to-top');
function updateTopButton(){const hide=window.scrollY<window.innerHeight;if(hide!==topButton.hidden)topButton.hidden=hide}
window.addEventListener('scroll',updateTopButton,{passive:true});
window.addEventListener('resize',updateTopButton);
topButton.onclick=()=>{
  const app=$('app');app.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:reducedMotion.matches?'instant':'smooth'});
};
updateTopButton();
$('app').addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  const input=e.target.closest('input[data-query]');
  if(input?.hasAttribute('data-list-query')){
    if(e.key==='Escape'){e.preventDefault();input.value='';search(input);queueHistoryPageSave()}
    return;
  }
  const box=input?$('results-'+input.dataset.query):e.target.closest('.suggestions');
  if(!box)return;
  const field=input||$('app').querySelector('input[data-query="'+box.id.slice(8)+'"]');
  if(e.key==='Escape'){field.value='';closeSearch(box);field.focus();return}
  if(box.inert)return;
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  const links=Array.from(box.querySelectorAll('.search-result'));
  if(!links.length)return;
  e.preventDefault();const index=links.indexOf(e.target);
  if(e.key==='ArrowUp'&&index===0){field.focus();return}
  links[e.key==='ArrowDown'?Math.min(index+1,links.length-1):index<0?links.length-1:index-1].focus();
});
window.addEventListener('resize',scheduleNavIndicator,{passive:true});
if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(scheduleNavIndicator);
  for(const a of $('nav').querySelectorAll('a[data-view]'))observer.observe(a);
}
window.addEventListener('pageshow',event=>{
  // A BFCache return already has its live DOM and settings; do not rebuild it.
  if(event.persisted){labInlineClose();syncHistoryRoute();updateTopButton();}
  scheduleNavIndicator();
});
if(document.fonts?.ready)document.fonts.ready.then(scheduleNavIndicator);

// Keep tap feedback on the viewport when navigation replaces the original control.
document.addEventListener('click',event=>{
  const control=event.target.closest('a,button,input[type="search"]');
  if(!control||!event.detail||reducedMotion.matches||!control.animate||control.closest('#nav,#quick-nav,.controls,.star-selector,.lab-dual-track,.player-tabs,.schedule-tabs'))return;
  const pulse=document.createElement('i');
  pulse.className='tap-pulse';pulse.setAttribute('aria-hidden','true');
  pulse.style.left=event.clientX+'px';
  pulse.style.top=event.clientY+'px';
  document.body.append(pulse);
  pulse.animate([{opacity:.6,transform:'translate(-50%,-50%) scale(.3)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.7)'}],
    {duration:310,easing:'ease-out'}).finished.then(()=>pulse.remove(),()=>pulse.remove());
},true);
systemTheme.addEventListener('change',applyTheme);
for(const l of ['kr','jp','en']) $(l).onclick=()=>{
  if((pendingLanguage??lang)===l)return;
  if(languageFrame)cancelAnimationFrame(languageFrame);
  pendingLanguage=l;
  updateLanguageToggle(l);
  const commit=()=>{
    languageFrame=0;pendingLanguage=null;
    if(lang===l)return;
    lang=l;
    transitionPage('language');
    setTimeout(()=>{if(lang===l)warmSearch()},400);
  };
  // Give the compositor a paint before generating a different locale's markup.
  if(reducedMotion.matches)commit();
  else languageFrame=requestAnimationFrame(()=>{languageFrame=requestAnimationFrame(commit)});
};
for(const id of ['light','dark']) $(id).onclick=()=>{
  manualTheme=id;applyTheme();
};
// Focus normally precedes the first IME input by several frames.
$('app').addEventListener('focusin',e=>{
  const field=e.target;
  if(!field.dataset.query)return;
  requestAnimationFrame(()=>{if(field.isConnected&&field===document.activeElement)searchIndex(field.dataset.query,true)});
});
let searchFrame=0;
$('app').addEventListener('input',e=>{
  const field=e.target;if(!field.dataset.query)return;
  if(searchFrame)cancelAnimationFrame(searchFrame);
  const value=field.value;
  if(!value){searchFrame=0;search(field);return}
  searchFrame=requestAnimationFrame(()=>{
    searchFrame=0;
    if(field.isConnected&&field.value===value){search(field);queueHistoryPageSave()}
  });
});
$('app').addEventListener('click',e=>{
  const previous=e.target.closest('a[data-previous-page]');
  if(previous){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    goPrevious(previous.getAttribute('href'));
    return;
  }
  const button=e.target.closest('button');
  if(button?.hasAttribute('data-stage-rank-more')){
    const container=button.closest(progressiveSelector),before=labListSnapshot();appendStageRankRows(container);labListAnimate(before);
    if(container?.querySelector('.stage-rank-more'))observeStageRanking(container);
    return;
  }
  if(button?.dataset.tieOrder)changeTieOrder(button);
  if(button?.dataset.region)transitionPlayerFilter(button.dataset.region);
});
if('scrollRestoration' in history)history.scrollRestoration='manual';
let routeDepth=Number.isInteger(history.state?.nogachaDepth)?history.state.nogachaDepth:0;
// Mirror explicitly created entries to recover adjacent visits if Safari loses history.state.
const siteTrail=new Map();
function setSiteHistory(mode,target,depth,id){
  const state={...history.state,nogachaDepth:depth,nogachaRoute:target,nogachaEntry:id};
  history[mode](state,'',target||location.href);
  siteTrail.set(depth,{hash:target,id});
}
const initialPageEntry=newPageEntry();
setSiteHistory('replaceState',location.hash,routeDepth,initialPageEntry);
prepareHistoryPage(locationRoute(),initialPageEntry,false);
function syncHistoryRoute(){
  const route=locationRoute(),key=labKey(route),state=history.state,target=location.hash;
  const known=state?.nogachaRoute===target&&typeof state.nogachaEntry==='string'&&Number.isInteger(state.nogachaDepth);
  if(key===activePageKey&&(!known||state.nogachaEntry===activePageEntry))return;
  let id,depth,restore=false;
  if(known){
    id=state.nogachaEntry;depth=state.nogachaDepth;restore=true;
    siteTrail.set(depth,{hash:target,id});
  }else{
    // The native Back/Forward event may lack state; use a matching adjacent visit only.
    const adjacent=[routeDepth-1,routeDepth+1].find(d=>siteTrail.get(d)?.hash===target);
    if(adjacent!==undefined){depth=adjacent;id=siteTrail.get(depth).id;restore=true;}
    else{depth=routeDepth+1;id=newPageEntry();for(const d of siteTrail.keys())if(d>=depth)siteTrail.delete(d);}
    setSiteHistory('replaceState',target,depth,id);
  }
  routeDepth=depth;
  prepareHistoryPage(route,id,restore);
  transitionPage('route');
}
function goPrevious(fallback){
  if(!loaded)return;
  if(routeDepth>0){saveHistoryPage();history.back();return}
  if(fallback){navigateSiteHash(fallback,true);return}
  if(history.length>1){saveHistoryPage();history.back();return}
  if(locationRoute().view)navigateSiteHash('#/',true);
}
function navigateSiteHash(target,replace=false){
  if(!loaded)return;
  if(!target||target===location.hash)return;
  saveHistoryPage();
  const id=newPageEntry();
  // Ordinary links, navigation tabs and swipes always create a fresh visit.
  if(replace){routeDepth=0;siteTrail.clear();setSiteHistory('replaceState',target,routeDepth,id);}
  else{routeDepth++;for(const d of siteTrail.keys())if(d>=routeDepth)siteTrail.delete(d);setSiteHistory('pushState',target,routeDepth,id);}
  prepareHistoryPage(locationRoute(),id,false);
  transitionPage('route');
}
// Both events may fire for a single traversal; the active entry guard deduplicates them.
window.addEventListener('popstate',syncHistoryRoute);
window.addEventListener('hashchange',syncHistoryRoute);
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#/"]');
  if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;
  e.preventDefault();navigateSiteHash(a.getAttribute('href'));
});
window.addEventListener('pagehide',saveHistoryPage);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveHistoryPage()});
for(const event of ['input','change','click','pointerup','keyup'])document.addEventListener(event,()=>queueHistoryPageSave(120));
window.addEventListener('scroll',()=>queueHistoryPageSave(100),{passive:true});
$('app').addEventListener('toggle',e=>{
  if(e.target.isConnected&&e.target.matches('.lab-detail-tools details')){
    labState(renderedRoute).open=labPanelExpanded(e.target);queueHistoryPageSave(420);
  }
},true);
window.receiveSheetData=data=>{
  if(loaded||startupPromise||!Array.isArray(data?.records))return;
  const wasLoaded=loaded;
  clearPageMotion();++filterSerial;if(pendingRegion)region=pendingRegion;pendingRegion=null;filterAnimations.forEach(a=>a.cancel());filterAnimations=[];
  rebuild(data.records);clearRenderCache();updated=data.updated||'';loaded=true;
  if(wasLoaded&&!pendingPageSnapshot)renderPreservingSearch();else render();
};
function renderPreservingSearch(){
  if(labKey(locationRoute())!==labKey(renderedRoute)){syncHistoryRoute();return;}
  const app=$('app');
  const queries=Array.from(app.querySelectorAll('input[data-query]'),input=>({kind:input.dataset.query,value:input.value,focused:input===document.activeElement,start:input.selectionStart,end:input.selectionEnd}));
  const priorCount=Number(app.querySelector(progressiveSelector)?.dataset.stageRankCount)||0,priorScroll=window.scrollY;
  render();
  // A background translation refresh must not collapse a list already scrolled through.
  const rankTable=app.querySelector(progressiveSelector);
  const count=Number(rankTable?.dataset.stageRankCount)||0;
  if(rankTable&&priorCount>count){
    appendStageRankRows(rankTable,priorCount-count);
  }
  for(const q of queries){const input=$('app').querySelector('input[data-query="'+q.kind+'"]');if(!input)continue;input.value=q.value;if(q.value)search(input);if(q.focused){input.focus({preventScroll:true});try{input.setSelectionRange(q.start,q.end)}catch(_){}}}
  window.scrollTo({top:priorScroll,left:0,behavior:'instant'});
}
window.nogachaApplyJDBTranslations=(data,report,review,families)=>{
  if(loaded||startupPromise)return;
  const next=data||{},nextFamilies=families||jdbFamilies;
  if(JSON.stringify(jdb)===JSON.stringify(next)&&JSON.stringify(jdbFamilies)===JSON.stringify(nextFamilies))return;
  clearPageMotion();++filterSerial;if(pendingRegion)region=pendingRegion;pendingRegion=null;filterAnimations.forEach(a=>a.cancel());filterAnimations=[];
  jdb=next;jdbFamilies=nextFamilies;rebuildUnitIndex();clearRenderCache();renderPreservingSearch();
};
// A scheduled bot commit can precede the Pages build. Read main first and
// retain the most recent validated copy when the direct host is unavailable.
let labelRequest=null;
function refreshLabels(){
 if(labelRequest)return labelRequest;
 lastLabelCheck=Date.now();
 labelRequest=bootJson('jdb-translations.json',validOverlay,{rawFirst:true}).then(overlay=>{
  if(!installOverlay(overlay))return;
  rebuildUnitIndex();clearRenderCache();
  if(!refreshPromise){renderPreservingSearch();warmSearch()}
 }).catch(error=>console.warn('[nogacha] retaining existing names',error)).finally(()=>{labelRequest=null});
 return labelRequest;
}
function checkLabelsOnReturn(){
 if(loaded&&!document.hidden&&Date.now()-lastLabelCheck>=30*60*1000)refreshLabels();
}
document.addEventListener('visibilitychange',checkLabelsOnReturn);
window.addEventListener('pageshow',checkLabelsOnReturn);
// Refresh the sheet snapshot without resetting the current page or boot animation.
function refreshData(){
 if(!loaded)return load();
 if(refreshPromise)return refreshPromise;
 refreshNotice='loading';renderPreservingSearch();
 const wasCached=bootCacheFallbacks.has('data.json'),labels=refreshLabels();
 refreshPromise=(async()=>{
  try{
   const data=await SheetSource.load(categories,records,validSheetSnapshot);
   bootCacheFallbacks.delete('data.json');
   try{
    const cache=await caches.open('nogacha-startup-data-v1');
    await cache.put('data.json',new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}));
   }catch(_){}
   if(data.direct||data.updated!==updated){
    clearPageMotion();++filterSerial;if(pendingRegion)region=pendingRegion;pendingRegion=null;filterAnimations.forEach(a=>a.cancel());filterAnimations=[];
    rebuild(data.records);updated=data.updated;clearRenderCache();
   }
   refreshNotice='success';
  }catch(err){
   if(wasCached)bootCacheFallbacks.add('data.json');
   refreshNotice='error';console.warn('[nogacha] refresh failed',err);
  }finally{
   await labels;refreshPromise=null;renderPreservingSearch();warmSearch();
   labToast(refreshNotice==='success'?tr('최신 공략 데이터를 확인했습니다.','最新の攻略データを確認しました。'):tr('갱신하지 못했습니다. 기존 데이터를 유지합니다.','更新できなかったため、現在のデータを保持します。'));
  }
 })();
 return refreshPromise;
}
function load(){
 if(loaded)return Promise.resolve();
 if(startupPromise)return startupPromise;
 loadError=false;bootCacheFallbacks.clear();bootBegin();
 startupPromise=(async()=>{
  try{
   render();
   let done=0;const serial=++startupSerial;
   const get=(path,validate,optional=false)=>bootJson(path,validate,{rawFirst:path==='jdb-translations.json'}).catch(err=>{if(optional)return {};throw err}).then(v=>{if(serial!==startupSerial||loadError)return v;done++;bootStageProgress(tr('공략 데이터를 불러오는 중…','攻略データを読み込み中…'),0,52,done,5);return v});
   const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
   const snapshot=Promise.all([
    get('data.json',validSheetSnapshot),
    get('translations.json',object),
    get('unit-families.json',v=>object(v)&&Object.keys(v).length>0),
    get('jdb-translations.json',validOverlay),
    get('player-avatars.json',v=>object(v?.players),true)
   ]);
   const media=Promise.allSettled([
    bootPreloadAssets(serial),
    bootPreloadFonts().then(()=>bootMediaProgress('fonts',1,1,serial))
   ]);
   const [data,labels,seed,overlay,avatars]=await snapshot;
   bootOverallProgress(tr('공략 데이터를 정리하는 중…','攻略データを整理中…'),52);
   await bootYieldPaint();
   curated=labels;familySeed=seed;installOverlay(overlay);lastLabelCheck=Date.now();
   avatarManifest=avatars.players||{};
   bootOverallProgress(tr('공략 데이터를 정리하는 중…','攻略データを整理中…'),60);
   await bootYieldPaint();
   rebuild(data.records);updated=data.updated||'';
   bootOverallProgress(tr('아이콘과 글꼴을 준비하는 중…','アイコンとフォントを準備中…'),68);
   bootMediaProgress('assets',0,1);
   clearRenderCache();unitRanking();stageRanking();
   const artwork=Promise.all([warmRankingArtwork(serial),warmSearch()]);
   await media;
   bootOverallProgress(tr('유닛 이미지와 프로필을 준비하는 중…','キャラ画像とプロフィールを準備中…'),95);
   await artwork;
   await bootYieldPaint();
   bootOverallProgress(tr('화면을 준비하는 중…','画面を準備中…'),98);
   loaded=true;render();
   await bootPrepareVisibleImages(serial);
   bootOverallProgress(tr('화면을 준비하는 중…','画面を準備中…'),100);
   await bootYieldPaint();await bootFinish();
  }catch(err){
   // The loader owns retry. Calling a failed page renderer here would also
   // prevent that control from being displayed.
   console.warn('[nogacha] startup failed',err);loaded=false;loadError=true;
   bootStatus(tr('데이터를 불러오지 못했습니다. 다시 시도해 주세요.','データを読み込めませんでした。再試行してください。'),bootOverall,100,true);
  }
 })().finally(()=>{startupPromise=null});
 return startupPromise;
}
load();

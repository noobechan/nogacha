'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href=(view='',key='',star='')=>'#/'+[view,key,star].map(encodeURIComponent).join('/').replace(/\/+$/,'');
const anchor=(view,key,label,cls='link')=>`<a class="${cls}" href="${esc(href(view,key))}">${esc(label)}</a>`;
let lang=localStorage.getItem('lang')==='jp'?'jp':'kr';
let updated='',loaded=false,loadError=false,region='all';
const tr=(kr,jp)=>lang==='kr'?kr:jp;
function navItems(){return [
  ['',tr('홈','ホーム')],['decks',tr('스테이지 랭킹','ステージランキング')],
  ['units',tr('유닛 순위','キャラランキング')],['players',tr('플레이어 순위','プレイヤーランキング')],
  ['translations',tr('번역 현황','翻訳状況')]];}
const title=v=>navItems().find(([key])=>key===v)?.[1]||'';
const none=()=>tr('기록 없음','記録なし');
const stageText=()=>tr('스테이지','ステージ');
const playerText=()=>tr('플레이어','プレイヤー');
const unitText=()=>tr('유닛','キャラ');
const countText=()=>tr('덱 수','枠数');
const dateText=()=>tr('등록일','登録日');
const heading=s=>`<h1>${esc(s)}</h1>`;
const table=(heads,rows)=>`<div class="tablebox"><table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${heads.length}">${none()}</td></tr>`}</tbody></table></div>`;
const row=(...cells)=>'<tr>'+cells.map(c=>`<td>${c}</td>`).join('')+'</tr>';
const list=items=>`<div class="directory">${items.join('')||none()}</div>`;
const stageLink=r=>anchor('stage',stageKey(r),stageLabel(r));
const catLabel=c=>names[lang][c]||c;
const back=(v,k,s)=>anchor(v,k,'‹ '+s,'back');
const queryLabel=k=>({stage:tr('스테이지 검색','ステージ検索'),unit:tr('유닛 검색','キャラ検索'),player:tr('플레이어 검색','プレイヤー検索')})[k];
const queryBox=k=>`<label class="query"><span>${esc(queryLabel(k))}</span><input type="search" data-query="${k}" aria-label="${esc(queryLabel(k))}" placeholder="${esc(queryLabel(k))}" autocomplete="off"></label><div class="suggestions" id="results-${k}"></div>`;
const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().trim();
function search(input){
  const kind=input.dataset.query, q=normalize(input.value), box=$('results-'+kind);
  if(!q){box.innerHTML='';return;}
  const matches=(...fields)=>fields.some(s=>normalize(s).includes(q));
  let options=[];
  if(kind==='stage') for(const [id,{row:r}] of stages){
    if(matches(r.stage,r.names?.kr,translated('stages',id),r.map,mapLabel(r),translated('maps',r.map)))
      options.push(anchor('stage',id,stageLabel(r)+' · '+mapLabel(r)));
  } else if(kind==='unit') for(const u of units.keys()){
    if(matches(u,translated('units',u))) options.push(anchor('unit',u,unitLabel(u)));
  } else for(const p of players){
    if(matches(p.name,p.key,...p.raws)) options.push(anchor('player',p.key,p.name));
  }
  box.innerHTML=options.slice(0,40).join('')||`<span>${tr('검색 결과 없음','検索結果なし')}</span>`;
}
const categoryPaths=[
  'M3 5q5-2 9 1 4-3 9-1v13q-5-2-9 1-4-3-9-1z M12 6v13',
  'M4 7l8-4 8 4-8 4z M4 12l8 4 8-4 M4 17l8 4 8-4',
  'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  'M5 21h14 M7 20l1-12h8l1 12 M7 8V3h3v3h4V3h3v5 M11 20v-4h2v4',
  'M4 7h16 M7 11l5 5 5-5 M12 3v13 M5 20h14',
  'M13 2L5 14h6l-1 8 9-13h-7z',
  'M3 16l4-9 4 6 4-8 6 11 M4 20h16',
  'M2 12q10-14 20 0-10 14-20 0z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  'M3 9l6-6 6 6-6 6z M9 15l6-6 6 6-6 6z',
  'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z'
];
function home(){
  const cards=categories.map((c,i)=>`<a class="card" href="${esc(href('category',c))}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${categoryPaths[i]}"/></svg><span>${esc(catLabel(c))}</span></a>`);
  return `<div class="hero"><div class="hero-copy">${heading(tr('무과금 공략 기록','無課金攻略記録'))}${['stage','unit','player'].map(queryBox).join('')}</div>
    <svg class="atlas" aria-hidden="true" viewBox="0 0 240 200" fill="none">
    <g stroke-linejoin="round"><path class="layer rear" d="m16 114 110-53 98 44-109 65z"/><path class="layer mid" d="m16 101 110-53 98 44-109 65z"/>
    <path class="layer front" d="m16 88 110-53 98 44-109 65z"/><g class="mesh"><path d="m43 75 99 54m-71-68 99 51m-72-64 100 48M41 102l109-56M64 115l111-58m-86 72 113-60"/></g>
    <path class="trail" d="m65 93 33-17 26 12 40-21"/><g class="pins"><circle cx="65" cy="93" r="4"/><circle cx="98" cy="76" r="3"/><circle cx="124" cy="88" r="3"/><circle cx="164" cy="67" r="4"/><path d="M164 66V37l19 4-19 9"/></g></g></svg></div>
    <section><h2>${tr('스테이지 분류','ステージ分類')}</h2><div class="grid">${cards.join('')}</div></section>`;
}
function categoryPage(c){
  return back('','',title(''))+heading(catLabel(c))+list([...maps].filter(([,ids])=>stages.get(ids[0]).row.category===c)
    .map(([key,ids])=>anchor('map',key,mapLabel(stages.get(ids[0]).row),'entry')));
}
function mapPage(key){
  const ids=maps.get(key)||[];if(!ids.length)return none();
  const r=stages.get(ids[0]).row;
  return back('category',r.category,catLabel(r.category))+heading(mapLabel(r))+list(ids.map(id=>anchor('stage',id,stageLabel(stages.get(id).row),'entry')));
}
function stagePage(key,requested){
  if(!stages.has(key) && key.split('|').length===4){requested=key.split('|').pop();key=key.slice(0,key.lastIndexOf('|'));}
  const g=stages.get(key);if(!g)return none();
  const r=g.row,stars=[...g.crowns.keys()].sort((a,b)=>a-b);
  const selected=g.crowns.has(Number(requested))?Number(requested):stars[0];
  const starTabs=stars.length===1&&stars[0]===1?'':`<div class="tabs stars">${stars.map(n=>`<a href="${esc(href('stage',key,n))}" aria-current="${selected===n?'true':'false'}">★${n}</a>`).join('')}</div>`;
  const rows=g.crowns.get(selected).map(record=>{
    const p=playerKey(record.player);
    const name=p&&p!=='__unknown__'?anchor('player',p,valueLabel(record.player)):esc(valueLabel(record.player));
    const url=/^https?:\/\//i.test(record.url)?`<a class="post-link" href="${esc(record.url)}" target="_blank" rel="noopener" aria-label="${tr('게시물 열기','投稿を開く')}" title="${tr('게시물 열기','投稿を開く')}">🔗</a>`:'—';
    return row(esc(record.slots),record.units.map(u=>isUnit(u)?anchor('unit',u,unitLabel(u)):esc(unitLabel(u))).join(', '),name,esc(valueLabel(record.date)),url);
  });
  return back('map',mapKey(r),mapLabel(r))+`<div class="stage-heading">${heading(stageLabel(r))}</div>`+
    starTabs+table([countText(),unitText(),playerText(),dateText(),tr('링크','リンク')],rows);
}
function rankPage(){
  return heading(title('decks'))+table(['#',stageText(),countText(),dateText()],stageRanking().map(({g,rank})=>
    row(rank,stageLink(g.row),esc(g.best.slots),esc(valueLabel(g.best.date)))));
}
function unitPage(){
  const sorted=[...units].sort(([a,x],[b,y])=>y.count-x.count||a.localeCompare(b,'ja'));
  let last=0,rank=0;
  return heading(title('units'))+queryBox('unit')+table(['#',unitText(),tr('사용 횟수','使用回数')],sorted.map(([u,e],i)=>{
    if(last!==e.count){last=e.count;rank=i+1;}return row(rank,anchor('unit',u,unitLabel(u)),e.count);
  }));
}
function unitDetail(u){
  const info=units.get(u);if(!info)return none();
  return back('units','',title('units'))+heading(unitLabel(u))+
    `<p>${tr('사용 기록','使用記録')} ${info.count} · ${stageText()} ${info.stages.size}</p>`+
    table([tr('맵','マップ'),stageText()],Array.from(info.stages,key=>{const r=stages.get(key).row;return row(anchor('map',mapKey(r),mapLabel(r)),stageLink(r));}));
}
function playerPage(){
  const subset=region==='kr'?players.filter(p=>KOREAN_PLAYERS.has(p.key)):players;
  let last=0,rank=0;
  const tabs=`<div class="tabs">${[['all',tr('전체','すべて')],['kr',tr('한국 플레이어','韓国プレイヤー')]].map(([k,label])=>`<button data-region="${k}" aria-pressed="${k===region}">${label}</button>`).join('')}</div>`;
  return heading(title('players'))+queryBox('player')+tabs+table(['#',playerText(),tr('기록 수','記録数')],subset.map((p,i)=>{
    if(last!==p.count){last=p.count;rank=i+1;}return row(rank,anchor('player',p.key,valueLabel(p.name)),p.count);
  }));
}
function playerDetail(key){
  const p=players.find(x=>x.key===key);if(!p)return none();
  const posts=[...p.posts].sort((a,b)=>(Number.isFinite(dateValue(b))?dateValue(b):0)-(Number.isFinite(dateValue(a))?dateValue(a):0));
  return back('players','',title('players'))+heading(valueLabel(p.name))+`<p>${tr('전체 순위','総合順位')} #${p.rank} · ${tr('기록','記録')} ${p.count}</p>`+
    table([stageText(),countText(),dateText(),tr('링크','リンク')],posts.map(r=>row(stageLink(r),esc(r.slots),esc(valueLabel(r.date)),/^https?:\/\//.test(r.url)?`<a href="${esc(r.url)}" target="_blank" rel="noopener">${tr('게시물','投稿')}</a>`:'—')));
}
function translationPage(){
  const groups=[
    [tr('맵','マップ'),'maps',[...new Set(records.map(r=>r.map))].map(k=>[k,translated('maps',k),k])],
    [stageText(),'stages',[...stages].map(([k,g])=>[k,g.row.names?.kr||translated('stages',k),g.row.stage])],
    [unitText(),'units',[...units.keys()].map(k=>[k,translated('units',k),k])]];
  const gaps=groups.flatMap(([label,kind,items])=>items.filter(([k,v])=>!v&&!manual.excluded[kind].includes(k)).map(([, ,name])=>[label,name]));
  return heading(title('translations'))+table([tr('분류','分類'),tr('한국어 번역','韓国語訳')],groups.map(([label,,items])=>row(label,items.filter(([,v])=>v).length+' / '+items.length)))+
    `<h2>${tr('미번역','未翻訳')} (${gaps.length})</h2>`+table([tr('분류','分類'),tr('원문','原文')],gaps.map(([kind,name])=>row(kind,esc(name))))+
    `<p><a href="jdb-review.csv" download>${tr('검토표 다운로드','確認表をダウンロード')}</a></p>`;
}
function render(){
  const [v='',key='',star='']=location.hash.slice(2).split('/').map(s=>{try{return decodeURIComponent(s);}catch{return '';}});
  const active=({stage:'',category:'',map:'',unit:'units',catalog:'units',player:'players'})[v]??v;
  const brand=tr('무과금 공략 기록','無課金攻略記録');
  document.documentElement.lang=lang==='kr'?'ko':'ja';document.title=brand;$('brand').textContent=brand;
  $('source').textContent=tr('무과금 원본 시트','無課金元シート');$('sync').textContent=updated;
  for(const l of ['kr','jp']) $(l).setAttribute('aria-pressed',l===lang);
  $('nav').innerHTML=navItems().map(([view,name])=>`<a href="${href(view)}" aria-current="${active===view?'page':'false'}">${esc(name)}</a>`).join('');
  const pages={'':home,category:()=>categoryPage(key),map:()=>mapPage(key),stage:()=>stagePage(key,star),decks:rankPage,
    units:unitPage,catalog:unitPage,unit:()=>unitDetail(key),players:playerPage,player:()=>playerDetail(key),translations:translationPage};
  $('app').innerHTML=loaded?(Object.hasOwn(pages,v)?pages[v]:home)():loadError?tr('기록을 불러오지 못했습니다.','記録を読み込めませんでした。'):tr('기록을 불러오는 중…','読み込み中…');
  applyTheme();
}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
  const choice=localStorage.getItem('siteTheme');
  const theme=['light','dark'].includes(choice)?choice:systemTheme.matches?'dark':'light';
  document.documentElement.dataset.theme=theme;
  for(const [id,label] of [['light',tr('라이트 모드','ライトモード')],['dark',tr('다크 모드','ダークモード')]]){
    $(id).setAttribute('aria-pressed',theme===id);$(id).setAttribute('aria-label',label);$(id).title=label;
  }
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let pageAnimation;
function transitionPage(){
  render();
  if(reducedMotion.matches)return;
  pageAnimation?.cancel();
  pageAnimation=$('app').animate([{opacity:.65,transform:'translateY(6px)'},{opacity:1,transform:'none'}],
    {duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});
}
// Keep tap feedback on the viewport when navigation replaces the original control.
document.addEventListener('click',event=>{
  const control=event.target.closest('a,button,input[type="search"]');
  if(!control||reducedMotion.matches)return;
  const rect=control.getBoundingClientRect(), pulse=document.createElement('i');
  pulse.className='tap-pulse';pulse.setAttribute('aria-hidden','true');
  pulse.style.left=(event.detail?event.clientX:rect.left+rect.width/2)+'px';
  pulse.style.top=(event.detail?event.clientY:rect.top+rect.height/2)+'px';
  document.body.append(pulse);
  pulse.animate([{opacity:.6,transform:'translate(-50%,-50%) scale(.3)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.7)'}],
    {duration:360,easing:'ease-out'}).finished.then(()=>pulse.remove());
},true);
systemTheme.addEventListener('change',applyTheme);
for(const l of ['kr','jp']) $(l).onclick=()=>{lang=l;localStorage.setItem('lang',l);transitionPage();};
for(const id of ['light','dark']) $(id).onclick=()=>{
  const switchTheme=()=>{localStorage.setItem('siteTheme',id);applyTheme();};
  if(document.startViewTransition && !reducedMotion.matches && document.documentElement.dataset.theme!==id)
    document.startViewTransition(switchTheme);
  else switchTheme();
};
$('app').addEventListener('input',e=>{if(e.target.dataset.query)search(e.target);});
$('app').addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.dataset.region){region=button.dataset.region;transitionPage();}

});
window.addEventListener('hashchange',()=>{transitionPage();window.scrollTo(0,0);});
window.receiveSheetData=data=>{
  if(!Array.isArray(data?.records))return;
  rebuild(data.records);updated=(data.updated||'').slice(0,10);loaded=true;render();
};
window.nogachaApplyJDBTranslations=data=>{jdb=data||{};render();};
async function load(){
  render();
  const json=async path=>{const res=await fetch(path,{cache:'no-store'});if(!res.ok)throw Error(res.status);return res.json();};
  try{
    const [data,labels]=await Promise.all([json('data.json'),json('translations.json').catch(()=>({}))]);
    curated=labels;window.receiveSheetData(data);
  }catch{loadError=true;render();}
  const ep=window.SITE_CONFIG?.endpoint;
  if(ep){const script=document.createElement('script');script.src=ep+(ep.includes('?')?'&':'?')+'callback=receiveSheetData&_='+Date.now();document.head.appendChild(script);}
}
load();

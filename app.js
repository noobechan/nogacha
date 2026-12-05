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
  ['units',tr('유닛 순위','キャラランキング')],['players',tr('플레이어 순위','プレイヤーランキング')]];}
const title=v=>navItems().find(([key])=>key===v)?.[1]||'';
// Compact Japanese navigation labels; preserve complete page titles.
const navLabel=(view,name)=>lang==='jp'?({'decks':'ステージ順位','units':'キャラ順位','players':'プレイヤー順位'})[view]||name:name;
const syncLabel=()=>updated?tr('마지막 새로고침: ','最終更新日: ')+updated:'';
const none=()=>tr('기록 없음','記録なし');
const stageText=()=>tr('스테이지','ステージ');
const playerText=()=>tr('플레이어','プレイヤー');
const unitText=()=>tr('유닛','キャラ');
const countText=()=>tr('덱 수','枠数');
const dateText=()=>tr('등록일','登録日');
const heading=s=>`<h1>${esc(s)}</h1>`;
const table=(heads,rows)=>`<div class="tablebox"><table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${heads.length}">${none()}</td></tr>`}</tbody></table></div>`;
const postLink=url=>/^https?:\/\//i.test(url)?`<a class="post-link" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${tr('게시물 열기','投稿を開く')}" title="${tr('게시물 열기','投稿を開く')}">🔗</a>`:'—';
const row=(...cells)=>'<tr>'+cells.map(c=>`<td>${c}</td>`).join('')+'</tr>';
const list=items=>`<div class="directory">${items.join('')||none()}</div>`;
const stageLink=r=>anchor('stage',stageKey(r),stageLabel(r));
const catLabel=c=>names[lang][c]||c;
const back=(v,k,s)=>anchor(v,k,'‹ '+s,'back');
const queryLabel=k=>({stage:tr('스테이지 검색','ステージ検索'),unit:tr('유닛 검색','キャラ検索'),player:tr('플레이어 검색','プレイヤー検索')})[k];
const queryBox=k=>`<label class="query"><span>${esc(queryLabel(k))}</span><input type="search" data-query="${k}" aria-label="${esc(queryLabel(k))}" placeholder="${esc(queryLabel(k))}" autocomplete="off"></label><div class="suggestions" id="results-${k}"></div>`;
// Search ignores spacing, punctuation, case, width and hiragana/katakana differences.
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
const searchKey=s=>normalize(s).replace(/[\s\p{P}\p{S}]/gu,'').replace(/[\u3041-\u3096]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60));
// Damerau-Levenshtein-style substring distance: insertion, deletion, substitution and adjacent swaps.
// A free prefix/suffix permits a typo within a longer name.
function substringDistance(query,target){
  const a=Array.from(query),b=Array.from(target);
  if(!a.length||!b.length)return a.length||b.length;
  let older=null,prev=new Array(b.length+1).fill(0);
  for(let i=1;i<=a.length;i++){
    const next=[i];
    for(let j=1;j<=b.length;j++){
      let cost=Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])cost=Math.min(cost,older[j-2]+1);
      next[j]=cost;
    }
    older=prev;prev=next;
  }
  return Math.min(...prev);
}
function searchScore(query,fields){
  const keys=[...new Set(fields.map(searchKey).filter(Boolean))];
  let direct=Infinity,similar=Infinity;
  for(const key of keys){
    if(key===query){direct=0;continue}
    const at=key.indexOf(query);
    if(at>=0){direct=Math.min(direct,1+Math.min(at,20)/100+Math.min(key.length-query.length,40)/1000);continue}
  }
  if(Number.isFinite(direct))return {direct,similar};
  const length=Array.from(query).length;
  // Keep short inputs precise; allow more edits only for longer queries.
  const limit=length<3?0:length<6?1:length<10?2:3;
  if(!limit||length>100)return {direct,similar};
  for(const key of keys){
    if(key.length<length-limit)continue;
    const distance=substringDistance(query,key);
    if(distance<=limit){
      const score=distance/length+Math.min(Math.abs(key.length-length),20)/500;
      similar=Math.min(similar,score);
    }
  }
  return {direct,similar};
}
function searchResults(kind,input){
  const q=searchKey(input),direct=[],similar=[];
  if(!q)return {direct,similar};
  const add=(id,label,fields)=>{
    const score=searchScore(q,[label,...fields]);
    const item={id,label,score:Number.isFinite(score.direct)?score.direct:score.similar};
    if(Number.isFinite(score.direct))direct.push(item);
    else if(Number.isFinite(score.similar))similar.push(item);
  };
  if(kind==='stage') for(const [id,{row:r}] of stages){
    add(id,stageLabel(r)+' · '+mapLabel(r),[r.stage,stageLabel(r),r.names?.kr,translated('stages',id),r.map,mapLabel(r),translated('maps',r.map)]);
  } else if(kind==='unit') for(const u of units.keys()){
    add(u,unitLabel(u),[u,translated('units',u),translated('units',u,'ja')]);
  } else if(kind==='player') for(const p of players){
    add(p.key,p.name,[p.key,...p.raws]);
  }
  const order=(a,b)=>a.score-b.score||a.label.localeCompare(b.label,lang==='jp'?'ja':'ko');
  direct.sort(order);similar.sort(order);
  return {direct:direct.slice(0,40),similar:similar.slice(0,8)};
}
function search(input){
  const kind=input.dataset.query,box=$('results-'+kind);
  if(!searchKey(input.value)){box.innerHTML='';return}
  const {direct,similar}=searchResults(kind,input.value);
  const group=(label,items,cls)=>items.length?'<div class="search-group '+cls+'"><div class="search-group-title">'+esc(label)+'</div>'+items.map(item=>anchor(kind,item.id,item.label)).join('')+'</div>':'';
  box.innerHTML=group(tr('검색 결과','検索結果'),direct,'direct-results')+group(tr('유사 검색어','類似検索結果'),similar,'similar-results')||'<span>'+tr('검색 결과 없음','検索結果なし')+'</span>';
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
  return `<div class="hero"><div class="hero-copy">${heading(tr('기캐플 공략 기록','無課金攻略記録'))}${['stage','unit','player'].map(queryBox).join('')}</div></div>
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
    const url=postLink(record.url);
    return row(esc(record.slots),'<div class="unit-list">'+record.units.map(u=>'<span class="unit-line">'+(isUnit(u)?anchor('unit',u,unitLabel(u)):esc(unitLabel(u)))+'</span>').join('')+'</div>',name,esc(valueLabel(record.date)),url);
  });
  return back('map',mapKey(r),mapLabel(r))+`<div class="stage-heading">${heading(stageLabel(r))}</div>`+
    starTabs+table([countText(),unitText(),playerText(),dateText(),tr('링크','リンク')],rows);
}
function rankPage(){
  return heading(title('decks'))+queryBox('stage')+table(['#',stageText(),countText(),dateText()],stageRanking().map(({g,rank})=>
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
  const subset=lang==='kr'&&region==='kr'?players.filter(p=>KOREAN_PLAYERS.has(p.key)):players;
  let last=0,rank=0;
  const tabs=lang==='kr'?`<div class="tabs">${[['all','전체'],['kr','한국 플레이어']].map(([k,label])=>`<button data-region="${k}" aria-pressed="${k===region}">${label}</button>`).join('')}</div>`:'';
  return heading(title('players'))+queryBox('player')+tabs+table(['#',playerText(),tr('기록 수','記録数')],subset.map((p,i)=>{
    if(last!==p.count){last=p.count;rank=i+1;}return row(rank,anchor('player',p.key,valueLabel(p.name)),p.count);
  }));
}
function playerDetail(key){
  const p=players.find(x=>x.key===key);if(!p)return none();
  const posts=[...p.posts].sort((a,b)=>(Number.isFinite(dateValue(b))?dateValue(b):0)-(Number.isFinite(dateValue(a))?dateValue(a):0));
  return back('players','',title('players'))+heading(valueLabel(p.name))+`<p>${tr('전체 순위','総合順位')} #${p.rank} · ${tr('기록','記録')} ${p.count}</p>`+
    table([stageText(),countText(),dateText(),tr('링크','リンク')],posts.map(r=>row(stageLink(r),esc(r.slots),esc(valueLabel(r.date)),postLink(r.url))));
}
function render(){
  const [v='',key='',star='']=location.hash.slice(2).split('/').map(s=>{try{return decodeURIComponent(s);}catch{return '';}});
  const active=({stage:'',category:'',map:'',unit:'units',catalog:'units',player:'players',translations:''})[v]??v;
  const brand=tr('기캐플 공략 기록','無課金攻略記録');
  document.documentElement.lang=lang==='kr'?'ko':'ja';document.title=brand;$('brand').textContent=brand;
  $('sync').textContent=syncLabel();
  $('language-toggle').dataset.active=lang==='jp'?'second':'first';
  for(const l of ['kr','jp']) $(l).setAttribute('aria-pressed',l===lang);
  $('nav').innerHTML=navItems().map(([view,name])=>`<a href="${href(view)}" aria-current="${active===view?'page':'false'}" aria-label="${esc(name)}">${esc(navLabel(view,name))}</a>`).join('');
  const pages={'':home,category:()=>categoryPage(key),map:()=>mapPage(key),stage:()=>stagePage(key,star),decks:rankPage,
    units:unitPage,catalog:unitPage,unit:()=>unitDetail(key),players:playerPage,player:()=>playerDetail(key)};
  $('app').innerHTML=loaded?(Object.hasOwn(pages,v)?pages[v]:home)():loadError?tr('기록을 불러오지 못했습니다.','記録を読み込めませんでした。'):tr('기록을 불러오는 중…','読み込み中…');
  applyTheme();
}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
  const choice=localStorage.getItem('siteTheme');
  const theme=['light','dark'].includes(choice)?choice:systemTheme.matches?'dark':'light';
  document.documentElement.dataset.theme=theme;
  $('theme-toggle').dataset.active=theme==='dark'?'second':'first';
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
for(const l of ['kr','jp']) $(l).onclick=()=>{
  if(lang===l)return;
  lang=l;if(l==='jp')region='all';
  localStorage.setItem('lang',l);transitionPage();
};
for(const id of ['light','dark']) $(id).onclick=()=>{
  localStorage.setItem('siteTheme',id);applyTheme();
};
$('app').addEventListener('input',e=>{if(e.target.dataset.query)search(e.target);});
$('app').addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  if(lang==='kr'&&button.dataset.region){region=button.dataset.region;transitionPage();}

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

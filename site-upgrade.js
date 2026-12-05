/* v0.6 JDB name-overlay upgrade. Source rows and per-unit counts are unchanged. */
(function(){
'use strict';
const L={
  kr:{catalog:'유닛 도감',combos:'냥콤보',quality:'데이터 검증',translations:'번역 현황',korea:'한국 플레이어',all:'전체 플레이어',map:'맵',stage:'스테이지',rank:'순위',updated:'데이터 갱신',theme:'테마',refresh:'새로고침',sourceOnly:'원본 시트 표기',catInfo:'원본 시트에서 등장한 유닛만 표시합니다. 게임 내 능력치는 원본에 없어 제공하지 않습니다.',comboInfo:'확인된 냥콤보 일부의 이름과 효과만 수록했습니다. 구성 유닛 및 전체 목록은 출처에서 확인하세요.',localeInfo:'번역되지 않은 항목은 추측하지 않고 일본어 원문으로 표시합니다.',missing:'누락',auditInfo:'시트에 수록된 데이터의 구조 및 누락 현황입니다. 게시물 링크가 없더라도 원본에는 기록이 존재할 수 있습니다.',export:'누락 번역 CSV 저장',records:'기록',used:'사용 횟수',external:'냥코DB 전체 도감 보기',comboExternal:'냥코DB 전체 냥콤보 보기',onlyKr:'현재 한국 플레이어 명단 기준(전체 한국 유저를 보장하지 않음)',filtered:'개',details:'효과',scope:'시트 기반 도감',source:'원본 표기',refreshNotice:'새로고침하여 최신 스냅샷 확인'},
  jp:{catalog:'キャラ図鑑',combos:'にゃんコンボ',quality:'データ検証',translations:'翻訳状況',korea:'韓国プレイヤー',all:'全プレイヤー',map:'マップ',stage:'ステージ',rank:'順位',updated:'データ更新',theme:'テーマ',refresh:'再読込',sourceOnly:'元シートの表記',catInfo:'元シートにあるキャラのみ表示。ゲーム内ステータスは未掲載です。',comboInfo:'確認できた一部のコンボ名と効果を掲載。必要キャラと全件は出典を参照。',localeInfo:'未翻訳は推測せず日本語を表示します。',missing:'不足',auditInfo:'掲載データの形式と欠損状況。リンク不在でも元記録は存在し得ます。',export:'未翻訳CSV保存',records:'記録',used:'使用回数',external:'にゃんこDB キャラ一覧',comboExternal:'にゃんこDB コンボ一覧',onlyKr:'現在の韓国プレイヤーリストに基づく',filtered:'件',details:'効果',scope:'シート掲載キャラ',source:'元の表記',refreshNotice:'再読み込みで最新データ取得'},
  en:{catalog:'Unit catalog',combos:'Cat combos',quality:'Data audit',translations:'Translations',korea:'Korean players',all:'All players',map:'Map',stage:'Stage',rank:'Rank',updated:'Data updated',theme:'Theme',refresh:'Refresh',sourceOnly:'Sheet entry',catInfo:'Only units listed in the source sheet are shown. Game stats are not available in the sheet.',comboInfo:'A verified subset of combo names and effects. See the source for required units and the full catalog.',localeInfo:'Untranslated entries fall back to original Japanese; no guesses.',missing:'Missing',auditInfo:'Structural checks and missing fields in the spreadsheet snapshot. Missing post links do not necessarily mean missing records.',export:'Download missing-translations CSV',records:'Records',used:'Appearances',external:'Full unit database',comboExternal:'Full cat-combo database',onlyKr:'Based on a manually maintained Korean-player list',filtered:'items',details:'Effect',scope:'Sheet-based unit catalog',source:'Source spelling',refreshNotice:'Reload for latest snapshot'}
};
// JDB supplies Traditional Chinese as the fourth localization.
labels.tw={title:'無課金攻略紀錄',sub:'關卡・隊伍・貓咪・玩家紀錄',search:'搜尋關卡（中文・日文・韓文・英文）',rules:'紀錄規則',rule:'不收錄作弊與 BCU 關卡。只顯示原始表格的紀錄。',cats:'關卡分類',deck:'關卡出戰格數排行',units:'常用貓咪',players:'玩家',stage:'關卡',count:'格數',date:'紀錄日期',link:'查看投稿',none:'沒有紀錄',back:'← 返回首頁',unit:'貓咪',uses:'使用次數',all:'全部',forms:'各單位',combined:'',player:'玩家',record:'紀錄',searchResult:'搜尋結果',notice:'資料尚未連線。請設定 config.js。',loading:'正在讀取紀錄…',error:'讀取失敗，請檢查部署設定。',details:'詳細紀錄',source:'原始表格',unknown:'未知'};
names.tw={'旧レ':'傳說故事','真レ':'真傳說故事','零レ':'傳說故事零','塔':'貓咪塔','降臨':'降臨關卡','強襲':'強襲關卡','超獣':'超獸關卡','開眼':'開眼關卡','コラボ':'合作關卡','他':'其他'};
L.tw={catalog:'貓咪圖鑑',combos:'貓咪聯組',quality:'資料檢查',translations:'翻譯狀態',korea:'韓國玩家',all:'所有玩家',map:'地圖',stage:'關卡',rank:'排名',updated:'資料更新',theme:'主題',refresh:'重新整理',sourceOnly:'原始表格名稱',catInfo:'僅列出原始表格中的貓咪。',comboInfo:'僅列出已查證的部分聯組名稱與效果。',localeInfo:'未翻譯項目保留日文原文。',missing:'缺漏',auditInfo:'原始表格資料完整性檢查。',export:'匯出缺漏 CSV',records:'紀錄',used:'使用次數',external:'查看完整資料庫',comboExternal:'查看完整聯組資料庫',onlyKr:'依現有韓國玩家名單',filtered:'項',details:'效果',scope:'表格內貓咪',source:'原始名稱',refreshNotice:'重新整理以取得最新資料'};
const lb=k=>(L[lang]||L.kr)[k]||k;
const comboSource='https://battlecats-db.com/unit/index_combo.html';
const unitSource='https://battlecats-db.com/unit/';
const combos=[
 ['ホゲー','お城体力 +20%'],['みかんとリンゴ','お城体力 +20%'],
 ['パタパタ','にゃんこ砲チャージ −150F'],['コイの滝登り','にゃんこ砲チャージ −300F'],
 ['暴風一家','キャラ体力 +20%'],['ザ・ニンジャ','キャラ移動速度 +15%'],
 ['モモパワー','キャラ移動速度 +30%'],['グリーンパワー','生産コスト −20%'],
 ['にゃんこ軍団','働きネコ初期レベル +1'],['ロングネック','働きネコ初期レベル +2'],
 ['進撃の狂乱ネコ','初期所持金 +1000'],['銀幕のスター','敵撃破時のお金 +10%'],
 ['ダブルタイフーン','超ダメージ効果 +10%'],['薄着コーデ','超ダメージ効果 +20%']
];
// Combo names are kept in Japanese until their localized proper names can be verified.
// These effect strings are descriptive translations, not claimed official game labels.
const comboEffects={
  'お城体力 +20%':{kr:'냥코 성 체력 +20%',en:'Cat Base HP +20%',tw:'貓咪城體力 +20%'},
  'にゃんこ砲チャージ −150F':{kr:'냥코 대포 충전 시간 −150F',en:'Cat Cannon charge time −150F',tw:'貓咪砲充能時間 −150F'},
  'にゃんこ砲チャージ −300F':{kr:'냥코 대포 충전 시간 −300F',en:'Cat Cannon charge time −300F',tw:'貓咪砲充能時間 −300F'},
  'キャラ体力 +20%':{kr:'유닛 체력 +20%',en:'Unit HP +20%',tw:'貓咪體力 +20%'},
  'キャラ移動速度 +15%':{kr:'유닛 이동속도 +15%',en:'Unit speed +15%',tw:'貓咪移動速度 +15%'},
  'キャラ移動速度 +30%':{kr:'유닛 이동속도 +30%',en:'Unit speed +30%',tw:'貓咪移動速度 +30%'},
  '生産コスト −20%':{kr:'생산 코스트 −20%',en:'Production cost −20%',tw:'生產成本 −20%'},
  '働きネコ初期レベル +1':{kr:'일고양이 초기 레벨 +1',en:'Starting Worker Cat level +1',tw:'工作狂貓初始等級 +1'},
  '働きネコ初期レベル +2':{kr:'일고양이 초기 레벨 +2',en:'Starting Worker Cat level +2',tw:'工作狂貓初始等級 +2'},
  '初期所持金 +1000':{kr:'초기 소지금 +1000',en:'Starting money +1000',tw:'初始持有金 +1000'},
  '敵撃破時のお金 +10%':{kr:'적 처치 시 획득 금액 +10%',en:'Money from defeated enemies +10%',tw:'打倒敵人獲得金錢 +10%'},
  '超ダメージ効果 +10%':{kr:'초데미지 효과 +10%',en:'Massive Damage effect +10%',tw:'超大傷害效果 +10%'},
  '超ダメージ効果 +20%':{kr:'초데미지 효과 +20%',en:'Massive Damage effect +20%',tw:'超大傷害效果 +20%'}
};
function comboEffect(v){return comboEffects[v]?.[lang]||v;}
let translationData={maps:{},stages:{},units:{}};
let curatedTranslations={maps:{},stages:{},units:{}};
let jdbTranslations={maps:{},stages:{},units:{}};
const sourceNames=new WeakMap();
const manualReview=window.NogachaManualReview||{};
const manualNames=manualReview.translations||{};
const isExcluded=(kind,key)=>(manualReview.excluded?.[kind]||[]).includes(key);
function splitUnitCells(){for(const r of records)r.units=(r.units||[]).flatMap(x=>String(x).split(/[,，]/).map(s=>s.trim()).filter(Boolean));}
function mergeTranslationOverlays(){
 for(const part of ['maps','stages','units']){
  const curated=curatedTranslations[part]||{},jdb=jdbTranslations[part]||{};
  const manual=manualNames[part]||{},result={};
  for(const key of new Set([...Object.keys(curated),...Object.keys(jdb),...Object.keys(manual)]))
    result[key]={...(curated[key]||{}),...(jdb[key]||{}),...(manual[key]||{})};
  translationData[part]=result;
 }
}

try{const footer=document.querySelector('.footer');if(footer&&!footer.querySelector('[data-jdb-credit]')){const credit=document.createElement('span');credit.dataset.jdbCredit='1';credit.innerHTML=' · <a href="https://github.com/JarJarBlink/JDB" target="_blank" rel="noopener noreferrer">JDB 4-language names</a>';footer.appendChild(credit);}}catch(_){}
let jdbReport=null, jdbReview=null, translationReviewLanguage='kr';
window.nogachaApplyJDBTranslations=function(data,report,review){
  if(!data||!data.maps||!data.stages||!data.units)return;
  // Always refresh latest JDB data, then apply manually checked names last.
  jdbTranslations=data;
  mergeTranslationOverlays();
  jdbReport=report?.manualVersion===manualReview.version?report:null;
  jdbReview=review?{...review}:null;
  if(jdbReview){
    const key=(k,r)=>k==='maps'?r.map:k==='units'?r.unit:r.category+'|'+r.map+'|'+r.stage;
    for(const k of ['maps','stages','units'])jdbReview[k]=(review[k]||[]).filter(r=>!isExcluded(k,key(k,r))&&!manualNames[k]?.[key(k,r)]&&!(k==='units'&&r.unit===manualReview.compound));
    jdbReview.aliasReview=(review.aliasReview||[]).filter(r=>!isExcluded('units',r.unit)&&!manualNames.units?.[r.unit]&&r.unit!==manualReview.compound);
    jdbReview.localeGaps=(review.localeGaps||[]).map(r=>{const k=r.kind+'s',id=r.kind==='stage'?r.category+'|'+r.map+'|'+r.name:r.name;return {...r,missing:r.missing.filter(c=>!manualNames[k]?.[id]?.[c]),excluded:isExcluded(k,id)};}).filter(r=>!r.excluded&&r.missing.length&&r.name!==manualReview.compound);
  }
  translateSnapshot();render();
};

let playerRegion='all';
let themeChoice=localStorage.getItem('siteTheme')||'auto';
const valid=()=>records.filter(r=>!(Number(r.slots)===11&&r.url==='未出'));
const safeArg=s=>JSON.stringify(String(s)).replace(/"/g,'&quot;');
function locMap(r){const jp=r?.map||'';const tr={...translationData.maps?.[jp],...translationData.maps?.[r.category+'|'+jp],...manualNames.maps?.[jp]};return (lang!=='jp'&&tr?.[lang])||jp;}
function locUnit(u){const tr=translationData.units?.[u];return (lang!=='jp'&&tr?.[lang])||u;}
function translateSnapshot(){
 for(const r of records){
  if(!sourceNames.has(r))sourceNames.set(r,{...(r.names||{jp:r.stage})});
  const source=sourceNames.get(r);
  r.names={...source};
  const key=r.category+'|'+r.map+'|'+r.stage;
  const translated=translationData.stages?.[key]||{};
  for(const language of ['kr','en','tw'])if((!source[language]||manualNames.stages?.[key]?.[language])&&translated[language])r.names[language]=translated[language];
 }
}
const oldReceive=window.receiveSheetData;
window.receiveSheetData=function(payload){const result=oldReceive(payload);if(ready){translateSnapshot();render();}return result;};
const oldHome=home;
home=function(){return oldHome()+`<section class="feature-grid"><button class="card nav-card" onclick="navigate('catalog')"><strong>${esc(lb('catalog'))}</strong><span>${esc(lb('scope'))}</span></button><button class="card nav-card" onclick="navigate('combos')"><strong>${esc(lb('combos'))}</strong><span>${combos.length} ${esc(lb('filtered'))}</span></button><button class="card nav-card" onclick="navigate('translations')"><strong>${esc(lb('translations'))}</strong><span>${esc(lb('missing'))}</span></button><button class="card nav-card" onclick="navigate('quality')"><strong>${esc(lb('quality'))}</strong><span>${esc(lb('updated'))}</span></button></section>`;};
// The sheet lacks reliably marked evolution forms; report exactly the strings it contains.
unitCounts=function(){const m=new Map();for(const r of valid())for(const u of new Set(r.units.filter(x=>x&&!/^(推定|不明|Not Found)$/i.test(x))))m.set(u,(m.get(u)||0)+1);return [...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));};
function unitCatalogPage(){const arr=unitCounts();return `${btn(t('back'),'navigate()')}<h1>${esc(lb('catalog'))}</h1><p class="muted">${esc(lb('catInfo'))}</p><div class="links external-row">${link(unitSource,lb('external'))}</div><input class="search compact-search" type="search" placeholder="${esc({kr:'유닛 이름 검색',jp:'キャラ名で検索',en:'Search unit names',tw:'搜尋貓咪名稱'}[lang])}" oninput="filterUnitCatalog(this.value)"><p class="muted small">${arr.length} ${esc(lb('filtered'))}</p><div class="tablebox"><table><thead><tr><th>#</th><th>${esc(lb('catalog'))}</th><th>${esc(lb('used'))}</th></tr></thead><tbody id="unit-table-body">${arr.map(([u,n],i)=>`<tr data-search="${esc([u,...Object.values(translationData.units?.[u]||{})].join(' ').toLowerCase())}"><td>${i+1}</td><td><a class="link" onclick="navigate('unit',${safeArg(u)})">${esc(locUnit(u))}</a>${locUnit(u)!==u?`<div class="muted small">${esc(u)}</div>`:''}</td><td>${n}</td></tr>`).join('')}</tbody></table></div>`;}
window.filterUnitCatalog=function(q){document.querySelectorAll('#unit-table-body tr').forEach(row=>{row.hidden=!row.dataset.search.includes(String(q).trim().toLowerCase());});};
unitPage=unitCatalogPage;
unitDetail=function(u){const matched=valid().filter(r=>r.units.includes(u));const byCat=new Map();for(const r of matched)byCat.set(r.category,(byCat.get(r.category)||0)+1);const unique=new Map();for(const r of matched){const key=r.category+'|'+r.map+'|'+r.stage+'|'+r.crown;if(!unique.has(key))unique.set(key,{...r,key});}return `${btn(t('back'),"navigate('catalog'")}<h1>${esc(locUnit(u))}</h1><p class="muted">${esc(lb('sourceOnly'))}: ${esc(u)} · ${esc(lb('used'))}: ${matched.length} · ${esc(lb('stage'))}: ${unique.size}</p><div class="links stat-pills">${[...byCat].map(([c,n])=>`<span class="pill">${esc(names[lang][c]||c)} ${n}</span>`).join('')}</div><p class="notice">${esc(lb('catInfo'))} ${link(unitSource,lb('external'))}</p>${table([t('stage'),lb('map'),t('count'),t('player')],[...unique.values()].map(r=>`<tr><td><a class="link" onclick="navigate('stage',${safeArg(r.key)})">${esc(displayStage(r))}</a></td><td>${esc(locMap(r))}</td><td>${esc(r.slots)}</td><td>${esc(r.player)}</td></tr>`))}`;};
categoryPage=function(c){const rows=stageRows(c);return `${btn(t('back'),'navigate()')}<h1>${esc(names[lang][c]||c)}</h1>${table([lb('map'),t('stage'),t('count'),t('player')],rows.map(r=>`<tr><td>${esc(locMap(r))}</td><td><a class="link" onclick="navigate('stage',${safeArg(r.key)})">${esc(displayStage(r))}</a></td><td>${Number(r.slots)===11&&r.url==='未出'?'—':esc(r.slots)}</td><td>${esc(r.player||'—')}</td></tr>`))}`;};
stagePage=function(key){const s=findRecord(key);if(!s)return `${btn(t('back'),'navigate()')}<p>${t('none')}</p>`;const rs=valid().filter(r=>r.category+'|'+r.map+'|'+r.stage+'|'+r.crown===key);const localized=locMap(s);return `${btn(t('back'),'navigate()')}<h1>${esc(displayStage(s))} ${favButton(key)}</h1><p class="muted">${esc(names[lang][s.category])} / ${esc(localized)} ${localized!==s.map?`<span class="small">(${esc(s.map)})</span>`:''}</p><section class="card"><h3>${esc(t('details'))}</h3>${table([t('count'),t('unit'),t('player'),t('date'),t('link')],rs.map(r=>`<tr><td>${esc(r.slots)}</td><td>${r.units.map(x=>`<a class="link" onclick="navigate('unit',${safeArg(x)})">${esc(locUnit(x))}</a>`).join(', ')||'—'}</td><td><a class="link" onclick="navigate('player',${safeArg(playerKey(r.player))})">${esc(r.player||'—')}</a></td><td>${esc(r.date||'—')}</td><td>${link(r.url,t('link'))}</td></tr>`))}</section>`;};
bindSearch=function(){const el=$('search');if(!el)return;el.addEventListener('input',()=>{searchTerm=el.value;const q=searchTerm.trim().toLowerCase();$('suggestions').innerHTML=q?getStages().filter(r=>[r.stage,r.map,locMap(r),...Object.values(r.names||{})].some(x=>String(x||'').toLowerCase().includes(q))).slice(0,30).map(r=>`<button onclick="navigate('stage',${safeArg(r.key)})">${esc(displayStage(r))}<span class="muted"> · ${esc(locMap(r))}</span></button>`).join(''):'';});if(searchTerm)el.dispatchEvent(new Event('input'));};
window.setPlayerRegion=function(next){playerRegion=next;render();};
playerPage=function(){const {result,unknown}=playerRanking();const shown=playerRegion==='kr'?result.filter(p=>KOREAN_PLAYERS.has(p.key)):result;let prev=null,rank=0;const ranked=shown.map((p,i)=>{if(playerRegion==='kr'&&p.count!==prev){rank=i+1;prev=p.count;}return {...p,displayRank:playerRegion==='kr'?rank:p.rank};});const tabs=`<div class="tabs"><button class="${playerRegion==='all'?'active':''}" onclick="setPlayerRegion('all')">${esc(lb('all'))}</button><button class="${playerRegion==='kr'?'active':''}" onclick="setPlayerRegion('kr')">${esc(lb('korea'))}</button></div>`;return `${btn(t('back'),'navigate()')}<h1>${esc(t('players'))}</h1>${tabs}<p class="muted small">${esc(playerRegion==='kr'?lb('onlyKr'):'기존 Nogachasheet 순위 규칙 / same rules')} · ${esc(lb('missing'))}: ${unknown}</p>${table([lb('rank'),t('player'),t('record')],ranked.map(p=>`<tr><td>${p.displayRank}</td><td><a class="link" onclick="navigate('player',${safeArg(p.key)})">${esc(p.name)}</a>${KOREAN_PLAYERS.has(p.key)?' <span class="pill small">KR</span>':''}<div class="muted small">${Object.entries(p.cats).sort((a,b)=>b[1]-a[1]).map(([c,n])=>esc(names[lang][c]||c)+' '+n).join(' · ')}</div></td><td>${p.count}</td></tr>`))}`;};
const oldPlayerDetail=playerDetail;
playerDetail=function(key){return oldPlayerDetail(playerKey(key));};
function comboPage(){return `${btn(t('back'),'navigate()')}<h1>${esc(lb('combos'))}</h1><p class="notice">${esc(lb('comboInfo'))} ${link(comboSource,lb('comboExternal'))}</p><input class="search compact-search" type="search" oninput="filterComboCatalog(this.value)" placeholder="${esc(t('search'))}"><p class="muted small">${combos.length} ${esc(lb('filtered'))}</p><div class="tablebox"><table><thead><tr><th>${esc(lb('combos'))}</th><th>${esc(lb('details'))}</th></tr></thead><tbody id="combo-table-body">${combos.map(([n,effect])=>`<tr data-search="${esc((n+' '+effect+' '+comboEffect(effect)).toLowerCase())}"><td>${esc(n)}</td><td>${esc(comboEffect(effect))}</td></tr>`).join('')}</tbody></table></div>`;}
window.filterComboCatalog=function(q){document.querySelectorAll('#combo-table-body tr').forEach(row=>row.hidden=!row.dataset.search.includes(String(q).trim().toLowerCase()));};
function metrics(){const v=valid();const maps=[...new Set(records.map(r=>r.map))];return {all:records.length,valid:v.length,placeholders:records.length-v.length,unique:getStages().length,maps:maps.length,missingMap:maps.filter(m=>!isExcluded("maps",m)&&!translationData.maps?.[m]?.kr).length,missingKr:v.filter(r=>!isExcluded("stages",[r.category,r.map,r.stage].join("|"))&&!r.names?.kr).length,missingEn:v.filter(r=>!isExcluded("stages",[r.category,r.map,r.stage].join("|"))&&!r.names?.en).length,missingLink:v.filter(r=>!/^https?:\/\/[^ ]+/.test(r.url||'')).length,unknown:v.filter(r=>!r.player||playerKey(r.player)==='__unknown__').length,invalid:v.filter(r=>!Number.isInteger(Number(r.slots))||Number(r.slots)<1||Number(r.slots)>11).length,duplicate:records.length-new Set(records.map(r=>r.id)).size};}
function metricsTable(){const m=metrics();const rows=[['전체 행 / Total rows',m.all],['유효 기록 / Valid records',m.valid],['미기록 자리표시자 / Placeholders',m.placeholders],['고유 스테이지+관 / Unique stage/crown',m.unique],['KR 스테이지명 누락',m.missingKr],['EN 스테이지명 누락',m.missingEn],['KR 맵명 누락',m.missingMap+' / '+m.maps],['게시물 링크 없음',m.missingLink],['불명 플레이어',m.unknown],['비정상 슬롯',m.invalid],['중복 기록 ID',m.duplicate]];return table(['Metric','Value'],rows.map(([n,v])=>`<tr><td>${esc(n)}</td><td>${esc(v)}</td></tr>`));}
function qualityPage(){return `${btn(t('back'),'navigate()')}<h1>${esc(lb('quality'))}</h1><p class="notice">${esc(lb('auditInfo'))}</p><p class="muted">${esc(lb('updated'))}: ${esc(updated||'—')}</p>${metricsTable()}`;}
function translationCoverage(){
 const v=valid(),unique=new Map(v.map(r=>[r.category+'|'+r.map+'|'+r.stage,r]));
 const mapNames=[...new Set(records.map(r=>r.map))],unitNames=unitCounts().map(([u])=>u);
 const out={totals:{maps:mapNames.length,stages:unique.size,rows:v.length,units:unitNames.length},languages:{}};
 for(const language of ['kr','en','tw']){
  out.languages[language]={
   maps:mapNames.filter(name=>translationData.maps?.[name]?.[language]).length,
   stages:[...unique].filter(([key,r])=>r.names?.[language]||translationData.stages?.[key]?.[language]).length,
   rows:v.filter(r=>r.names?.[language]||translationData.stages?.[r.category+'|'+r.map+'|'+r.stage]?.[language]).length,
   units:unitNames.filter(name=>translationData.units?.[name]?.[language]).length
  };
 }
 return out;
}
function reviewRows(language){
 const mapNames=[...new Set(records.map(r=>r.map))];
 const v=valid(),stageNames=new Map(v.map(r=>[r.category+'|'+r.map+'|'+r.stage,r]));
 const result=[];
 for(const map of mapNames)if(!isExcluded("maps",map)&&!translationData.maps?.[map]?.[language])
   result.push({kind:'map',category:'',map,source:map});
 for(const [key,r] of stageNames)if(!isExcluded("stages",key)&&!r.names?.[language]&&!translationData.stages?.[key]?.[language])
   result.push({kind:'stage',category:r.category,map:r.map,source:r.stage});
 for(const [u] of unitCounts())if(!isExcluded("units",u)&&!translationData.units?.[u]?.[language])
   result.push({kind:'unit',category:'',map:'',source:u});
 return result;
}
const pct=(a,b)=>b?`${(100*a/b).toFixed(1)}%`:'—';
function coverageTable(){
 const {totals,languages}=translationCoverage();
 const kindLabels={maps:lb('map'),stages:lb('stage'),units:lb('catalog'),rows:lb('records')};
 const title=lb('translations');
 return `<div class="tablebox"><table class="translation-coverage"><thead><tr><th>${esc(title)}</th><th>${esc(lb('source'))}</th><th>한국어</th><th>English</th><th>繁體中文</th></tr></thead><tbody>
   ${['maps','stages','units','rows'].map(k=>`<tr><td>${esc(kindLabels[k])}${k==='rows'?' · rows':''}</td><td>${totals[k]}</td>${['kr','en','tw'].map(cc=>`<td><strong>${languages[cc][k]}</strong> / ${totals[k]}<div class="muted small">${pct(languages[cc][k],totals[k])}</div></td>`).join('')}</tr>`).join('')}
   </tbody></table></div>`;
}
window.setTranslationReviewLanguage=function(code){translationReviewLanguage=['kr','en','tw'].includes(code)?code:'kr';render();};
window.filterTranslationReview=function(q){const query=String(q||'').trim().normalize('NFKC').toLowerCase();document.querySelectorAll('#translation-review-rows tr').forEach(r=>r.hidden=!r.dataset.search.includes(query));};
function translationReviewPanel(){
 const rows=reviewRows(translationReviewLanguage),languages={kr:'한국어',en:'English',tw:'繁體中文'};
 const byKind={map:0,stage:0,unit:0};rows.forEach(r=>byKind[r.kind]++);
 const limited=rows.slice(0,1500);
 return `<h2>${esc(lb('missing'))} (${rows.length})</h2><div class="tabs">
  ${Object.entries(languages).map(([cc,title])=>`<button class="${cc===translationReviewLanguage?'active':''}" onclick="setTranslationReviewLanguage('${cc}')">${title}</button>`).join('')}
  </div><p class="muted small">${esc(lb('map'))} ${byKind.map} · ${esc(lb('stage'))} ${byKind.stage} · ${esc(lb('catalog'))} ${byKind.unit}</p>
  <input type="search" class="search compact-search" oninput="filterTranslationReview(this.value)" placeholder="${esc(t('search'))}">
  <div class="tablebox review-tablebox"><table><thead><tr><th>${esc(lb('scope'))}</th><th>${esc(t('cats'))}</th><th>${esc(lb('map'))}</th><th>${esc(lb('source'))}</th></tr></thead><tbody id="translation-review-rows">
  ${limited.map(r=>`<tr data-search="${esc((r.kind+' '+r.category+' '+r.map+' '+r.source).normalize('NFKC').toLowerCase())}"><td>${esc(r.kind)}</td><td>${esc(names[lang]?.[r.category]||r.category)}</td><td>${esc(r.map)}</td><td>${esc(r.source)}</td></tr>`).join('')}</tbody></table></div>`;
}
function translationsPage(){
 const generated=!!jdbReport;
 const status=generated?
  `JDB ${esc(jdbReport.generatedUtc||jdbReport.dataTime||'')} · ${esc(jdbReport.mapsMatched||0)} maps / ${esc(jdbReport.stagesMatched||0)} stages / ${esc(jdbReport.unitsMatched||0)} units`:
  (lang==='kr'?'JDB 번역 데이터가 아직 적용되지 않았습니다. GitHub Actions 번역 생성을 실행하세요.':'JDB overlay has not been applied. Run the translation workflow.');
 return `${btn(t('back'),'navigate()')}<h1>${esc(lb('translations'))}</h1><p class="notice">${esc(lb('localeInfo'))}</p>
   <p class="notice">${status}</p>${coverageTable()}
   <div class="links external-row"><button onclick="downloadMissingTranslationCsv()">${esc(lb('export'))}</button>
   ${jdbReview?`<button onclick="downloadJDBReviewCsv()">${esc(lb('missing'))} · JDB CSV</button>`:''}
   ${link('https://jarjarblink.github.io/JDB/index.html','JDB')}</div>${translationReviewPanel()}`;
}
window.downloadJDBReviewCsv=function(){
 const lines=[['type','category','map','stage_or_unit','reason','candidates']];
 for(const x of (jdbReview?.maps||[]))lines.push(['map','',x.map,'',x.reason,JSON.stringify(x.candidates||[])]);
 for(const x of (jdbReview?.stages||[]))lines.push(['stage',x.category,x.map,x.stage,x.reason,JSON.stringify(x.candidates||[])]);
 for(const x of (jdbReview?.units||[]))lines.push(['unit','','',x.unit,x.reason,JSON.stringify(x.candidates||[])]);
 for(const x of (jdbReview?.localeGaps||[]))lines.push(['localeGap',x.category||'',x.map||'',x.name||'',(x.missing||[]).join('/'),'']);
 for(const x of (jdbReview?.aliasReview||[]))lines.push(['aliasReview','','',x.unit,x.reason,'']);
 const csv='\ufeff'+lines.map(v=>v.map(x=>'"'+String(x||'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='nogacha-jdb-review.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.downloadMissingTranslationCsv=function(){
 const rows=[['type','category','map_jp','name_jp','missing_language']];
 for(const language of ['kr','en','tw'])for(const r of reviewRows(language))rows.push([r.kind,r.category,r.map,r.source,language]);
 const csv='\ufeff'+rows.map(row=>row.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='nogacha-untranslated-all-languages.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function applyTheme(){const theme=themeChoice==='auto'?(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):themeChoice;document.documentElement.dataset.theme=theme;const b=$('theme-toggle');if(b)b.textContent=lb('theme')+' · '+themeChoice;}
window.cycleSiteTheme=function(){themeChoice=({auto:'light',light:'dark',dark:'auto'})[themeChoice]||'auto';localStorage.setItem('siteTheme',themeChoice);applyTheme();};
function ensureToolbar(){if(lang==='tw')document.documentElement.lang='zh-Hant';$('brand').textContent=t('title');if(!$('tw')){const tw=document.createElement('button');tw.id='tw';tw.type='button';tw.textContent='繁';tw.onclick=()=>setLang('tw');document.querySelector('.controls').appendChild(tw);} $('tw').classList.toggle('active',lang==='tw');if(!$('theme-toggle')){const controls=document.querySelector('.controls');const theme=document.createElement('button');theme.id='theme-toggle';theme.type='button';theme.onclick=window.cycleSiteTheme;controls.appendChild(theme);const refresh=document.createElement('button');refresh.id='refresh-button';refresh.type='button';refresh.onclick=()=>location.reload();refresh.textContent='↻';controls.appendChild(refresh);}const navItems=[['',lang==='kr'?'홈':lang==='jp'?'トップ':lang==='tw'?'首頁':'Home'],['decks',t('deck')],['players',t('players')],['catalog',lb('catalog')],['combos',lb('combos')],['translations',lb('translations')],['quality',lb('quality')]];let nav=$('top-navigation');if(!nav){nav=document.createElement('nav');nav.id='top-navigation';nav.className='site-nav';$('app').before(nav);}const current=parseRoute()[0]||'';const parent={unit:"catalog",units:"catalog",player:"players",category:"",stage:""}[current]??current;nav.innerHTML=navItems.map(([view,title])=>`<button aria-current="${parent===view?'page':'false'}" class="${parent===view?'active':''}" onclick="navigate('${view}')">${esc(title)}</button>`).join('');$('refresh-button').title=lb('refresh');applyTheme();}
const oldRender=render;
render=function(){if(ready){splitUnitCells();translateSnapshot();}oldRender();if(ready){const view=parseRoute()[0];if(view==='catalog')$('app').innerHTML=unitCatalogPage();if(view==='combos')$('app').innerHTML=comboPage();if(view==='quality')$('app').innerHTML=qualityPage();if(view==='translations')$('app').innerHTML=translationsPage();}ensureToolbar();};
if(window.matchMedia){const mq=window.matchMedia('(prefers-color-scheme: light)');if(mq.addEventListener)mq.addEventListener('change',()=>{if(themeChoice==='auto')applyTheme();});}
mergeTranslationOverlays();
fetch('translations.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('translations unavailable');return r.json();}).then(data=>{if(data&&typeof data==='object'){curatedTranslations=data;mergeTranslationOverlays();translateSnapshot();render();}}).catch(e=>{console.warn('translation overlay unavailable',e);render();});
render();
})();

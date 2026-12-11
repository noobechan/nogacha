const categories=["旧レ","真レ","零レ","塔","降臨","強襲","超獣","開眼","コラボ","他"];
const names={kr:{"旧レ":"레전드 스토리","真レ":"신 레전드 스토리","零レ":"레전드 스토리 제로","塔":"탑 스테이지","降臨":"강림 스테이지","強襲":"강습 스테이지","超獣":"초수 스테이지","開眼":"각성 및 광란","コラボ":"콜라보 스테이지","他":"기타"},jp:{"旧レ":"旧レジェンド","真レ":"真レジェンド","零レ":"零レジェンド","塔":"塔ステージ","降臨":"降臨ステージ","強襲":"強襲ステージ","超獣":"超獣ステージ","開眼":"開眼と狂乱","コラボ":"コラボステージ","他":"その他"}};
const PLAYER_ALIASES={"brack rabbit":"black rabbit","black rabbit":"black rabbit","被神眷顾的小初":"被神眷顧的小初"};
const PLAYER_DISPLAY={"black rabbit":"Black Rabbit","sour":"기플","hmmm":"Hmmm"};
const KOREAN_PLAYERS=new Set(["퓨츄","싱싱한뉴비","black rabbit","ノノ","sour","푸하하","hmmm","윾띵","프츠","light","인사","포적"]);
function playerKey(raw){
 const value=String(raw??"").trim();
 if(!value)return "";
 if(/^noname(?:\b|[\d._-])/i.test(value)||/^deleted\d*$/i.test(value)||value==="不明")return "__unknown__";
 const key=value.toLocaleLowerCase("en-US");
 return PLAYER_ALIASES[key]||PLAYER_ALIASES[value]||key;
}
function playerRanking(){
 const m=new Map();let unknown=0;
 // 원본 순위 사이트와 동일하게 시트 플레이어명 열의 비어 있지 않은 셀을 기준으로 계산.
 for(const r of records){
  const key=playerKey(r.player);
  if(key==="__unknown__"){unknown++;continue}
  if(!key)continue;
  if(!m.has(key))m.set(key,{key,name:PLAYER_DISPLAY[key]||r.player,count:0,cats:{},raws:new Set(),posts:[]});
  const p=m.get(key);p.count++;p.cats[r.category]=(p.cats[r.category]||0)+1;p.raws.add(r.player);p.posts.push(r);
 }
 const result=[...m.values()].sort((a,b)=>b.count-a.count||(Number(KOREAN_PLAYERS.has(b.key))-Number(KOREAN_PLAYERS.has(a.key)))||a.name.localeCompare(b.name));
 let lastCount=null,rank=0;
 result.forEach((p,i)=>{if(p.count!==lastCount){rank=i+1;lastCount=p.count}p.rank=rank});
 return {result,unknown};
}
// Keys stay in the sheet language so saved links survive language changes.
const stageKey = r => [r.category,r.map,r.stage].join('|');
const mapKey = r => [r.category,r.map].join('|');
const validRecord = r => !(Number(r.slots) === 11 && r.url === '未出');
const isUnit = u => !['推定','不明','Not Found'].includes(u);
const manual = window.NogachaManualReview;
let records = [], stages = new Map(), maps = new Map(), units = new Map(), players = [];
let curated = {}, jdb = {}, jdbFamilies = {};
let unitRepresentatives=new Map(),unitGroups=new Map();
// Locale-specific labels do not change source keys or ranking counts.
// Two names verified against Japanese JDB unit IDs 724 and 823.
const JP_UNIT_OVERRIDES=Object.freeze({"タマゴ":"ネコタマ号","店長":"ネコ店長＆ネコ店員"});
// User-confirmed Korean spelling corrections; persist across sheet/JDB refreshes.
const KR_LABEL_CORRECTIONS=Object.freeze({"경계Lv.MAX":"경계 Lv.MAX","고양이 거북 카":"고양이 거북카"});
const correctKrLabel=value=>Object.hasOwn(KR_LABEL_CORRECTIONS,value)?KR_LABEL_CORRECTIONS[value]:value;
function translated(kind,key,locale='kr') {
  const label=manual.translations[kind]?.[key]?.[locale] || (kind==='units'&&locale==='ja'&&Object.hasOwn(JP_UNIT_OVERRIDES,key)?JP_UNIT_OVERRIDES[key]:undefined) || jdb[kind]?.[key]?.[locale] || curated[kind]?.[key]?.[locale];
  return locale==='kr'?correctKrLabel(label):label;
}
const JP_STAGE_OVERRIDES=Object.freeze({'他|宇宙編3章ゾンビ|宇宙編3章ゾンビ[フィリバスター]':'フィリバスター ゾンビ襲撃'});
// Display-only spacing; keep sheet keys, translations and saved URLs unchanged.
function formatStageLabel(value) {
  return String(value??'').replace(/(\S)[^\S\r\n]*([\[［][^\]］]*[\]］])(?=\s|[\[［]|$)/gu,'$1 $2');
}
function stageLabel(r) {
  const label=lang === 'jp' ? (JP_STAGE_OVERRIDES[stageKey(r)]||r.stage) : correctKrLabel(manual.translations.stages[stageKey(r)]?.kr ||
    r.names?.kr || translated('stages',stageKey(r)) || r.stage);
  return formatStageLabel(label);
}
function mapLabel(r) {
  return lang === 'jp' ? r.map : manual.translations.maps[r.map]?.kr ||
    translated('maps',mapKey(r)) || translated('maps',r.map) || r.map;
}
function valueLabel(v) {
  return (lang === 'kr' && ({'推定':'추정','不明':'불명'})[v]) || v || '—';
}
// Group only verified identical JDB IDs. Unknown source keys remain separate.
function unitIdentity(u){const id=jdbFamilies[u]?.id;return Number.isInteger(id)&&id>=0?'id:'+id:'raw:'+u}
function canonicalUnit(u){return unitRepresentatives.get(unitIdentity(u))||u}
function unitLabel(u) {
  u=canonicalUnit(u);
  const locale=lang==='jp'?'ja':'kr', family=jdbFamilies[u];
  const fixed=manual.translations.units?.[u]?.[locale];
  const label=fixed || family?.final?.[locale] || family?.final?.ja || translated('units',u,locale) || valueLabel(u);
  return locale==='kr'?correctKrLabel(label):label;
}
function unitAliases(u){
  const canonical=canonicalUnit(u),keys=unitGroups.get(unitIdentity(canonical))||[canonical];
  return [...new Set(keys.flatMap(k=>[k,translated('units',k),translated('units',k,'ja'),...(jdbFamilies[k]?.aliases||[])]).filter(Boolean))];
}
function unitRarity(u){
  const r=jdbFamilies[canonicalUnit(u)]?.rarity;
  const labels=lang==='jp'?['基本','EX','レア','激レア','超激レア','伝説レア']:['기본','EX','레어','슈퍼 레어','울트라 슈퍼 레어','레전드 레어'];
  return Number.isInteger(r)?labels[r]||'':'';
}
function unitDisplayLabel(u){return unitLabel(u);}
function recordUnitKeys(values){return [...new Set(values.map(u=>isUnit(u)?canonicalUnit(u):u))]}
function rebuildUnitIndex(){
  units=new Map();unitRepresentatives=new Map();unitGroups=new Map();
  const active=new Map();
  for(const r of records)if(validRecord(r))for(const u of r.units.filter(isUnit)){
    const identity=unitIdentity(u);if(!active.has(identity))active.set(identity,new Set());active.get(identity).add(u);
  }
  for(const [identity,keys] of active){
    const list=[...keys];
    const priority=u=>Number(Boolean(manual.translations.units?.[u]))*2+Number(Boolean(jdbFamilies[u]?.final?.ja&&translated('units',u,'ja')===jdbFamilies[u].final.ja));
    list.sort((a,b)=>priority(b)-priority(a)||a.localeCompare(b,'ja'));
    unitRepresentatives.set(identity,list[0]);unitGroups.set(identity,list);
  }
  // Keep every previously known sheet alias searchable even when absent in current records.
  for(const u of Object.keys(jdbFamilies)){
    const group=unitGroups.get(unitIdentity(u));if(group&&!group.includes(u))group.push(u);
  }
  for(const r of records)if(validRecord(r)){
    for(const u of new Set(r.units.filter(isUnit).map(canonicalUnit))){
      if(!units.has(u))units.set(u,{count:0,stages:new Set(),stageCrowns:new Map()});
      const entry=units.get(u),key=stageKey(r);entry.count++;entry.stages.add(key);
      if(!entry.stageCrowns.has(key))entry.stageCrowns.set(key,new Set());
      entry.stageCrowns.get(key).add(Number(r.crown)||1);
    }
  }
}
function dateValue(r) {
  const parts = /^(\d{2}|\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(r.date || '');
  return parts ? Date.UTC(parts[1].length===2 ? 2000+Number(parts[1]) : Number(parts[1]),parts[2]-1,parts[3]) : Infinity;
}
function rebuild(rows) {
  records = rows.filter(r=>r?.category && r.stage && Array.isArray(r.units)).map(r=>({...r,
    units:r.units.flatMap(u=>String(u).split(/[,，]/).map(x=>x.trim()).filter(Boolean))}));
  stages=new Map(); maps=new Map(); units=new Map();
  for(const r of records) {
    const id=stageKey(r), map=mapKey(r), crown=Number(r.crown)||1;
    if(!stages.has(id)) {
      stages.set(id,{row:r,crowns:new Map(),best:null});
      if(!maps.has(map)) maps.set(map,[]);
      maps.get(map).push(id);
    }
    const group=stages.get(id);
    if(!group.crowns.has(crown)) group.crowns.set(crown,[]);
    if(!validRecord(r)) continue;
    group.crowns.get(crown).push(r);
    if(!group.best || r.slots>group.best.slots || (r.slots===group.best.slots && dateValue(r)<dateValue(group.best))) group.best=r;
  }
  rebuildUnitIndex();
  players=playerRanking().result;
}
let stageRankSource=null,stageRankCache=[];
function stageRanking() {
  if(stageRankSource===stages)return stageRankCache;
  const entries=[...stages.values()].filter(g=>g.best).sort((a,b)=>b.best.slots-a.best.slots || dateValue(a.best)-dateValue(b.best));
  let rank=0,prev=null;
  const ranked=entries.map((g,i)=>{if(g.best.slots!==prev){rank=i+1;prev=g.best.slots;}return {g,rank};});
  // Already sorted by descending slot count, then date; unknown dates (Infinity) stay last within their own rank.
  stageRankSource=stages;return stageRankCache=ranked;
}

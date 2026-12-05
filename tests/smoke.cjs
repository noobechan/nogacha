/* Minimal JavaScript smoke test; mocks the existing app.js globals and DOM. */
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const elements=new Map();
function node(id=''){
  return {id,innerHTML:'',textContent:'',classList:{toggle(){}},dataset:{},children:[],appendChild(c){this.children.push(c);if(c.id)elements.set(c.id,c)},before(c){if(c.id)elements.set(c.id,c)},remove(){},click(){},title:''};
}
const get=id=>{if(!elements.has(id))elements.set(id,node(id));return elements.get(id)};
const scripts={
  document:{documentElement:{lang:'ko',dataset:{}},body:node('body'),getElementById:get,createElement:()=>node(),querySelector:()=>get('controls'),querySelectorAll:()=>[]},
  location:{hash:'#/',reload(){}},
  localStorage:{getItem:()=>null,setItem(){}},
  matchMedia:()=>({matches:false,addEventListener(){}}),
  URL:{createObjectURL:()=>'',revokeObjectURL(){}}, Blob:class{},
  console,Event:class{},setTimeout:()=>{},
  fetch:async()=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'translations.json'),'utf8'))})
};
scripts.window=scripts;
vm.createContext(scripts);
const base=`
var lang='kr',records=[{id:'a',category:'旧レ',map:'伝説のはじまり',stage:'大地を揺るがす',crown:'1',slots:1,player:'싱싱한뉴비',url:'https://example.com',units:['ネコ'],names:{jp:'大地を揺るがす',kr:'대지를 흔들다'}}],ready=true,updated='2026-11-12';
var searchTerm='';
var KOREAN_PLAYERS=new Set(['싱싱한뉴비']);
var labels={kr:{title:'무과금 공략 기록'},jp:{title:'無課金攻略記録'},en:{title:'No-Gacha Records'}};
var names={kr:{'旧レ':'레전드 스토리'},jp:{'旧レ':'旧レ'},en:{'旧レ':'Stories of Legend'}};
function setLang(x){lang=x;render()}
function t(s){return s}function esc(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
function $(s){return document.getElementById(s)}
function btn(s,fn){return '<button>'+s+'</button>'}function link(u,l){return '<a href="'+u+'">'+l+'</a>'}
function stageName(r){return r.names?.[lang]||r.stage}
function displayStage(r){return stageName(r)+' ★'+r.crown}
function validRecords(){return records.filter(r=>!(r.slots===11&&r.url==='未出'))}
function getStages(){const m=new Map();for(const r of records){const k=r.category+'|'+r.map+'|'+r.stage+'|'+r.crown;if(!m.has(k))m.set(k,{...r,key:k});}return [...m.values()]}
function findRecord(k){return getStages().find(r=>r.key===k)}
function stageRows(c){return getStages().filter(r=>r.category===c)}
function parseRoute(){return [location.hash.slice(2).split('/')[0]||'']}
function navigate(v){location.hash='#/'+v;render()}
function favButton(){return ''}
function playerKey(s){return String(s).toLowerCase()}
function playerRanking(){return {result:[{key:'싱싱한뉴비',name:'싱싱한뉴비',count:1,rank:1,cats:{'旧レ':1}}],unknown:0}}
function table(head,rows){return '<table>'+rows.join('')+'</table>'}
function home(){return '<input id="search"><div id="suggestions"></div>'}
function unitCounts(){return []}
function unitPage(){return ''}
function unitDetail(){return ''}
function categoryPage(){return ''}
function stagePage(){return ''}
function playerPage(){return ''}
function playerDetail(){return 'PLAYER'}
function bindSearch(){}
function render(){document.getElementById('app').innerHTML=home()}
window.receiveSheetData=function(x){records=x.records;ready=true;render()}
`;
vm.runInContext(base,scripts);
vm.runInContext(fs.readFileSync(path.join(root,'manual-review.js'),'utf8'),scripts);
vm.runInContext(fs.readFileSync(path.join(root,'site-upgrade.js'),'utf8'),scripts);
(async()=>{
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(get('app').innerHTML,/유닛 도감/);
 assert.equal(get('top-navigation').children.length,0);
 vm.runInContext("navigate('catalog')",scripts);
 assert.match(get('app').innerHTML,/네코|ネコ/);
 vm.runInContext("navigate('units')",scripts);
 assert.doesNotMatch(get('app').innerHTML,/진화 통합|進化統合|Evolution combined/);
 vm.runInContext("navigate('combos')",scripts);
 assert.match(get('app').innerHTML,/ホゲー/);
 vm.runInContext("navigate('quality')",scripts);
 assert.match(get('app').innerHTML,/중복 기록 ID/);
 vm.runInContext("navigate('translations')",scripts);
 assert.match(get('app').innerHTML,/번역 현황/);
 // New JDB overlay replaces older machine translations but never overwrites original sheet names.
 scripts.records.push({id:'b',category:'旧レ',map:'伝説のはじまり',stage:'test-stage',crown:'1',slots:1,player:'user',url:'https://example.com',units:['ネコ'],names:{jp:'test-stage',kr:'사전번역'}});
 scripts.nogachaApplyJDBTranslations({maps:{},units:{'ネコ':{kr:'테스트고양이'}},stages:{'旧レ|伝説のはじまり|test-stage':{tw:'舊的翻譯',kr:'잘못된 번역'}}},{rows:1},{maps:[],stages:[],units:[]});
 assert.equal(scripts.records[1].names.tw,'舊的翻譯');
 assert.equal(scripts.records[1].names.kr,'사전번역');
 scripts.nogachaApplyJDBTranslations({maps:{},units:{'ネコ':{kr:'새로운고양이'}},stages:{'旧レ|伝説のはじまり|test-stage':{tw:'新譯名'}}},{rows:1},{maps:[],stages:[],units:[]});
 assert.equal(scripts.records[1].names.tw,'新譯名');
 assert.equal(scripts.records[1].names.kr,'사전번역');
 vm.runInContext("setLang('tw')",scripts);
 assert.equal(scripts.document.documentElement.lang,'zh-Hant');
 vm.runInContext("setLang('kr')",scripts);
 assert.equal(scripts.document.documentElement.dataset.theme,'dark');
 scripts.cycleSiteTheme();
 assert.equal(scripts.document.documentElement.dataset.theme,'light');
 const compound=scripts.NogachaManualReview.compound;
 scripts.records.push({id:'manual',category:'他',map:'宇宙編3章ゾンビ',stage:'ビッグバン',crown:'1',slots:7,player:'user',url:'x',units:[compound,'タマゴ'],names:{jp:'ビッグバン',kr:'old'}});
 vm.runInContext('render()',scripts);
 assert.equal(scripts.records[2].names.kr,'빅뱅');
 assert.equal(scripts.records[2].units.length,8);
 assert.equal(scripts.records[2].slots,7);
 vm.runInContext("navigate('catalog')",scripts);
 assert.match(get('app').innerHTML,/고양이 에그호/);
 assert.doesNotMatch(get('app').innerHTML,new RegExp(compound));
 console.log('PASS: no-form unit catalog, 4 languages, overlays refresh without source mutation, data audit, theme');
})().catch(e=>{console.error(e);process.exitCode=1});

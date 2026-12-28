const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
const app=read('app.js'),lab=read('lab.js'),sw=read('sw.js'),html=read('index.html');
for(const f of ['app.js','lab.js','quick-nav.js','sw.js','site-upgrade.js','sheet-source.js','calendar.js','reference.js','directory.js','stage-db.js'])new vm.Script(read(f),{filename:f});
const core=JSON.parse(sw.match(/const CORE=(\[[^\n]+\]);/)[1]);
for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
 const url=m[1];if(/^(?:fonts\/.+\.woff2|[\w.-]+\.(?:css|js|png|webmanifest)(?:\?v=[\w.]+)?)$/.test(url))assert(core.includes(url),url+' missing from SW CORE');
}
assert(lab.includes("if(a==='retry'){refreshData();return}"));
assert(lab.includes("if(k==='about')"));
const snapshot=JSON.parse(read('data.json'));
const cats=['旧レ','真レ','零レ','塔','降臨','強襲','超獣','開眼','コラボ','他'];
const valid=new Function('categories','return '+app.slice(app.indexOf('function validSheetSnapshot('),app.indexOf('async function bootJson(')).trim())(cats);
assert(valid(snapshot));assert(!valid({...snapshot,records:snapshot.records.slice(0,1)}));
assert(!valid({...snapshot,records:[...snapshot.records,snapshot.records[0]]}));
assert(!valid({...snapshot,records:[{...snapshot.records[0],slots:11,url:'https://example.com'},...snapshot.records.slice(1)]}));
assert(!valid({...snapshot,updated:'invalid'}));
console.log('PASS: release syntax, cache resource parity, refresh wiring, localized about route, snapshot validation');

(async()=>{
 const fake={ok:true,json:async()=>snapshot,clone(){return this}};
 let cached=null,mode='online',requests=[];
 const cacheFallbacks=new Set();
 const caches={open:async()=>({match:async()=>cached,put:async(k,v)=>{cached=v}})};
 const fetch=async(url,opts)=>{requests.push({url,cache:opts.cache});if(mode==='offline')throw Error('offline');return fake};
 const src=app.slice(app.indexOf('function validSheetSnapshot('),app.indexOf('function bootMergeFamilies('));
 const bootJson=new Function('categories','bootCacheFallbacks','fetch','caches','AbortController','setTimeout','clearTimeout',src+';return bootJson;')(cats,cacheFallbacks,fetch,caches,AbortController,()=>0,()=>{});
 await bootJson('data.json',valid);
 assert(requests[0].url.includes('?fresh=')&&requests[0].cache==='no-store');
 mode='offline';assert.equal((await bootJson('data.json',valid)).records.length,snapshot.records.length);assert(cacheFallbacks.has('data.json'));
 await assert.rejects(bootJson('data.json',valid,{allowCache:false,rawFirst:true}));
 assert(requests.at(-2).url.includes('raw.githubusercontent.com'));
 mode='online';await bootJson('data.json',valid,{allowCache:false});assert(!cacheFallbacks.has('data.json'));
 const handlers={};const self={registration:{scope:'https://noobechan.github.io/nogacha/'},addEventListener:(name,fn)=>handlers[name]=fn};
 new Function('self','caches','location','fetch','Response','URL',sw)(self,{}, {origin:'https://noobechan.github.io'},()=>{}, {error:()=>{}},URL);
 let intercepted=false;
 handlers.fetch({request:{url:'https://noobechan.github.io/nogacha/data.json?fresh=1',method:'GET',cache:'no-store'},respondWith(){intercepted=true}});
 assert(!intercepted);
 console.log('PASS: fresh network, offline fallback, stale warning and manual refresh failure behavior');
})().catch(err=>{console.error(err);process.exitCode=1});

assert(lab.includes('https://www.youtube.com/channel/UC5ZOxYUst4kOWmI-EcBtrWQ'));
assert(lab.includes('https://github.com/noobechan/nogacha/tree/main/fonts')&&lab.includes("tr('라이선스','ライセンス')"));
assert(lab.includes("footer.querySelector('.lab-footer-creator')?.remove()"));
assert(read('lab.css').includes('.footer .lab-footer-creator{display:flex;justify-content:center'));
console.log('PASS: direct font license link and centered creator YouTube footer');

assert(!lab.includes('class="lab-creator-external"'));
assert(read('lab.css').includes('.footer .lab-footer{flex-wrap:nowrap;'));
assert(read('lab.css').includes('.footer .lab-footer-creator>a{gap:7px}'));
console.log('PASS: single-line footer controls, mobile creator spacing and no external arrow');

const footerFn=lab.slice(lab.indexOf('function labFooterControls(){'),lab.indexOf('function labEnhance(c,r){'));
for(const locale of ['kr','jp']){
 const html=new Function('esc','href','tr',footerFn+';return labFooterControls()')(s=>s,(v,k)=>'#/'+v+'/'+k,(kr,jp)=>locale==='kr'?kr:jp);
 assert.equal((html.match(/class="lab-footer-control"/g)||[]).length,3);
 assert.equal((html.match(/class="lab-footer-label"/g)||[]).length,3);
 assert.equal((html.match(/<a class="lab-footer-control"/g)||[]).length,3);
 assert(html.includes('href="#footer-install" role="button" data-lab-action="install"'));
 assert(html.includes(locale==='kr'?'앱으로 추가':'アプリとして追加'));
}
const footerCss=read('lab.css');
assert(footerCss.includes('.footer .lab-footer>.lab-footer-control{'));
assert(footerCss.includes('.footer .lab-footer>.lab-footer-control>.lab-footer-label{'));
assert(!footerCss.includes('button[data-lab-action="install"]{position:relative;top:'));
console.log('PASS: identical footer label wrappers and shared metrics in both locales');

assert(lab.includes("if(a==='install'){e.preventDefault();"));
assert(lab.includes("if(!e.repeat)e.target.click()"));
console.log('PASS: all three footer items use anchor layout, install preserves keyboard activation');

/* Exercise the actual progress frame coalescer, including final/error flush. */
{
 const stateSource='const startupSerial=1,loadError=false;'+app.slice(app.indexOf('let bootProgressPending='),app.indexOf('function bootBegin()'));
 let queued=new Map(),sequence=0;
 const node=()=>({textContent:'',style:{},hidden:true,max:5,value:0,attrs:{},getAttribute(k){return this.attrs[k]},setAttribute(k,v){this.attrs[k]=v}});
 const nodes=Object.fromEntries(['site-boot','boot-title','boot-status','boot-progress','boot-progress-fill','boot-count','boot-retry'].map(k=>[k,node()]));
 const api=new Function('$','tr','requestAnimationFrame','cancelAnimationFrame',stateSource+';return {bootStatus,bootResetOverall,bootOverallProgress,bootStageProgress,bootMediaProgress}')(k=>nodes[k],(kr,jp)=>kr,fn=>{const id=++sequence;queued.set(id,fn);return id},id=>queued.delete(id));
 api.bootStatus('phase',0,100);api.bootStatus('phase',20,100);api.bootStatus('phase',30,100);
 assert.equal(queued.size,1);assert.equal(nodes['boot-progress'].value,0);
 const frame=[...queued.values()][0];queued.clear();frame();
 assert.equal(nodes['boot-progress'].value,30);assert.equal(nodes['boot-progress-fill'].style.transform,'scaleX(0.3)');assert.equal(nodes['boot-count'].textContent,'30%');
 api.bootStatus('phase',50,100);api.bootStatus('phase',100,100);assert.equal(queued.size,0);assert.equal(nodes['boot-count'].textContent,'100%');
 api.bootStatus('failed',0,1,true);assert.equal(nodes['boot-retry'].hidden,false);assert.equal(nodes['site-boot'].attrs['aria-busy'],'false');
 api.bootStatus('retry',0,5);assert.equal(nodes['boot-retry'].hidden,true);
 api.bootResetOverall();api.bootOverallProgress('data',0);
 api.bootMediaProgress('fonts',1,1);api.bootMediaProgress('assets',1,1,0);
 assert.equal(nodes['boot-progress'].value,0);
 api.bootStageProgress('data',0,52,5,5);api.bootOverallProgress('index',68);api.bootMediaProgress('fonts',1,1);api.bootMediaProgress('assets',1,2);const last=[...queued.values()][0];queued.clear();if(last)last();assert.equal(nodes['boot-progress'].value,86);
 api.bootMediaProgress('assets',1,1);api.bootOverallProgress('render',98);assert.equal(nodes['boot-progress'].value,98);api.bootOverallProgress('render',95);assert.equal(nodes['boot-progress'].value,98);api.bootOverallProgress('render',100);assert.equal(nodes['boot-progress'].value,100);
 assert(read('index.html').includes('id="boot-progress-fill"'));assert(read('style-upgrade.css').includes('transition:transform .230s linear'));
}
console.log('PASS: retained loading-bar progress, frame coalescing, completion and retry');

/* Panel motion clips the unchanged inner text instead of fading or resizing it. */
{
 const source=lab.slice(lab.indexOf('const labPanelAnimations='),lab.indexOf("document.addEventListener('click'",lab.indexOf('const labPanelAnimations=')));
 const animations=[],motion={matches:false},state={},listeners=new Set();
 let reads=0,saves=0;
 const animate=(frames,options)=>{
  const a={frames,options,direction:1,reverse(){this.direction*=-1},cancel(){this.cancelled=true}};
  animations.push(a);return a;
 };
 const clip={},list={animate},footer={animate};
 const panel={open:false,dataset:{},animate,parentElement:{nextElementSibling:list},
  closest(){return {querySelector(){return footer}}},
  querySelector(s){assert.equal(s,':scope > .lab-body-clip');return clip}};
 const win={addEventListener(k,fn){listeners.add(fn)},removeEventListener(k,fn){listeners.delete(fn)}};
 const style=el=>{if(el===clip)reads++;return {height:'319.5px',borderRadius:'12px'}};
 const toggle=new Function('labState','renderedRoute','reducedMotion','queueHistoryPageSave','CSS','window','getComputedStyle',source+';return labTogglePanel')(()=>state,{},motion,()=>saves++,{supports:()=>true},win,style);
 toggle(panel,true);
 assert.equal(animations.length,3);assert(panel.open&&state.open);
 assert.match(animations[0].frames[0].clipPath,/319\.5px/);
 assert.match(animations[1].frames[0].transform,/-319\.5px/);
 assert.deepEqual(animations[1].frames,animations[2].frames);
 assert(animations.every(a=>a.options.duration===376&&a.options.fill==='both'));
 toggle(panel,false);assert(animations.every(a=>a.direction===-1));assert(!state.open&&panel.open);
 toggle(panel,true);assert.equal(reads,1);assert.equal(animations.length,3);assert(saves>=3);
 animations[0].onfinish();assert(panel.open&&animations.every(a=>a.cancelled));assert(!listeners.size);
 toggle(panel,false);assert.equal(animations[3].options.duration,328);
 assert.match(animations[3].frames[1].clipPath,/319\.5px/);
 [...listeners][0]();assert(!panel.open);assert.equal(panel.dataset.labExpanded,undefined);
 toggle(panel,true);toggle(panel,false);animations[6].onfinish();assert(!panel.open);
 toggle(panel,true);motion.matches=true;toggle(panel,false);
 assert(!panel.open&&animations.every(a=>a.cancelled)&&!listeners.size);
 toggle(panel,true);assert(panel.open&&animations.length===12);assert.equal(panel.dataset.labExpanded,undefined);
 console.log('PASS: one natural height read, synchronized clip/table/footer, reversals, resize and reduced motion');
 assert(read('lab.css').includes('.lab-body-clip{display:grid;grid-template-rows:1fr;'));
 assert(lab.includes('class="lab-body-clip"><div class="lab-body">'));assert(read('lab.css').includes('details[data-lab-expanded]>.lab-body-clip{overflow:hidden;overflow:clip}'));
 assert(app.includes('await bootYieldPaint();await bootFinish();'));assert(app.includes('animation.finished.catch(()=>{})'));
}
console.log('PASS: stable text during panel opening/reversal and smooth final loading transition');

assert(app.includes("reason==='language'||el.matches('tr,thead')?1:.92"));
assert(app.includes("delay:Math.min(i,6)*8"));
assert(lab.includes("const style=getComputedStyle(box),from={transform:style.transform,opacity:Number(style.opacity)}"));
assert(lab.includes("const existing=box.querySelector('.lab-inline-options')"));
assert(!read('lab.css').includes('@keyframes labMenuDrop'));
console.log('PASS: coordinated entrances, interruption-aware popup motion and stable selection text');

assert(app.includes('await bootPrepareVisibleImages(serial)')&&app.indexOf('await bootPrepareVisibleImages(serial)')<app.lastIndexOf("bootOverallProgress(tr('화면을 준비하는 중…','画面を準備中…'),100)"));
assert(app.includes('img.decode().then(()=>finish(true)')&&app.includes('Math.min(8,jobs.length)'));
assert(read('lab.css').includes('.wrap:has(.lab-home-tools) .footer{display:block}'));
assert(!lab.includes("href('tools','guide')")&&!lab.includes('function labGuide()')&&!lab.includes("k==='guide'"));
assert(!read('lab.css').includes('.lab-guide-')&&!read('lab.css').includes('.lab-footer-guide'));
const backCss=read('style-upgrade.css');
assert(backCss.includes(':root .detail-back-nav>a.back{')&&backCss.includes(':root[data-theme="light"] .detail-back-nav>a.back{'));
assert(/:root \.detail-back-nav>a\.back\{[^}]*background-clip:padding-box;[^}]*box-shadow:none;/.test(backCss));
assert(/:root\[data-theme="light"\] \.detail-back-nav>a\.back\{[^}]*background-clip:padding-box;[^}]*box-shadow:none;/.test(backCss));
console.log('PASS: decoded first-view artwork gate, restored footer, removed guide and clean back-link rims');

{
 const css=read('style-upgrade.css');
 assert(css.includes('.stage-ranking-table .tablebox tr>:nth-child(3){width:1%;text-align:center;text-indent:0;padding-inline:18px}'));
 assert(css.includes('.player-detail-table .player-record-line{display:flex;align-items:center;justify-content:center;'));
 assert(css.includes(".stage-ranking-table .tablebox tr>:nth-child(3),\n.player-detail-table .tablebox tr>:nth-child(2){text-align:center;text-indent:0}"));
 assert(css.includes('.player-detail-table .tablebox thead tr>:nth-child(3){text-align:center;text-indent:0}'));
 assert(css.includes('.player-detail-table .tablebox tr>:nth-child(n+2){text-align:center;text-indent:0;'));
 assert(css.includes('.player-detail-table .tablebox>table{width:100%;min-width:0;table-layout:fixed}'));
 assert(css.includes('.player-detail-table .tablebox tr>:nth-child(4){width:clamp(49px,12vw,74px);padding-inline-end:5px}'));
 assert(css.includes('.stage-ranking-table .deck-reference-label{display:inline-block;transform:translateX(-7px)}'));
 assert(css.includes('.player-detail-table .deck-reference-label{display:inline-block;transform:translateX(-7.4px)}'));
 assert(css.includes('content:"00/00/00";display:block;height:0;visibility:hidden'));
 assert(css.includes('.player-detail-table .date-reference-label>span{display:block;width:max-content;transform:translateX(var(--player-date-shift,0px))}'));
 assert(app.includes('class="date-reference-label"'));
 assert(app.includes('class="deck-reference-label"'));
 assert(!css.includes('justify-content:flex-end;text-align:end'));
 assert(!app.includes('alignDeckHeading')&&!css.includes('deck-count-heading'));
}
console.log('PASS: screenshot-reference deck heading offset, original numeric and date geometry');
assert(read('style-upgrade.css').includes('.back-label{display:inline-block;position:relative;top:.5px;font-size:.96em;line-height:inherit}'));

assert(read('lab.css').includes('#lab-toast{position:fixed;z-index:1100;bottom:calc(var(--quick-edge) + 60px)'));
assert(lab.includes("el.addEventListener('click',()=>dismissToast(el))")&&lab.includes("dismissToast(el),2500"));
assert(!lab.includes("href('tools','report')")&&app.includes('SheetSource.load(categories,records,validSheetSnapshot)'));
assert(read('lab.js').includes('el.dataset.kind=kind;el.textContent=s'));

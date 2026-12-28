'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const data=JSON.parse(read('data.json')),overlay=JSON.parse(read('jdb-translations.json'));
const context={data,overlay,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,console,
 location:{hash:'#/'},document:{addEventListener(){}},navigator:{},addEventListener(){},
 localStorage:{getItem(){return null},setItem(){},removeItem(){}}};
context.window=context;
vm.createContext(context);
const run=code=>vm.runInContext(code,context);
for(const file of ['manual-review','unit-catalog','site-upgrade','lab','sheet-source','reference','directory','calendar','stage-db','app']){
 run(read(file+'.js').split('const systemTheme=')[0]);
}
run('window.NogachaJDBResult=overlay;jdb=overlay.translations;jdbFamilies=overlay.unitFamilies;rebuild(data.records);loaded=true');
assert.equal(run('validSheetSnapshot(data)'),true);
// All surfaces use the same versioned category art. Check the original
// bitmap behind each icon as well as the category-to-file mapping.
const categoryArt=run('catAssets'),html=read('index.html');
const sourceIcons={'旧レ':'legend.png','真レ':'true-legend.png','零レ':'zero-legend.png','塔':'tower.webp',
 '降臨':'advent.webp','強襲':'gauntlet.webp','超獣':'behemoth.webp','開眼':'crazed.webp','コラボ':'collab.png','他':'other.png'};
for(const [category,source] of Object.entries(sourceIcons)){
 const url=categoryArt[category],file=url.split('?')[0];
 assert.equal(file,'assets/categories/'+source.split('.')[0]+'.svg');
 assert(html.includes('href="'+url+'"'));
 assert(run('stageIcon({category:'+JSON.stringify(category)+'})').includes(url));
 assert(read(file).includes('Scaled from '+source+' '));
 assert.match(read(file),/data:image\/webp;base64,UklGR/);
}
console.log('PASS: all ten category assets match their supplied source and preload');
const coverage=run('[...stages.values()].filter(g=>stageIdentity(g.row)).length');
console.log('DB links',coverage,'/',run('stages.size'));
assert.equal(run("stageIdentity(stages.get('他|天使と般若|修羅の道 極ムズ').row).id"),4039);
assert.equal(run("stageIdentity(stages.get('他|古代研究所|太古の力[EX]').row).id"),4026);
const firstMap=run("categoryDirectorySource('旧レ').rows(0,1)[0]");
assert.match(firstMap,/class="map-number">1<\/span>.*전설의 시작.*<small[^>]*>8<\/small>/);
assert.equal(run("groupMaps('降臨','boss-1215').length"),2);
assert.equal(run("groupMaps('強襲','monthly').length"),24);
for(const l of ['kr','jp','en']){
 run("lang='"+l+"'");
 for(const expr of ["home()","labPage('combo')","labPage('status')","playerPage()","unitPage()","rankPage()","stagePage([...stages.keys()][0],1)","stageInfoPage([...stages.keys()][0],1)"]){
  const page=run(expr);assert(!/undefined|NaN/.test(page),l+' '+expr);
 }
 run("for(const c of categories)categoryPage(c);for(const key of maps.keys())mapPage(key)");
 assert(run("stagePage([...stages.keys()][0],1).includes('#/info/')"));
 assert.equal(run("labFooterControls().includes('report')"),false);
}
assert.equal(run("stageLabel(stages.values().next().value.row)"),'Earthshaker');
assert.equal(run("unitLabel('ネコ')"),'Mohawk Cat');
assert(run("searchResults('unit','Eraser Cat').direct.length>0"));
assert.equal(run("labRangeText('max',3,10)").replace(/\s/g,''),'3~10');
assert.equal(run("labRangeText('crown',2,4)").replace(/\s/g,''),'2~4');
// Directory and preview behavior must not depend on the order of crown rows.
assert.equal(run("directoryEntry('#/map/x','x',1).includes('>1</small>')"),true);
assert(run(`[...maps].every(([,ids])=>{
 const {levels,selected}=mapSelection(ids);
 return levels.every(n=>n>=1&&n<=3)&&selected===(levels[0]||4)&&
  ids.every(id=>[...levels,selected].some(v=>stages.get(id).crowns.has(v)));
})`));
const multi=run("mapPage([...maps].find(([,ids])=>mapSelection(ids).levels.length===3)[0])");
assert.equal((multi.match(/data-crown/g)||[]).length,3);
assert.match(multi,/value="1" aria-pressed="true"/);
assert.doesNotMatch(multi,/record-crown|value="0"|value="4"/);
const preview=run("previewLineup({slots:7,units:['不明']})");
assert.equal((preview.match(/unit-icon-unknown/g)||[]).length,7);
assert.match(preview,/has-more fade-end/);
const full=run("previewLineup({slots:7,units:[...units.keys()].filter(isUnit).slice(0,7)})");
assert.equal((full.match(/unit-icon-placeholder/g)||[]).length,7);
assert.match(full,/has-more fade-end/);
assert.doesNotMatch(preview,/\+4|jarjarblink/);
assert.doesNotMatch(run("previewLineup({slots:3,units:['不明']})"),/has-more/);
assert.match(run("previewEntry([...stages.keys()][0],1)"),/<\/a><span class="preview-team/);
assert.equal(run("searchCount('stage',{id:'missing'})"),'—');
assert(run(`searchIndex('stage').every(({item})=>{
 const slots=[...stages.get(item.id).crowns.values()].flat().map(r=>r.slots);
 const lo=Math.min(...slots),hi=Math.max(...slots);
 return searchCount('stage',item)===(!slots.length?'—':slotLabelFor(lo===hi?lo:lo+'~'+hi));
})`));
assert(run("searchIndex('unit').every(({item})=>item.count===units.get(item.id).count)"));
assert(run("searchIndex('player').every(({item})=>item.count===players.find(p=>p.key===item.id).count)"));
assert.equal(run("lang='jp';slotLabelFor(3)"),'3 枠');
assert.equal(run("lang='kr';labRangeText('max',3,10)"),'3 ~ 10');
assert.equal(run("labRangeText('crown',2,4)"),'2 ~ 4');
assert.equal(run("labRangeText('crown',1,4)"),'전체');
assert.doesNotMatch(run("labPage('combo')"),/초기화|검색 결과 보기/);
const combo=run("labPage('combo')");
assert.match(combo,/placeholder="스테이지 검색"/);
assert.match(combo,/data-lab-field="proven"/);
assert.equal((combo.match(/data-edition/g)||[]).length,4);
assert.doesNotMatch(combo,/기간 한정|상시|suggestions/);
assert.equal(run("location.hash='#/tools/schedule';locationRoute().key"),'combo');
assert(run("matchingRecords({proven:true}).every(labProven)"));
assert(run("matchingRecords({q:'정열의 나라'}).some(r=>mapLabel(r)==='정열의 나라')"));
const card=run("labResultCard({...records.find(validRecord),url:''})");
assert.match(card,/unit-icon-frame/);
assert.doesNotMatch(card,/미확인 기록|post-link|—/);
assert.match(run("unitDetail('ムート')"),/u000\.html\?cc=kr&amp;unit=25(?:&amp;form=2)?"/);
assert.match(run("unitDetail('脱獄ちび')"),/u000\.html\?cc=ja&amp;unit=885&amp;form=1/);
assert.equal(run("canonicalUnit('脱獄ちび')===canonicalUnit('catalog:885')"),true);
assert.doesNotMatch(run("stageInfoPage([...stages.keys()][0],1)"),/<small>|stage-map-name/);
assert.equal(run("groupMaps('コラボ','sonic').length"),1);
for(const [l,name] of [['kr','소닉 더 헤지혹'],['jp','ソニック・ザ・ヘッジホッグ'],['en','Sonic the Hedgehog']]){
 assert.equal(run("lang='"+l+"';directoryGroup('コラボ','sonic').label()"),name);
}
assert(run("lang='kr';[...mapGroups.values()].every(({category:c,key:k})=>{const rows=categoryDirectorySource(c).rows(0,2000),n=groupMaps(c,k).length;return !n||rows.some(x=>x.includes(href('group',c,k))&&x.includes('>'+n+'</small>'))})"));
assert(run("location.hash='#/decks';rankPage().includes('data-tie-order=\"old\" aria-pressed=\"true\"')"));
assert(run("(()=>{const f=labState(),first=labStageRanking(),original=first.map(x=>x.g);f.tieOrder='new';const result=labStageRanking();delete f.tieOrder;return result.some((x,i)=>x.g!==original[i])&&result.every((x,i)=>x.rank===first[i].rank&&x.g.best.slots===original[i].best.slots&&(!i||x.rank!==result[i-1].rank||labDate(x.g.best)<=labDate(result[i-1].g.best)))&&labStageRanking().every((x,i)=>x.g===original[i])})()"));
run("location.hash='#/'");
console.log('PASS: merged schedule and search, map counts, unit DB and stable date ordering inside tied ranks');
assert.equal(run('enemyColumnWidth([45,49,55,46],12)'),59);
assert.equal(run('enemyColumnWidth([45,49,55,46,205],12)'),91);
assert.equal(run('enemyColumnWidth([],12)'),0);
const saved=new Map();
context.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
context.document.getElementById=()=>({querySelector:()=>({textContent:'example'})});
run(`labWrite('recent',[{link:'javascript:ignored'},{link:'#/map/%Q'},{link:href('category','旧レ')}])`);
assert.equal(run("recentPages().length"),1);
assert.match(run("labPage('history')"),/레전드 스토리/);
run(`for(const key of [...maps.keys()].slice(0,25))rememberPage({view:'map',key})`);
assert.equal(run("recentPages().length"),20);
run("rememberPage({view:'map',key:[...maps.keys()][20],star:'2'})");
assert.equal(run("recentPages().filter(x=>x.key===[...maps.keys()][20]).length"),1);
assert.equal(run("recentPages()[0].star"),'2');
run("labWrite('recent',[]);lang='en'");
assert.match(run("labHistory()"),/No recently viewed pages/);
console.log('PASS: crowns, complete lineups, search metrics, range labels, column sizing and stored visits');
const spawn=run("StageDB.spawn([7,1,90,10,30,100,0,4,1,200,5,125,1,60],150,0,2)");
assert.equal(spawn.health,300);
assert.equal(spawn.attack,187);
assert.equal(spawn.first,-90);
assert.equal(spawn.kills,60);
assert.equal(spawn.score,5);
assert.equal(run("StageDB.dropRows[12]"),21);
assert.match(run('StageDB.orbName(30006)'),/Red.*Defense.*C/);
const extra=run('StageDB.extraStages({shared:{exNames:[],ex:[[100,24020,10,1,1,0,34]],lottery:[[4043,0],[4043,1]]},castle:[],ref:{id:24020,index:10}})');
assert.equal(extra[0].rate,1);
assert.equal(extra[1].rate,33.66);
const sheet=require('../sheet-source.js'),cal=require('../calendar.js');
const csv='マップ,冠,ステージ,枠,URL,キャラ1,キャラ2,キャラ3,キャラ4,キャラ5,日付,プレイヤー\r\nM,1,S,2,,"a,b",,,,,26/12/26,"Test ""Alpha"""\r\n,2,T,1,,c,,,,,26/12/26,Player';
const parsed=sheet.parse('旧レ',sheet.csv(csv));
assert.deepEqual(parsed[0].units,['a','b']);assert.equal(parsed[0].player,'Test "Alpha"');assert.equal(parsed[1].map,'M');
assert.throws(()=>sheet.parse('塔',[]));assert.throws(()=>cal.parse('[start]\n[end]'));
const rule={min:120000,max:999999,start:202612010000,end:202701010000,blocks:[{days:[26],times:[[1100,1300]],week:64,windows:[]}]};
const at=iso=>cal.clock('kr',Date.parse('2026-12-26T'+iso+':00+09:00'));
assert(cal.active(rule,at('11:00'),160000));assert(!cal.active(rule,at('13:00'),160000));assert(!cal.active(rule,at('12:00'),119999));
assert.equal(cal.isOpen({parent:0,id:0,index:0},2,{crowns:{0:1},counts:{0:8}},at('12:00')),'');
console.log('PASS: localized directories, previews, stage links, sheet parser, date, edition and crown boundaries');
if(process.env.NOGACHA_FIXTURES){
 const root=process.env.NOGACHA_FIXTURES;
 context.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname==='docs.google.com'){
   const tab=u.searchParams.get('sheet');
   const a=JSON.parse(fs.readFileSync(path.join(root,'sheets',Object.keys(data.stats).indexOf(tab)+'.json')));
   const text=a.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
   return {ok:true,text:()=>text};
  }
  const m=u.pathname.match(/JarJarBlink\/(JDB|BE)(?:@|\/)main\/(.+)/);
  const p=path.join(root,m[1].toLowerCase(),m[2]);if(!fs.existsSync(p))throw Error(p);
  return {ok:true,text:()=>fs.readFileSync(p,'utf8')};
 };
 (async()=>{
  const live=await run('SheetSource.load(categories,records,validSheetSnapshot)');
  assert(live.direct);assert.equal(live.records.filter((r,i)=>r.id!==data.records[i]?.id).length,0);console.log('real sheet tabs',live.records.length,live.records.filter((r,i)=>r.slots!==data.records[i]?.slots).map(r=>r.stage));
  const refs=run('[...stages.values()].map(x=>stageIdentity(x.row))');
  const details=run('StageDB.details')(fs.readFileSync(path.join(root,'jdb/static/data/ja/stage_detail.json'),'utf8'));
  assert(!refs.some(r=>!r||!details.has(r.id*1000+r.index)));
  for(const cc of ['kr','ja','en']){
   run("lang='"+(cc==='ja'?'jp':cc)+"'");
   const feed=await run("Calendar.load('"+cc+"')");
   const clock=cal.clock(cc,Date.parse('2026-12-26T22:15:00+09:00'));
   run('feedCache').set(cc,feed);
   const rows=run('matchingRecords')({cc},clock);
   console.log(cc,feed.rules.size,rows.length);
   assert(rows.length>0);
   assert(rows.every(x=>cal.isOpen(run('stageIdentity')(x),run('crownCount')(x),feed,clock)));
   for(const id of [0,1095,1196,1376,24020,13000,34038]){
    const selection=run('stageSelection([...stages].find(([,g])=>stageIdentity(g.row).id==='+id+')[0])');
    const ref=run('stageIdentity')(selection.g.row),db=await run('StageDB.load')(ref,cc);
    const host={querySelectorAll:()=>[]};run('renderStageInfo')(host,db,selection,cc);
    assert(!/NaN|undefined/.test(host.innerHTML));
    if(!db.enemies.length)throw Error('No enemies');
    if(cc==='kr'&&id===1376)assert.match(host.innerHTML,/레어 티켓/);
    if(cc==='kr'&&id===1095)assert.match(host.innerHTML,/냥웨이/);
    if(cc==='en'&&id===0)assert.match(host.innerHTML,/Material drops/);
   }
  }
  console.log('PASS: live dataset fixtures');
 })().catch(e=>{console.error(e);process.exitCode=1});
}

// A scheduled upload can introduce another locale and a never-used family
// at the same time. Old English fallbacks must not mask published names.
{
 const fresh=JSON.parse(JSON.stringify(overlay));
 const key=run('stages.keys().next().value'),first=run('stages.get(stages.keys().next().value).row');
 fresh.report.generatedUtc='2099-01-01T00:00:00Z';
 fresh.translations.stages[key].en='New official stage';
 fresh.translations.maps[first.map].en='New official map';
 const unit=fresh.unitCatalog['catalog:0'];
 unit.final.en='New official form';
 unit.aliases.push('New official form');
 fresh.unitCatalog['catalog:1092']={id:1092,rarity:1,final:{ja:'未使用',en:'Test edition cat'},icons:{en:'uni1092_c00.png'},locales:['ja','en'],aliases:['未使用','Test edition cat']};
 context.fresh=fresh;
 const stats=run("records.length+'|'+stageRanking().length+'|'+unitRanking().filter(x=>x.entry.count).length");
 assert(run('validOverlay(fresh)&&installOverlay(fresh)'));
 run("rebuildUnitIndex();clearRenderCache();lang='en';location.hash='#/'");
 assert.equal(run('stageLabel(stages.values().next().value.row)'),'New official stage');
 assert.equal(run('mapLabel(stages.values().next().value.row)'),'New official map');
 assert.equal(run("unitLabel('catalog:0')"),'New official form');
 assert(run("searchResults('unit','Test edition cat').direct.some(x=>x.id==='catalog:1092'&&x.rank===null)"));
 assert(run("searchResults('stage','New official stage').direct.length>0"));
 assert(run("unitDetail('catalog:1092').includes('uni1092_c00.png')"));
 assert.equal(run("records.length+'|'+stageRanking().length+'|'+unitRanking().filter(x=>x.entry.count).length"),stats);
 assert(!run('installOverlay(overlay)'));
 assert(run("unitRanking().every(({id,entry})=>entry.count===Array.from(entry.byCategory.values()).reduce((a,b)=>a+b,0))"));
 console.log('PASS: published locale replaces fallback, stale overlay rejected, ranking counts unchanged');
}

const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const ctx={window:{},URL,console};vm.createContext(ctx);
vm.runInContext(read('manual-review.js')+read('site-upgrade.js'),ctx);
vm.runInContext("let lang='kr';rebuild("+read('data.json')+".records)",ctx);
const run=s=>vm.runInContext(s,ctx);
assert(run('stages.size < records.length'));
assert(run('[...stages.values()].some(g=>g.crowns.size>1)'));
assert(run('valueLabel("推定")==="추정" && valueLabel("不明")==="불명"'));
assert(run('stageRanking().length===new Set(stageRanking().map(x=>stageKey(x.g.row))).size'));
const ranks=run('stageRanking().map(x=>[x.rank,dateValue(x.g.best)])');
for(let i=1;i<ranks.length;i++){
 const [rank,date]=ranks[i], [previousRank,previousDate]=ranks[i-1];
 assert(rank>=previousRank);
 if(rank===previousRank)assert(date>=previousDate);
}
assert(run("(()=>{const r=stageRanking();return r.every((x,i)=>i===0||x.g.best.slots<=r[i-1].g.best.slots)})()"));
run("rebuild([{category:'他',map:'test',stage:'unknown high',slots:7,date:'不明',units:[]},{category:'他',map:'test',stage:'known high',slots:7,date:'26/01/01',units:[]},{category:'他',map:'test',stage:'known low',slots:6,date:'26/01/01',units:[]}])");
assert.deepEqual(Array.from(run("stageRanking().map(x=>x.g.row.stage)")),['known high','unknown high','known low']);
assert(run('[...units.values()].every(u=>[...u.stages].every(key=>stages.has(key)))'));
console.log('PASS: grouped stages, crowns, KR markers, ranking ties, undated records and unit references');
run("rebuild([1,2,3,4].map(crown=>({...records[0],crown,slots:crown})))");
assert(run('stages.size===1 && [...stages.values()][0].crowns.size===4'));

// v0.11: render page functions without browser event wiring.
const ui={window:{addEventListener(){}},document:{addEventListener(){}},navigator:{},localStorage:{getItem:()=>null},clearTimeout(){},console};vm.createContext(ui);
const app=read('app.js').split('const systemTheme=')[0];
vm.runInContext(read('manual-review.js')+'\n'+read('site-upgrade.js')+'\n'+read('lab.js')+'\n'+read('reference.js')+'\n'+read('directory.js')+'\n'+read('calendar.js')+'\n'+app,ui);
ui.Reference=ui.window.Reference;
const uirun=s=>vm.runInContext(s,ui);
uirun("jdb="+read('jdb-translations.json')+".translations;rebuild("+read('data.json')+".records);lang='jp'");
assert(uirun("unitLabel('ラッパー')==='ネコラッパー'"));
assert(uirun("unitLabel('タマゴ')==='ネコタマ号' && unitLabel('店長')==='ネコ店長＆ネコ店員'"));
// Newly synced records may precede the next JDB refresh; preserve original names until matched.
assert(uirun("Array.from(units.keys()).filter(u=>jdb.units[u]?.ja).every(u=>unitLabel(u)===translated('units',u,'ja'))"));
assert(uirun("!navItems().some(([k])=>k==='translations')"));
assert(uirun("names.kr['開眼']==='각성 및 광란'"));
assert(uirun("Array.from(stages).some(([k,g])=>g.best&&stagePage(k,g.best.crown).includes('class=\"stage-unit-chips\"'))"));
assert(uirun("Array.from(stages).some(([k,g])=>g.best&&g.best.units.length>1&&stagePage(k,g.best.crown).includes('class=\"unit-chip unit-visual-link\"'))"));
assert(read('style-upgrade.css').includes('white-space:nowrap;overflow-wrap:normal;word-break:normal'));
console.log('PASS: official JP labels, navigation, category name and per-unit lines');

// v0.12: brand, ranking search and locale-specific player tabs.
assert(uirun("lang='kr';home().includes('기캐플 공략 기록')&&!home().includes('class=\"atlas\"')"));
assert(uirun("rankPage().includes('data-query=\"stage\"')"));
assert(uirun("region='kr';playerPage().includes('data-region=\"kr\"')"));
assert(uirun("lang='jp';playerPage().includes('>韓国</button>') && home().includes('無課金攻略記録')"));
assert(uirun("region='kr';const jpFiltered=playerPage();region='all';jpFiltered!==playerPage()&&playerRankingView('kr').every(p=>KOREAN_PLAYERS.has(p.key))"));
assert(!read('index.html').includes('id=\"source\"'));
assert(read('index.html').includes('id=\"language-toggle\"')&&read('index.html').includes('id=\"theme-toggle\"'));
assert(read('style-upgrade.css').includes('translateX(calc(100% + 1px))'));
console.log('PASS: v0.12 brand, stage search, JP player scope and shared controls');

// v0.12.1: compact Japanese navigation and localized refresh date.
assert(uirun("lang='jp';navItems().map(([v,n])=>navLabel(v,n)).join('|')==='ホーム|ステージ順位|キャラ順位|プレイヤー順位'"));
assert(uirun("title('players')==='プレイヤーランキング'"));
assert(uirun("updated='2026-12-05T16:02:03Z';syncLabel()==='最終更新: 2026-12-06 01:02:03'"));
assert(uirun("lang='kr';syncLabel()==='마지막 새로고침: 2026-12-06 01:02:03' && navLabel('decks',title('decks'))==='스테이지 랭킹'"));
assert(uirun("updated='';syncLabel()===''"));
assert(read('style-upgrade.css').includes('.controls .language button{font-family:"M PLUS Rounded 1c"'));
assert(read('style-upgrade.css').includes('html[lang="ko"] body{-webkit-text-stroke:calc(.25px + var(--light-ink-boost, 0px)) currentColor}'));
console.log('PASS: v0.12.1 compact navigation and localized refresh date');

// User-confirmed Korean spacing; source IDs and Japanese names are unchanged.
assert(uirun("lang='kr';unitLabel('カメカー')==='고양이 거북카'"));
assert(uirun("stageLabel({category:'強襲',map:'ヒュージゴマ強襲',stage:'警戒 Lv.MAX',names:{kr:'경계Lv.MAX'}})==='경계 Lv.MAX'"));
assert(uirun("translated('stages','強襲|ヒュージゴマ強襲|警戒 Lv.MAX')==='경계 Lv.MAX'"));
assert(uirun("lang='jp';unitLabel('カメカー')==='ネコカメカー'"));
console.log('PASS: Korean spelling corrections');

// v0.12.3: typo-tolerant lookup across KR/JP, without changing source keys.
assert(uirun("lang='kr';searchResults('unit','고양이거북카').direct.some(x=>x.id==='カメカー')"));
assert(uirun("searchResults('unit','고양이 거북커').similar.some(x=>x.id==='カメカー')"));
assert(uirun("searchResults('stage','경계Lv.MAX').direct.some(x=>x.id==='強襲|ヒュージゴマ強襲|警戒 Lv.MAX')"));
assert(uirun("searchResults('stage','경계Lv.MXA').similar.some(x=>x.id==='強襲|ヒュージゴマ強襲|警戒 Lv.MAX')"));
assert(uirun("lang='jp';searchResults('unit','ねこかめかー').direct.some(x=>x.id==='カメカー')"));
assert(uirun("searchResults('unit','ネコカメコー').similar.some(x=>x.id==='カメカー')"));
assert(uirun("searchResults('player','싱싱한누비').similar.some(x=>x.id==='싱싱한뉴비')"));
assert(uirun("searchResults('unit','x').similar.length===0 && searchResults('unit','zzzzzzzzzz').similar.length===0"));
assert(uirun("const sr=searchResults('unit','고양이');sr.similar.length<=8 && sr.direct.every(x=>!sr.similar.some(y=>y.id===x.id))"));
console.log('PASS: fuzzy searches, spelling, exact priority and false-positive guards');

// v0.13: canonical ranks, search metadata, tie rendering, direction.
assert(uirun("lang='kr';region='all';unitRanking().every((x,i,a)=>i===0||x.entry.count!==a[i-1].entry.count||x.rank===a[i-1].rank)"));
assert(uirun("playerRankingView('all').every((x,i,a)=>!i||x.count!==a[i-1].count||!KOREAN_PLAYERS.has(x.key)||KOREAN_PLAYERS.has(a[i-1].key))"));
assert(uirun("rankCell(2,2)==='' && rankCell(7,2)==='7'"));
assert(uirun("searchResults('unit','무트').direct.some(x=>x.rank===unitRanking().find(y=>y.id===x.id).rank)"));
assert(uirun("searchResults('player','싱싱한뉴비').direct.some(x=>x.rank===players.find(y=>y.key===x.id).rank)"));
assert(uirun("searchResults('stage','경계Lv.MAX').direct.some(x=>x.label==='경계 Lv.MAX'&&x.meta)"));
assert(uirun("transitionKind({view:''},{view:'players'})==='next' && transitionKind({view:'players'},{view:'decks'})==='prev' && transitionKind({view:'decks'},{view:'stage'})==='rise'"));
console.log('PASS: v0.13 ranks, search metadata and page direction');

assert(uirun("searchResults('stage','경계Lv.MAX').direct.some(x=>x.rank===2&&x.meta)"));
assert(uirun("searchResults('player','a').direct.every((x,i,a)=>!i||x.rank!==a[i-1].rank||!x.korean||a[i-1].korean)"));

assert(uirun("starSelector('x',[1],1)===''"));
assert(uirun("starSelector('x',[1,2,3,4],1).match(/class=\"star-choice filled\"/g).length===1 && starSelector('x',[1,2,3,4],1).match(/class=\"star-choice\"/g).length===3"));
assert(uirun("starSelector('x',[1,2,3,4],3).match(/class=\"star-choice filled\"/g).length===3"));
assert(uirun("starSelector('x',[1,3],1).includes('aria-disabled=\"true\"')"));
assert(read('index.html').includes('data-view="players"'));
assert(read('style-upgrade.css').includes('.wrap{zoom:.85}'));
console.log('PASS: v0.14 star picker, static navigation and reference scale');

const familyData=read('unit-families.json');
uirun("jdbFamilies="+familyData+";rebuildUnitIndex();lang='kr'");
assert(uirun("unitLabel('狂乱ゴム')==='대광란의 고무 고양이'"));
assert(uirun("searchResults('unit','광란의 탱크 고양이').direct.some(x=>x.id==='狂乱ゴム')"));
assert(uirun("searchResults('unit','광란의 고양이 벽').direct.some(x=>x.id==='狂乱ゴム')"));
assert(uirun("searchResults('unit','광란의 탱크 고양히').similar.some(x=>x.id==='狂乱ゴム')"));
assert(uirun("rankPage().includes('stage-map-name')&&playerDetail(players[0].key).includes('stage-map-name')"));
console.log('PASS: final forms, evolution aliases, fuzzy aliases and paired stage names');

assert(uirun("unitIcon('狂乱ゴム').includes('uni092_s00.png')"));
assert(uirun("unitIcon('Not Found').includes('unit-icon-unknown')&&unitIcon('Not Found').includes('assets/unknown-unit.png')&&!unitIcon('Not Found').includes(unitIconRoot)"));
assert(uirun("unitPage().includes('unit-ranking-link')&&unitPage().includes('uni092_s00.png')"));
assert(uirun("unitDetail('狂乱ゴム').includes('unit-detail-hero')&&unitDetail('狂乱ゴム').includes('uni092_s00.png')"));
assert(uirun("Array.from(stages).some(([k,g])=>g.best&&stagePage(k,g.best.crown).includes('unit-visual-link'))"));
console.log('PASS: verified final-form icon URL, ranking/detail/card markup and missing-image fallback');

assert(uirun("canonicalUnit('カメカー')===canonicalUnit('クリーナー')"));
assert(uirun("canonicalUnit('基本キモ')===canonicalUnit('基本ムキ')&&canonicalUnit('キモネコ')===canonicalUnit('基本ムキ')"));
assert(uirun("unitDetail('クリーナー')===unitDetail('カメカー')"));
assert(uirun("unitAliases('カメカー').includes('クリーナー')"));
assert(uirun("unitRanking().length===new Set(unitRanking().map(x=>unitIdentity(x.id))).size"));
assert(uirun("units.get(canonicalUnit('カメカー')).count===records.filter(r=>validRecord(r)&&r.units.some(u=>unitIdentity(u)==='id:324')).length"));
assert(uirun("recordUnitKeys(['カメカー','クリーナー']).length===1"));
assert(uirun("unitRarity('狂乱ゴム')==='슈퍼 레어'"));
assert(uirun("unitPage().includes('unit-rarity')&&!unitDetail('狂乱ゴム').includes('unit-rarity')"));
assert(uirun("lang='jp';unitRarity('狂乱ゴム')==='激レア'"));
console.log('PASS: canonical unit aggregation, legacy links, unique record counts, aliases and rarity labels');

// Search-only community aliases: all supplied spellings, both locales, ambiguous aliases, and unchanged row markup.
const requestedAliases=[[19,"샌즈"],[63,"운동회"],[63,"납치"],[99,"대광거신"],[179,"뷰티"],[209,"꼬히칸"],[260,"탐머"],[301,"큐베"],[303,"급당"],[303,"타코야끼"],[319,"살냥이"],[340,"불끈"],[340,"빨머"],[340,"빨머유키"],[404,"2호기"],[404,"초호기"],[418,"광여미"],[437,"초신"],[452,"미냥이"],[452,"현냥이"],[452,"고냥이"],[462,"메필버"],[462,"필버"],[507,"슈냥이"],[507,"메냥이"],[507,"아냥이"],[527,"만쥬"],[531,"쿠마"],[531,"네코쿠마"],[531,"냥코쿠마"],[531,"블쿠"],[531,"블랙쿠마"],[531,"좀쿠마"],[553,"치킨"],[621,"악구가"],[623,"무소유"],[623,"수도승"],[623,"밴드"],[623,"브라스"],[658,"딸배"],[658,"비각"],[659,"타잔"],[675,"테니스"],[689,"10년"],[720,"쿠마"],[720,"악쿠마"],[728,"소라크테스"],[728,"소크라테스"],[771,"닥터노바"],[776,"견습"],[776,"무사"],[776,"견습무사"],[776,"졸병"],[776,"무사냥이"],[780,"닷지"],[780,"닷지볼"],[780,"닷지볼러"],[780,"볼링"],[801,"뉴톤"],[801,"뉴턴"],[819,"목수"],[833,"냥코레인저"],[833,"냥코레인져"],[834,"냥코레인저"],[834,"냥코레인져"],[836,"냥코레인저"],[836,"냥코레인져"],[851,"신문"],[854,"다뷘"],[854,"다윈"]];
for(const [id,alias] of requestedAliases){
 assert(uirun("UNIT_SEARCH_ALIASES["+id+"].includes("+JSON.stringify(alias)+")"),'missing alias '+alias);
 for(const locale of ['kr','jp']){
  assert(uirun("lang="+JSON.stringify(locale)+";(()=>{const id="+id+",q="+JSON.stringify(alias)+";const present=unitRanking().some(x=>unitIdentity(x.id)==='id:'+id);return !present||searchResults('unit',q).direct.some(x=>unitIdentity(x.id)==='id:'+id&&x.score===0)})()"),'alias search '+locale+' '+alias+' '+id);
 }
}
for(const [q,ids] of [['쿠마',[531,720]],['큐베',[301]],['불끈',[3,340]],['냥코레인저',[833,834,836]],['냥코레인져',[833,834,836]]]){
 assert(uirun("(()=>{const found=searchResults('unit',"+JSON.stringify(q)+").direct.filter(x=>x.score===0).map(x=>unitIdentity(x.id));return "+JSON.stringify(ids)+".every(id=>!unitRanking().some(x=>unitIdentity(x.id)==='id:'+id)||found.includes('id:'+id))})()"));
}
assert(uirun("lang='kr';searchResults('unit','覚醒ムート').direct.some(x=>x.id==='ムート'&&x.score===0)"));
assert(uirun("lang='jp';searchResults('unit','각무').direct.some(x=>x.id==='ムート'&&x.score===0)"));
assert(uirun(`(()=>{
 const oldDollar=window.document;
 const box={innerHTML:''};
 const oldGet=document.getElementById;document.getElementById=()=>box;
 try{
  for(const [locale,title] of [['kr','검색 결과'],['jp','検索結果']]){
   lang=locale;search({value:'광고무',dataset:{query:'unit'}});
   if((box.innerHTML.match(/class="search-group-title"/g)||[]).length!==1||!box.innerHTML.includes(title)||box.innerHTML.includes('similar-results')||!box.innerHTML.includes('search-result-unit')||!box.innerHTML.includes('unit-icon-frame')||!box.innerHTML.includes('search-name')||!box.innerHTML.includes('search-meta'))return false;
  }
  return true;
 }finally{document.getElementById=oldGet}
})()`));
console.log('PASS: bilingual community aliases, shared aliases, and merged search display');


assert(uirun("lang='kr';Array.from(stages).every(([k,g])=>stagePage(k,g.best?.crown).includes('진화 형태는 고려하지 않습니다.')&&!stagePage(k,g.best?.crown).includes('사용 유닛'))"));
assert(uirun("lang='jp';Array.from(stages).every(([k,g])=>stagePage(k,g.best?.crown).includes('進化形態は考慮しません。')&&!stagePage(k,g.best?.crown).includes('使用キャラ'))"));
assert(uirun("['塔','降臨','強襲','超獣','コラボ'].every(c=>catLabel(c)===c+'ステージ')&&catLabel('開眼')==='開眼と狂乱'"));
assert(uirun("rankPage().includes('stage-ranking-table')&&unitPage().includes('unit-ranking-table')&&playerPage().includes('player-ranking-table')"));
assert(read('style-upgrade.css').includes('padding:0 3px 9px')&&read('style-upgrade.css').includes('padding-block:10.5px'));
console.log('PASS: compact stage labels, localized evolution note, category suffixes and scoped ranking typography');

assert(uirun("lang='jp';stageLabel({category:'他',map:'宇宙編3章ゾンビ',stage:'宇宙編3章ゾンビ[フィリバスター]'})==='フィリバスター ゾンビ襲撃'"));
assert(uirun("mapLabel({map:'宇宙編3章ゾンビ'})==='宇宙編3章ゾンビ'"));
assert(uirun("syncTimestamp('2026-12-05T15:00:00Z')==='2026-12-06 00:00:00'"));
assert(uirun("syncTimestamp('2026-12-08T01:58:28.852494+00:00')==='2026-12-08 10:58:28'"));
assert(uirun("back('units','',title('units')).replace(/<[^>]+>/g,'').includes('‹ 前へ')&&back('units','',title('units')).includes('data-previous-page')"));
assert(uirun("lang='kr';back('units','',title('units')).replace(/<[^>]+>/g,'').includes('‹ 이전')"));
assert(uirun("Array.from(stages).every(([k,g])=>stagePage(k,g.best?.crown).includes('class=\"detail-back-nav\"'))"));
assert(read('style-upgrade.css').includes('grid-template-columns:repeat(5,minmax(0,1fr))'));
for(const family of ['Zen Maru Gothic','M PLUS Rounded 1c'])for(const weight of [400,500,700])assert(read('style-upgrade.css').includes('@font-face{font-family:"'+family+'";font-style:normal;font-weight:'+weight+';'));
console.log('PASS: five-column lineup, localized stage override, UTC+9 timestamps and previous-page controls');

assert(uirun("lang='kr';back('units','',title('units')).includes('class=\"back\"')&&!back('units','',title('units')).includes('<button')"));
assert(uirun("lang='jp';region='kr';playerPage().includes('data-active=\"second\"')&&playerRankingView().every(p=>KOREAN_PLAYERS.has(p.key))"));
assert(uirun("searchResults('unit','狂乱').direct.every(x=>!x.meta)&&searchResults('unit','광란의 탱크 고양히').similar.every(x=>!x.meta)"));
assert(uirun("playerDetail(players[0].key).includes('player-detail-table')"));
assert(uirun("Array.from(stages).every(([k,g])=>!stagePage(k,g.best?.crown).includes('* 進化形態は考慮しません。'))"));
console.log('PASS: per-rank unknown dates, shared KR/JP player switch, matching back links and simplified unit labels');

assert(uirun("lang='kr';playerPage().includes('>한국</button>')&&!playerPage().includes('한국 플레이어')"));
assert(uirun("lang='jp';playerPage().includes('>韓国</button>')&&!playerPage().includes('韓国プレイヤー')"));
assert(read('style-upgrade.css').includes('padding-block:12.5px')&&read('style-upgrade.css').includes('-webkit-text-stroke:calc(.35px + var(--light-ink-boost, 0px)) currentColor'));
console.log('PASS: shortened player scope labels and subtle row typography');

assert(uirun("lang='jp';JSON.stringify(smartNameParts('覚醒のネコムート','jp'))===JSON.stringify(['覚醒の','ネコムート'])"));
assert(uirun("wrapName('覚醒のネコムート').includes('<wbr><span class=\"smart-name-part\"><span class=\"han-glyph\" lang=\"ja\">ネコムート')"));
assert(uirun("lang='kr';JSON.stringify(smartNameParts('각성의 고양이 무트','kr'))===JSON.stringify(['각성의',' ','고양이',' ','무트'])"));
assert(uirun("smartNameParts('각성의 고양이 무트','kr').join('')==='각성의 고양이 무트'"));
assert(uirun("!home().includes('스테이지 분류')&&home().includes('home-categories')"));
assert(uirun("lang='jp';!home().includes('ステージ分類')&&home().includes('home-categories')"));
assert(uirun("unitPage().includes('smart-name-part')&&rankPage().includes('smart-name-part')"));
assert(read('style-upgrade.css').includes('.player-ranking-table .tablebox{margin-top:17px}')&&read('style-upgrade.css').includes('grid-template-columns:repeat(5,minmax(0,1fr))'));
console.log('PASS: semantic JP/KR wrapping, home heading removal and player filter spacing');

assert(uirun("unitRanking()===unitRanking()&&stageRanking()===stageRanking()"));
assert(uirun("(()=>{const first=unitRanking();rebuildUnitIndex();return first!==unitRanking()})()"));
assert(uirun("(()=>{const route={view:'units',key:'',star:''};clearRenderCache();let calls=0;const build=()=>String(++calls);const first=cachedPageMarkup(route,build);const second=cachedPageMarkup(route,build);clearRenderCache();const third=cachedPageMarkup(route,build);return first===second&&third!==first&&calls===2})()"));
assert(uirun("(()=>{clearRenderCache();for(let i=0;i<12;i++)cachedPageMarkup({view:'stage',key:String(i),star:''},()=>String(i));return pageMarkupCache.size===8})()"));
assert(uirun("(()=>{clearRenderCache();lang='kr';const route={view:'units',key:'',star:''};const kr=cachedPageMarkup(route,()=>lang);lang='jp';return kr!==cachedPageMarkup(route,()=>lang)})()"));
assert(!read('app.js').includes('app.append(old)'));
assert(read('style-upgrade.css').includes('padding-block:8.5px')&&read('style-upgrade.css').includes('padding-block:6.5px'));
console.log('PASS: bounded locale-aware markup cache, ranking invalidation, lightweight route transitions and compact unit rows');

assert(uirun("stageRanking().length>STAGE_RANK_BATCH&&stageRankRows(stageRanking()).length===40"));
assert(uirun("rankPage().includes('data-stage-rank-count=\"40\"')&&rankPage().includes('data-stage-rank-more')"));
assert(uirun("(()=>{const ranked=stageRanking();const full=stageRankRows(ranked,0,ranked.length);const batches=[];for(let i=0;i<ranked.length;i+=STAGE_RANK_BATCH)batches.push(...stageRankRows(ranked,i));return full.length===ranked.length&&full.every((r,i)=>r===batches[i])})()"));
assert(uirun("(()=>{const ranked=stageRanking();const i=ranked.findIndex((x,i)=>i>0&&x.rank===ranked[i-1].rank);return i>0&&stageRankRows(ranked,i,1)[0].startsWith('<tr><td></td>')})()"));
assert(uirun("(()=>{const ranked=stageRanking();const last=ranked[ranked.length-1];return searchResults('stage',stageLabel(last.g.row)).direct.some(x=>x.id===stageKey(last.g.row))})()"));
assert(uirun("(()=>{let html='';const fake={isConnected:true,dataset:{stageRankCount:'40'},querySelector:k=>k==='tbody'?{insertAdjacentHTML:(where,value)=>{html=value}}:null};appendStageRankRows(fake);return fake.dataset.stageRankCount==='80'&&html===stageRankRows(stageRanking(),40).join('')})()"));
assert(!read('style-upgrade.css').includes('.stage-ranking-table .tablebox table{table-layout:fixed'));
assert(!read('style-upgrade.css').includes('.stage-ranking-table .tablebox th:nth-child('));
assert(read('style-upgrade.css').includes('.tablebox table:has(.stage-map-link){min-width:0;table-layout:auto}'));
console.log('PASS: original stage table layout restored, progressive loading retained');
console.log('PASS: 40-row initial ranking, complete ordered batches, tie continuity, full search and incremental append');

assert(read('app.js').includes("transform:'translateX(8px)'")&&read('app.js').includes("duration:140,easing:ease,fill:'forwards'"));
assert(read('app.js').includes("duration:376,easing:ease")&&read('app.js').includes("before-after"));
assert(read('app.js').includes("nearViewport")&&read('app.js').includes("Promise.all(exit.map"));
assert(uirun("lang='kr';playerRankingView('kr').every(p=>KOREAN_PLAYERS.has(p.key))&&playerRankingView('all').length>=playerRankingView('kr').length"));
assert(uirun("lang='jp';playerRankingView('kr').every(p=>KOREAN_PLAYERS.has(p.key))"));
console.log('PASS: restored exit and FLIP row movement for player filter; viewport-bounded animations');

// Production migration: exercise the real filter module and retain equal detail-panel spacing.
assert(uirun("lang='kr';labControls({view:'unit',key:'sample',star:''}).includes('필터 및 정렬')"));
assert(uirun("labControls({view:'player',key:'sample',star:''}).includes('정렬')"));
assert(uirun("labState({view:'decks',key:'',star:''}).category=['塔'];labStageRanking().every(({g})=>g.row.category==='塔')"));
assert(uirun("labState({view:'decks',key:'',star:''}).category=[];labStageRanking().length===stageRanking().length"));
assert(read('lab.css').includes('padding-block:17px')&&read('lab.css').includes('padding-block:16px'));
assert(!read('lab.js').includes('https://github.com/noobechan/nogacha/issues/new'));
assert(!read('lab.js').includes("k==='report'")&&read('lab.js').includes('function rememberPage('));
assert(!read('lab.js').includes("k==='schedule'")&&read('lab.js').includes("editionControls(f)"));
assert(!read('index.html').includes('github.io/uilab/'));
console.log('PASS: migrated detail filters, category ranking, symmetric gaps and production links');

// Browser preferences on a fresh visit, with Japanese as the only non-Korean default.
assert(uirun("['ja','ja-JP','JA-jp'].every(x=>browserLanguage(x)==='jp')"));
assert(uirun("['ko-KR','en-US','zh-TW','fr-FR',''].every(x=>browserLanguage(x)==='kr')"));
assert(uirun("resolveSiteTheme(null,true)==='dark'&&resolveSiteTheme(null,false)==='light'"));
assert(uirun("resolveSiteTheme('light',true)==='light'&&resolveSiteTheme('dark',false)==='dark'"));
// Fresh visits reset; only traversal to the same history entry restores settings.
assert(uirun("(()=>{const r={view:'player',key:'sample',star:''};Object.assign(labState(r),{category:['開眼'],sort:'old',max:[1,2],open:true,limit:80});region='kr';labResetPageState();return Object.keys(labState(r)).length===0&&region==='all'})()"));
assert(uirun(`(()=>{
  const r={view:'tools',key:'combo',star:''},other={view:'stage',key:'sample',star:'3'};
  const saved={route:labKey(r),filters:{category:['開眼'],sort:'slotsDesc',max:[3,6],crown:[2,3],limit:80},region:'kr',queries:[],rankCount:0,scroll:123};
  historyPageCache.set('visit-a',saved);
  prepareHistoryPage(r,'visit-a',true);
  const first=labState(r);
  if(first.max.join(',')!=='3,6'||first.crown.join(',')!=='2,3'||first.limit!==80||region!=='kr')return false;
  prepareHistoryPage(other,'visit-b',false);
  if(Object.keys(labState(other)).length!==0||region!=='all')return false;
  prepareHistoryPage(r,'visit-c',false);
  if(Object.keys(labState(r)).length!==0||region!=='all')return false;
  historyPageCache.set('visit-c',{...saved,filters:{max:[1,2]},region:'all'});
  prepareHistoryPage(r,'visit-a',true);
  const restored=labState(r);
  if(restored.category[0]!=='開眼'||restored.sort!=='slotsDesc'||restored.max.join(',')!=='3,6'||restored.crown.join(',')!=='2,3'||restored.limit!==80||region!=='kr')return false;
  prepareHistoryPage(r,'visit-c',true);
  return labState(r).max.join(',')==='1,2'&&region==='all';
})()`));
assert(read('app.js').includes("addEventListener('popstate',syncHistoryRoute)")&&read('app.js').includes("addEventListener('hashchange',syncHistoryRoute)")&&read('app.js').includes('prepareHistoryPage(locationRoute(),id,false)'));
assert(uirun("lang='kr';labPage('combo').includes('조건 검색')&&!labPage('combo').includes('공략 조건 검색')"));
assert(uirun("lang='jp';labPage('combo').includes('条件検索')&&!labPage('combo').includes('攻略条件検索')"));
assert(read('lab.css').includes('html[lang="ko"] .lab-home-card>.lab-tool-copy{gap:4px}')&&read('lab.css').includes('html[lang="ko"] .lab-home-card>.lab-tool-copy{gap:3px}'));
assert(!read('app.js').includes('labRestore(')&&!read('lab.js').includes('function labCapture('));
console.log('PASS: browser locale/theme defaults, fresh visit defaults, history-only restoration, Korean home wording and spacing');
assert(read('lab.js').includes('덱 수 · 왕관 등으로 검색'));
assert(read('lab.css').includes('html[lang="ko"] .lab-home-card:first-child>.lab-tool-copy>small{padding-inline-start:.5px}'));
assert(!read('style-upgrade.css').includes('cdn.jsdelivr.net/gh/innks/NanumSquareRound'));
for(const f of ['NanumSquareRoundR.woff2','NanumSquareRoundB.woff2']){assert(read('style-upgrade.css').includes('./fonts/'+f));assert(read('index.html').includes('href="fonts/'+f+'" as="font"'));assert(JSON.parse(read('sw.js').match(/const CORE=(\[[^\n]+\]);/)[1]).includes('fonts/'+f));assert(require('fs').readFileSync('fonts/'+f).subarray(0,4).toString()==='wOF2')}
// Japanese font files are served locally; large Japanese faces are cached on demand.
assert(!read('index.html').includes('fonts.googleapis.com'));
for(const family of ['zen-maru-gothic','m-plus-rounded-1c'])for(const weight of [400,500,700])for(const subset of ['japanese','latin','latin-ext']){const f=family+'-'+subset+'-'+weight+'-normal.woff2';assert(read('style-upgrade.css').includes('./fonts/'+f));assert(require('fs').readFileSync('fonts/'+f).subarray(0,4).toString()==='wOF2')}

// Filter motion is bounded, preserves row identity, and supports reduced motion.
assert(uirun("labMotionFrames(null,{top:10,scale:1,text:'new'})[0].opacity===.9"));
assert(uirun("labMotionFrames({top:10,text:'same'},{top:10,scale:1,text:'same'})===null"));
assert(uirun("labMotionFrames({top:50,text:'a'},{top:20,scale:1,text:'a'})[0].transform==='translateY(30px)'"));
assert(uirun("labPanelExpanded({open:true,dataset:{labExpanded:'false'}})===false&&labPanelExpanded({open:false,dataset:{labExpanded:'true'}})===true"));
assert(read('lab.js').includes('labResults(true)')&&read('lab.js').includes('labDetail(r,true)')&&read('lab.js').includes('labListAnimate(before)'));
assert(read('lab.css').includes('details[data-lab-expanded]>.lab-body')&&read('style-upgrade.css').includes('padding-block:5px 3px'));
console.log('PASS: optical back-button centering and bounded filter/panel animations');

// Independent unit catalog: every eligible family is registered without inventing usage or rank.
vm.runInContext(read('unit-catalog.js'),ui);
assert(uirun("(()=>{rebuildUnitIndex();const all=unitRanking(),ids=new Set(all.map(x=>unitIdentity(x.id)));return Object.values(unitCatalog()).every(f=>ids.has('id:'+f.id))&&all.filter(x=>x.entry.count===0).every(x=>x.rank===null&&x.entry.stages.size===0)&&new Set(all.map(x=>unitIdentity(x.id))).size===all.length})()"));
assert(uirun("lang='kr';searchResults('unit','대광거신').direct.some(x=>unitIdentity(x.id)==='id:99'&&x.rank===null&&x.score===0)"));
assert(uirun("lang='jp';searchResults('unit','大狂乱のネコジャラミ').direct.some(x=>unitIdentity(x.id)==='id:99')"));
assert(uirun("unitDetail('catalog:99').includes('unit-detail-hero')&&unitIcon('catalog:99').includes('uni099_s00.png')"));
assert(uirun("(()=>{const box={innerHTML:'',querySelectorAll:()=>[]},prev=document.getElementById;document.getElementById=()=>box;try{lang='kr';search({value:'zzzzzzzzzz',dataset:{query:'stage'}});return !box.innerHTML.includes('search-group-note')&&box.innerHTML.includes('검색 결과 없음')}finally{document.getElementById=prev}})()"));
console.log('PASS: complete catalog ID coverage, zero-record units and localized search header');

assert(uirun("unitRankCell(null,1).includes('>N/A</span>')&&unitRankCell(null,null)===''&&searchResultMeta('unit',{id:'catalog:99',rank:null}).includes('#N/A')"));
assert(uirun("unitIdentity('キュウべぇ')==='id:301'&&unitIdentity('タンクキュウべぇ')==='id:301'&&unitRanking().every(x=>unitIdentity(x.id)!=='id:293')"));
assert(uirun("[28,29,45,62,140,498,499,500].every(id=>!unitCatalog()['catalog:'+id])"));
console.log('PASS: corrected Tank Kyubey, exclusions, one unranked marker, and empty state transitions');

assert(read('app.js').includes("const nextPositions=[];for(const r of body.querySelectorAll('tr'))"));

// Full user-supplied alias coverage, including unrecorded units and multi-unit collaboration aliases.
const suppliedKoreanAliases=[[17,"자전거"],[19,"샌즈"],[26,"발공"],[26,"발차기공주"],[27,"발공"],[27,"발차기공주"],[60,"조각"],[60,"조각상"],[60,"스테츄"],[63,"운동회"],[63,"납치"],[69,"발공"],[69,"발차기공주"],[70,"고양리맨"],[70,"회사원"],[70,"샐러리맨"],[74,"피쉬더노엘"],[74,"피시더노엘"],[74,"루돌프"],[74,"산타"],[74,"붕어빵"],[77,"드로이드"],[77,"삼성"],[77,"갤럭시"],[77,"이재용"],[78,"우주"],[78,"냐앙소령"],[78,"소령"],[80,"바바리맨"],[81,"알라딘"],[81,"양탄자"],[82,"닌자청"],[82,"닌자주황"],[82,"주황닌자"],[82,"청"],[82,"주황"],[99,"대광거신"],[100,"소녀"],[100,"모솔"],[100,"장미란"],[101,"밀리언아서"],[103,"폭발"],[103,"폭팔"],[108,"페이스북"],[122,"여왕"],[122,"휴일"],[122,"휴가"],[132,"강권"],[141,"꼬맹이 신"],[141,"꼬신"],[141,"신"],[175,"개복치"],[176,"징글"],[179,"뷰티"],[181,"뷰티"],[182,"크크크루"],[182,"쿠쿠크루"],[184,"닌자"],[184,"미스터"],[201,"군악대장"],[201,"떡치기"],[202,"만두"],[209,"꼬히칸"],[213,"버거"],[213,"부거"],[213,"부가"],[260,"탐머"],[299,"마마마"],[300,"마마마"],[301,"큐베"],[303,"급당"],[303,"타코야끼"],[315,"PPAP"],[315,"피코타로"],[317,"피코타로"],[319,"살냥이"],[328,"크래시피버"],[329,"이스터에그"],[340,"불끈"],[340,"빨머"],[340,"빨머유키"],[342,"은혜 갚은"],[342,"은갚고"],[369,"페이트"],[373,"페이트"],[374,"페이트"],[384,"실황 파워풀 프로야구"],[385,"실황 파워풀 프로야구"],[386,"실황 파워풀 프로야구"],[387,"실황 파워풀 프로야구"],[388,"실황 파워풀 프로야구"],[389,"실황 파워풀 프로야구"],[399,"멘토리"],[400,"멘토리"],[400,"이모토"],[402,"에반게리온"],[403,"에반게리온"],[404,"2호기"],[404,"초호기"],[405,"에반게리온"],[418,"광여미"],[419,"포코타"],[419,"포코팡"],[420,"오비스"],[420,"포코팡"],[421,"코코"],[421,"포코팡"],[432,"적극적인 곰"],[432,"쿠마"],[433,"적극적인 곰"],[433,"쿠마"],[437,"초신"],[452,"미냥이"],[452,"현냥이"],[452,"고냥이"],[457,"페이트"],[462,"메필버"],[462,"필버"],[473,"빅쿠리맨"],[474,"빅쿠리맨"],[475,"빅쿠리맨"],[476,"빅쿠리맨"],[477,"빅쿠리맨"],[501,"닌텐도"],[501,"스위치"],[501,"닌텐도 스위치"],[501,"둘이서"],[501,"둘냥"],[504,"대도둑"],[504,"점주"],[507,"슈냥이"],[507,"메냥이"],[507,"아냥이"],[508,"스트리트 파이터"],[509,"스트리트 파이터"],[518,"스트리트 파이터"],[527,"만쥬"],[531,"쿠마"],[531,"네코쿠마"],[531,"냥코쿠마"],[531,"블쿠"],[531,"블랙쿠마"],[531,"좀쿠마"],[553,"치킨"],[557,"빅쿠리맨"],[606,"란마"],[621,"악구가"],[623,"무소유"],[623,"수도승"],[623,"밴드"],[623,"브라스"],[650,"여친"],[651,"철라이온"],[651,"라이온"],[652,"벽"],[652,"고무"],[652,"탱크"],[652,"지우개"],[658,"딸배"],[658,"비각"],[659,"타잔"],[675,"테니스"],[677,"월드 트리거"],[678,"월드 트리거"],[679,"월드 트리거"],[689,"10년"],[695,"살탱크"],[720,"쿠마"],[720,"악쿠마"],[728,"소라크테스"],[728,"소크라테스"],[743,"미친머리"],[743,"타워 오브 서바이버"],[743,"Tower of Saviors"],[744,"타워 오브 서바이버"],[744,"Tower of Saviors"],[745,"타워 오브 서바이버"],[745,"Tower of Saviors"],[752,"바검"],[752,"바람의 검심"],[753,"바검"],[753,"바람의 검심"],[766,"개복치"],[767,"개복치"],[771,"닥터노바"],[776,"견습"],[776,"무사"],[776,"견습무사"],[776,"졸병"],[776,"무사냥이"],[780,"닷지"],[780,"닷지볼"],[780,"닷지볼러"],[780,"볼링"],[785,"살징글"],[795,"바키"],[796,"바키"],[797,"바키"],[798,"바키"],[801,"뉴톤"],[801,"뉴턴"],[808,"소닉"],[813,"개복치"],[813,"게"],[813,"꽃게"],[819,"목수"],[822,"파트너"],[822,"회사원"],[822,"샐러리맨"],[831,"냥코레인저"],[831,"냥코레인져"],[832,"냥코레인저"],[832,"냥코레인져"],[833,"냥코레인저"],[833,"냥코레인져"],[834,"냥코레인저"],[834,"냥코레인져"],[835,"냥코레인저"],[835,"냥코레인져"],[836,"냥코레인저"],[836,"냥코레인져"],[848,"귀칼"],[848,"귀멸의 칼날"],[849,"귀칼"],[849,"귀멸의 칼날"],[851,"신문"],[852,"살라이온"],[852,"살황소"],[852,"살의황소"],[852,"살의라이온"],[852,"살천공"],[852,"살새"],[852,"살의새"],[852,"살의천공"],[854,"다뷘"],[854,"다윈"],[857,"냥코레인저"],[857,"냥코레인져"],[858,"냥코레인저"],[858,"냥코레인져"],[863,"투명인간"],[867,"팩맨"],[867,"블링키"],[868,"팩맨"],[868,"잉키"],[871,"가재"]];
for(const [id,q] of suppliedKoreanAliases){
 assert(uirun("UNIT_SEARCH_ALIASES["+id+"].includes("+JSON.stringify(q)+")"),'missing alias '+id+' '+q);
 for(const locale of ['kr','jp'])assert(uirun("lang="+JSON.stringify(locale)+";searchResults('unit',"+JSON.stringify(q)+").direct.some(x=>unitIdentity(x.id)==='id:"+id+"'&&x.score===0)"),'catalog alias '+id+' '+q+' '+locale);
}
assert(read('style-upgrade.css').includes('row-gap:3px}')&&read('style-upgrade.css').includes('.unit-unranked-mark{font-size:.96em'));
console.log('PASS: all 246 user-provided unit/alias pairs in both locales');

// An explicitly selected empty-string sort is the standard order, not the default slot sort.
assert(uirun("(()=>{const f=labState(),old=f.sort,had=Object.prototype.hasOwnProperty.call(f,'sort');try{for(const [locale,standard,slots] of [['kr','기본 정렬','덱 수 적은 순'],['jp','標準順','少ない枠数順']]){lang=locale;delete f.sort;if(!labPage('combo').includes('<strong>'+standard+'</strong>'))return false;f.sort='slots';if(!labPage('combo').includes('<strong>'+slots+'</strong>'))return false;f.sort='';if(!labPage('combo').includes('<strong>'+standard+'</strong>'))return false;}return labSort([{slots:5},{slots:1}],f.sort??'')[0].slots===5;}finally{if(had)f.sort=old;else delete f.sort;}})()"));
assert(read('lab.js').includes("labSort(matched,f.sort??'')"));
assert(!read('lab.js').includes("k==='sort'&&r.key==='combo'?'slots'"));
console.log('PASS: explicit standard sort label and ordering in both locales');

// All data and local category icons are prepared before entry. External thumbnails load close to the viewport.
assert(!read('index.html').includes('<script src="jdb-translate.js'));
assert(read('index.html').includes('id="site-boot"')&&read('index.html').includes('data-site-loading'));
assert(uirun("(()=>{const f={id:99,icons:{ja:'uni099_s00.png'}};return bootIconFile(f,'kr')==='uni099_s00.png'&&bootIconFile({id:99,icons:{ja:'uni100_s00.png'}},'ja')===''})()"));
assert(uirun("(()=>{const f=bootMergeFamilies({a:{id:1,rarity:0,final:{ja:'x'},icons:{ja:'uni001_f00.png'}}},{a:{id:1,final:{ja:'x'}}});return f.a.rarity===0&&f.a.icons.ja==='uni001_f00.png'})()"));
assert(uirun("(()=>{bootAssetsReady=true;bootAssetUrls.set('sample','blob:sample');try{return bootAssetSrc('sample')==='blob:sample'&&bootAssetSrc('missing')===''&&bootCategorySrc('missing').startsWith('data:image/')}finally{bootAssetsReady=false;bootAssetUrls.clear()}})()"));
assert(uirun("bootAssetList().length===10&&bootAssetList().every(url=>url.startsWith('assets/categories/'))"));
assert(read('app.js').includes('await media;')&&read('app.js').indexOf('await media;')<read('app.js').lastIndexOf('loaded=true;render();'));
console.log('PASS: atomic data snapshot and local category asset manifest');

// Profile fallback is completed during startup, not when a player page opens.
const profileFallbackTest=(async()=>{
 const fake={key:'fixture-profile'};ui.profileFixture=fake;
 const old=uirun("({direct:bootDirectImage,resolve:resolvePlayerAvatar,manifest:avatarManifest})");ui.oldAvatarFixture=old;
 uirun("avatarManifest={'fixture-profile':{image:'https://yt3.googleusercontent.com/test=s900'}};bootDirectImage=async(url)=>{if(url.includes('unavatar.io')){bootAssetUrls.set(url,'blob:profile-fallback');return true}return false};resolvePlayerAvatar=async(p,skip,signal)=>skip?['https://unavatar.io/youtube/fixture?fallback=false']:[];");ui.profileSignal={aborted:false};
 try{
  assert.equal(await uirun("bootLoadPlayer(profileFixture,profileSignal)"),true);
  assert.equal(uirun("bootPlayerImages.get('fixture-profile')"),'blob:profile-fallback');
  assert(uirun("(()=>{bootAssetsReady=true;try{return playerAvatar(profileFixture).includes('blob:profile-fallback')}finally{bootAssetsReady=false}})()"));
 }finally{uirun("bootDirectImage=oldAvatarFixture.direct;resolvePlayerAvatar=oldAvatarFixture.resolve;avatarManifest=oldAvatarFixture.manifest;bootAssetUrls.clear();bootPlayerImages.clear()")}
 console.log('PASS: missing profile image falls back to public account lookup and is retained in startup memory');
})().catch(err=>{console.error(err);process.exitCode=1});
assert(uirun("profileQueue.limit===6&&lookupQueue.limit===2&&profileQueue!==lookupQueue"));
assert(uirun("unitIcon('狂乱ゴム').includes('loading=\"lazy\"')&&unitIcon('狂乱ゴム',true).includes('loading=\"eager\"')"));

// Exercise the actual startup coordinator with a blocked asset load and two simultaneous entry requests.
(async()=>{
 await profileFallbackTest;
 const sources=Object.fromEntries(['data.json','translations.json','unit-families.json','jdb-translations.json','player-avatars.json'].map(name=>[name,JSON.parse(read(name))]));
 ui.bootFixtureSources=sources;
 let releaseAssets,releaseData,releaseVisible;
 const assetsPending=new Promise(resolve=>{releaseAssets=resolve});
 const waitingForData=new Promise(resolve=>{releaseData=resolve});
 const visiblePending=new Promise(resolve=>{releaseVisible=resolve});
 ui.bootTest={reads:[],renders:[],progress:[],finished:0,begin:0,images:0,fonts:0,visible:0,waitingForData,visiblePending,assets(){this.images++;return assetsPending}};
 uirun("loaded=false;startupPromise=null;bootBegin=()=>{bootTest.begin++;bootResetOverall()};bootStatus=(label,done,total,error)=>bootTest.progress.push({label,done,total,error});bootFinish=()=>bootTest.finished++;render=()=>bootTest.renders.push(loaded);bootJson=async(path,validate)=>{bootTest.reads.push(path);await bootTest.waitingForData;const v=bootFixtureSources[path];if(!validate(v))throw Error(path);return v};bootPreloadAssets=()=>bootTest.assets();bootPreloadFonts=async()=>{bootTest.fonts++};bootPrepareVisibleImages=()=>{bootTest.visible++;return bootTest.visiblePending}");
 const source=read('app.js');const start=source.lastIndexOf('function load(){');
 vm.runInContext(source.slice(start,source.lastIndexOf('\nload();')),ui);
 const one=uirun('load()'),two=uirun('load()');assert.equal(one,two);
 assert.equal(ui.bootTest.images,1);assert.equal(ui.bootTest.fonts,1);
 assert.equal(ui.bootTest.reads.length,5);assert.equal(uirun('bootOverall'),0);
 console.log('PASS: local icons and locale fonts start while all five data requests are pending');
 releaseData();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(ui.bootTest.renders,[false]);assert.equal(uirun('loaded'),false);
 assert.equal(ui.bootTest.reads.length,5);assert.equal(new Set(ui.bootTest.reads).size,5);
 releaseAssets();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ui.bootTest.visible,1);assert.equal(ui.bootTest.finished,0);assert(uirun('bootOverall')<100);
 releaseVisible();await one;
 assert.equal(uirun('loaded'),true);assert.deepEqual(ui.bootTest.renders,[false,true]);assert.equal(ui.bootTest.finished,1);
 assert(ui.bootTest.progress.every((v,i,all)=>v.total===100&&(i===0||v.done>=all[i-1].done)));
 assert.equal(ui.bootTest.progress.at(-1).done,100);assert(ui.bootTest.progress.slice(0,-1).every(v=>v.done<100));
 await uirun('load()');assert.equal(ui.bootTest.reads.length,5);assert.equal(ui.bootTest.begin,1);
 console.log('PASS: all startup JSON once, loading gate until assets settle, no repeated startup after entry');
 // A render exception must not re-enter the failing renderer or strand the meter.
 const warnings=[];
 ui.console={...console,warn:(msg,err)=>warnings.push(err.message)};
 uirun("loaded=false;let failPaint=false;render=()=>{if(loaded)failPaint=true;if(failPaint)throw Error('test paint failure')}");
 await uirun('load()');
 assert.deepEqual(warnings,['test paint failure']);
 assert.equal(ui.bootTest.progress.at(-1).error,true);
 assert(uirun('loadError&&!loaded&&!startupPromise'));
 await uirun('render=()=>bootTest.renders.push(loaded);load()');
 assert(uirun('loaded&&!loadError'));
 assert.equal(ui.bootTest.finished,2);
 console.log('PASS: a failed startup render exposes retry and the next attempt reaches home');
})().catch(err=>{console.error(err);process.exitCode=1});

// All icon references must agree, without pinning the test to a cache revision.
const iconHtml=read('index.html');
const iconVersions=[...iconHtml.matchAll(/icon-book\.png\?v=(\d+)/g)].map(m=>m[1]);
const iconManifest=JSON.parse(read('manifest.webmanifest'));
assert(iconVersions.length>=4&&new Set(iconVersions).size===1);
assert(iconManifest.icons.some(icon=>icon.src==='icon-book.png?v='+iconVersions[0]));
assert(iconHtml.includes('>0%</small>'));assert(read('app.js').includes("bootCounter(ratio,error)"));
assert(iconHtml.includes('icon-book-256.png?v=1')&&fs.statSync(path.join(root,'icon-book-256.png')).size<100000);

// Language labels retain a shared font/stroke and move their contrast boundary with the thumb.
const languageCss=read('style-upgrade.css');
assert(languageCss.includes('color:var(--muted);-webkit-text-stroke:var(--language-label-stroke)'));
assert(!languageCss.includes('#language-toggle>button::before'));
assert(!read('app.js').includes('startViewTransition')&&!languageCss.includes('theme-fade'));
assert(read('app.js').includes('enterVisiblePage();')&&read('app.js').includes("(reason==='language'?4:12)"));
assert(languageCss.includes('html[data-theme="dark"] #language-toggle{--language-label-stroke:.56px}'));
assert(languageCss.includes('opacity:1;transition:none;animation:none;-webkit-tap-highlight-color:transparent;'));
assert(languageCss.includes('transition:clip-path var(--language-slide)')&&languageCss.includes('#language-toggle::before{transition:transform var(--language-slide)}'));
assert(!/html\[lang="ja"\]\[data-theme="dark"\] .controls .language button/.test(languageCss));

// Large lists remain complete; selected filters are applied before mounting.
assert(uirun(`(()=>{const r={view:'units',key:'',star:''},f=labState(r),old=f.category;try{f.category=[];if(labUnitRanking()!==unitRanking())return false;f.category=['塔'];const m=new Map();for(const x of records)if(validRecord(x)&&x.category==='塔')for(const u of recordUnitKeys(x.units).filter(isUnit))m.set(u,(m.get(u)||0)+1);const ranked=labUnitRanking();return ranked.length===units.size&&ranked.every(x=>x.entry.count===(m.get(x.id)||0))&&unitPage().includes('unit-ranking-table')}finally{f.category=old}})()`));
assert(uirun(`(()=>{const p=players[0],r={view:'player',key:p.key,star:''},f=labState(r),old={...f};try{clearRenderCache();f.category=[];f.sort='recent';const initial=cachedPageMarkup(r,()=>playerDetail(p.key));if(!initial.includes('data-record-count="'+p.posts.length+'"'))return false;f.category=['塔'];const expected=labSort(p.posts.filter(x=>labMatches(x,f)),f.sort||'recent');const filtered=cachedPageMarkup(r,()=>playerDetail(p.key));return filtered.includes('data-record-count="'+expected.length+'"')&&playerRecordSource(expected).rows(0,STAGE_RANK_BATCH).every(row=>filtered.includes(row))&&labPlayerPosts(p,f).length===expected.length}finally{Object.keys(f).forEach(k=>delete f[k]);Object.assign(f,old);clearRenderCache()}})()`));
assert(!read('lab.js').includes("labRank()"));
assert(read('lab.js').includes('labInitialDetail(c,r)'));
assert(read('style-upgrade.css').includes('.player-ranking-table .player-avatar,.stage-record-cards .unit-icon-frame{content-visibility:auto}'));
console.log('PASS: complete lists, prefiltered player/unit markup, filter-aware cache and fixed-size image containment');

// Progressive DOM: each page mounts only a bounded initial batch; full sources preserve ordering.
assert(uirun(`(()=>{const sources=[unitRankSourceForPage(),playerRankSourceForPage('all'),playerDetailSource(players[0].key,{}).source,unitDetailSource([...units.keys()][0],{}),categoryDirectorySource(categories[0])];return sources.every(s=>{const full=s.rows(0,s.length),parts=[];for(let i=0;i<s.length;i+=s.batch)parts.push(...s.rows(i,s.batch));return full.length===s.length&&full.every((row,i)=>row===parts[i])})})()`));
assert(uirun(`(()=>{const s=unitRankSourceForPage(),html=unitPage();return s.length>40&&html.includes('data-stage-rank-count="40"')&&html.includes('data-stage-rank-more')&&s.rows(0,40).every(row=>html.includes(row))&&!html.includes(s.rows(40,1)[0])})()`));
assert(uirun(`(()=>{const s=playerRankSourceForPage('all'),old=region;try{region='all';return s.length>40&&playerPage().includes('data-stage-rank-count="40"')&&s.rows(0,40).every(row=>playerPage().includes(row))}finally{region=old}})()`));
assert(uirun(`(()=>{const key=[...units].sort((a,b)=>b[1].stages.size-a[1].stages.size)[0][0],s=unitDetailSource(key,{});return s.length>40&&unitDetail(key).includes('data-stage-rank-count="40"')&&s.rows(0,40).every(row=>unitDetail(key).includes(row))})()`));
assert(uirun(`(()=>{let html='';const s=unitRankSourceForPage(),host={isConnected:true,dataset:{listKind:'unit-ranking-table',stageRankCount:'40'},querySelector:k=>k==='tbody'?{insertAdjacentHTML:(where,value)=>{html=value}}:null};progressiveSources.set(host,s);appendStageRankRows(host);return host.dataset.stageRankCount==='80'&&html===s.rows(40,40).join('')})()`));
assert(read('app.js').includes('app.querySelector(progressiveSelector)?.dataset.stageRankCount')&&read('app.js').includes('appendStageRankRows(rankTable,s.rankCount-count)'));
assert(read('lab.js').includes('resetProgressiveTable(host,source,2,n)')&&read('lab.js').includes('resetProgressiveTable(host,source,4,n)'));
console.log('PASS: progressive unit/player rankings, detail rows, full data ordering, incremental append and history count');


assert(uirun(`(()=>{const html=back('units','',title('units'));return (html.match(/class="back-chevron"/g)||[]).length===2&&(html.match(/class="back-label"/g)||[]).length===2&&rankPage().includes('<th><span class="deck-reference-label">'+hanText(countText())+'</span></th>')&&playerDetail(players[0].key).includes('<th><span class="deck-reference-label">'+hanText(countText())+'</span></th>')})()`));
console.log('PASS: independently styled back labels and original intrinsic table headings');

assert(uirun(`playerDetail(players[0].key).includes('<span class="date-reference-label"><span>'+hanText(dateText())+'</span></span>')`));

// Verify that a zoomed date heading tracks the actual date, not a guessed width.
assert(uirun(`(()=>{let shift=0,selected;const label={style:{getPropertyValue:()=>shift+'px',setProperty:(_,v)=>{shift=parseFloat(v)}},getBoundingClientRect:()=>({width:60})},date={textContent:'26/03/27'},host={querySelector:()=>label,querySelectorAll:()=>[date]};const prevRange=document.createRange,prevStyle=globalThis.getComputedStyle;document.createRange=()=>({selectNodeContents:n=>{selected=n},getBoundingClientRect:()=>({left:selected===date?400:375+shift*1.5,width:100})});globalThis.getComputedStyle=()=>({width:'40px'});try{alignPlayerDateHeading(host);const first=shift;alignPlayerDateHeading(host);return Math.abs(first-25/1.5)<.001&&first===shift}finally{document.createRange=prevRange;globalThis.getComputedStyle=prevStyle}})()`));

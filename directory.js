'use strict';
function stageIdentity(r){
 const key=stageKey(r),fixed=Reference.encounters[key];
 const match=window.NogachaJDBResult?.meta?.stages?.[key];
 const [id,index]=fixed||[match?.id,match?.index];
 if(!Number.isInteger(id)||!Number.isInteger(index)||id<0||index<0)return null;
 // A shared stage title may identify a different map. Use its parent for the event window.
 const mapId=window.NogachaJDBResult?.meta?.maps?.[r.map]?.id;
 const parent=id>=4000&&id<5000&&Number.isInteger(mapId)?mapId:id;
 return {id,index,parent};
}
const mapGroups=new Map();
function defineGroup(category,key,ids,ko,ja,en){
 const group={category,key,label:()=>tr(ko,ja,en)};
 for(const id of ids)mapGroups.set(category+'|'+id,group);
}
const betweenIds=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
for(const [primary,other,ko,ja,en] of [
 [1095,1196,'단죄천사 쿠오리넬','断罪天使クオリネル','Cruel Angel Clionel'],
 [1117,1199,'반야아왕','般若我王','Hannya'],
 [1119,1201,'여왕벌','森の蜜子','Queen B'],
 [1128,1205,'죽은 뚱땡이','亡者デブウ','Daboo of the Dead'],
 [1158,1207,'치와와 백작','チワワン伯爵','King Wahwah'],
 [1177,1214,'꿈꾸는 맥','ユメミちゃん','Bakoo'],
 [1215,1433,'초신성 텟사','超新星テッサー',"Puffsley's Comet"],
 [1217,1296,'오카메왕','阿亀我王','Masked Okame'],
 [1219,1381,'성자 뚱땡이','聖者ポプウ','Heavenly Herald Papuu'],
 [1220,1383,'태고의 왕비','太古の蜜江','Queen Mother V'],
 [1226,1243,'가아아파 Jr.','かわわっぱJr.','Kappy Jr.'],
 [1229,1338,'기라성 페로','綺羅星ペロ','Everlord Wanwan'],
 [1231,1393,'사령요정 쿠오리넴','死霊妖精クオリネム','Death Angel Z-Onel'],
 [1232,1375,'도레미양','ドレミちゃん','Doremi'],
 [1272,1404,'조종당하는 고양이 여왕','操られしネコ女王','Possessed Empress']
])defineGroup('降臨','boss-'+primary,[primary,other],ko,ja,en);
defineGroup('降臨','mega',[1340,1348,1391,1406,1421],'대강림','大降臨','Brutal Advents');
defineGroup('降臨','cyclones',[1014,1169,1015,1172,1016,1176,1039,1185,1043,1187,1066,1193,1096,1195,1122,1198,1157,1203,1189,1247,1259,1342],'사이클론','サイクロン','Cyclones');
defineGroup('強襲','colossus',[24020,24027,24034,24035,24037,24038,24061,24065],'초생명체 강습','超生命体強襲','Colossus Gauntlets');
defineGroup('強襲','monthly',[24032,24039,24043,24046,24050,24015,24017,24021,24023,24025,24028,24030,24033,24040,24044,24047,24051,24016,24018,24022,24024,24026,24029,24031],'월별 강습','月別強襲','Monthly Gauntlets');
defineGroup('強襲','holiday',[24012,24045,24014,24058,24049],'시즌 강습','季節の強襲','Seasonal Gauntlets');
defineGroup('強襲','blitz',[1287,1289,1336,1349],'속성별 강습','属性別強襲','Trait Gauntlets');
defineGroup('開眼','crazed',[...betweenIds(1017,1025),1161,1208],'광란','狂乱','Crazed Cats');
defineGroup('開眼','manic',betweenIds(1102,1110),'대광란','大狂乱','Manic Cats');
defineGroup('開眼','brainwashed',[...betweenIds(1350,1358),1376],'극악','極悪','Brainwashed Cats');
defineGroup('開眼','lil',[...betweenIds(1130,1138),1339],'꼬맹이 각성 및 시련','ちび開眼と大試練',"Li'l Cats");
defineGroup('開眼','special',[...betweenIds(1045,1058),1143,1148,1337,1384],'EX 각성','EXキャラ開眼','Special Cat Awakening');
defineGroup('開眼','monthly',betweenIds(1083,1094),'월별 각성','月別キャラ開眼','Monthly Cat Awakening');
defineGroup('開眼','trials',[1394,1395],'본능 해방의 길','大試練','Talent Trials');
defineGroup('塔','towers',[7000,7010,7006],'냥코탑','にゃんこ塔','Cat Towers');
defineGroup('塔','citadels',[7001,7002,7003,7004,7005,7007,7008,7009],'속성별 별탑','にゃんこ別塔','Citadels');
defineGroup('超獣','regions',[31000,31001,31002],'초수 토벌','超獣討伐','Behemoth Culling');
defineGroup('他','maps',betweenIds(25000,25099),'발굴 지도','発掘地図','Enigma Stages');
defineGroup('他','dojo',betweenIds(37000,37050),'냥코 도장 검정','にゃんこ道検定','Catclaw Championships');
defineGroup('他','fruit',[1162,1222,1274],'개다래','マタタビ','Catfruit');
defineGroup('他','xp',[1059,1124,1155,1319],'경험치','ゲリラ経験値','XP Stages');
defineGroup('他','challenges',[1111,1112,1114,1069,1120,1190],'사이클론 및 카니발','サイクロンとカーニバル','Cyclones & Carnivals');
defineGroup('他','relay',[1251,1252,1253,1305,1306,1307,1377,1378,1379],'연속 강림','連続降臨','Double Advents');
defineGroup('他','duel',[24053,24054],'결투 및 태그','決闘とタッグ','Duels & Tag Battles');
defineGroup('他','season',[1234,1235,1236,1237,1410,1320,1321,1325],'시즌 이벤트','季節イベント','Seasonal Events');
defineGroup('他','zombie',[22000,22001,22002,38000],'좀비 습격','ゾンビ襲撃','Zombie Outbreaks');
defineGroup('コラボ','sonic',[27023],'소닉 더 헤지혹','ソニック・ザ・ヘッジホッグ','Sonic the Hedgehog');
defineGroup('他','legend-ex',[48,13035,13048],'레전드 EX','レジェンドEX','Legend EX');
for(const [key,ids,ko,ja,en] of [
 ['merc',[2007,2008,2085,2086,2047,27004],'메르크 스토리아','メルクストーリア','Merc Storia'],
 ['city',[2166,2168,2169,2170,2167,2204,27000],'소멸도시','消滅都市','Shoumetsu Toshi'],
 ['dragon',[2078,27011],'캐슬앤드래곤','城とドラゴン','Castle & Dragon'],
 ['madoka',[2173,2220,2221,2222,27009,2178],'마법소녀 마도카☆마기카','魔法少女まどか☆マギカ','Puella Magi Madoka Magica'],
 ['fate',[2053,2054,2055,2056,2198,2087,27014,27026],'Fate/stay night','Fate/stay night','Fate/stay night'],
 ['eva',[2066,2227,2228,2102,2208,27007,27024,2209],'에반게리온','エヴァンゲリオン','Evangelion'],
 ['bikkuri',[2095,27002,27003],'빅쿠리맨','ビックリマン','Bikkuriman'],
 ['sf',[2262,2137,2193],'스트리트 파이터','ストリートファイター','Street Fighter'],
 ['miku',[2127,2128,2163,27005],'하츠네 미쿠','初音ミク','Hatsune Miku'],
 ['ranma',[2164,2165,27012],'란마 ½','らんま1/2','Ranma ½'],
 ['kenshin',[2273,2274,2275,2276,27017],'바람의 검심','るろうに剣心','Rurouni Kenshin'],
 ['baki',betweenIds(27018,27022),'한마 바키','範馬刃牙','Baki Hanma'],
 ['demon',[2268,2269,27025],'귀멸의 칼날','鬼滅の刃','Demon Slayer']
])defineGroup('コラボ',key,ids,ko,ja,en);

function mapFamily(r){
 const id=stageIdentity(r)?.parent;
 return mapGroups.get(r.category+'|'+id);
}
function categoryGroups(c,entries){
 const result=new Map();
 for(const [key,ids] of entries){
  const r=stages.get(ids[0]).row,group=mapFamily(r),id=group?.key||key;
  if(!result.has(id))result.set(id,{group,key,ids,count:0});
  // A group opens a list of maps. A map opens its distinct stages.
  result.get(id).count++;
 }
 return listSource([...result.values()],({group,key,ids,count})=>group?
  directoryEntry(href('group',c,group.key),group.label(),count,null,true):mapEntry(key,ids));
}
function groupMaps(c,group){
 const entries=[...maps].filter(([,ids])=>{const r=stages.get(ids[0]).row;return r.category===c&&mapFamily(r)?.key===group});
 if(c==='強襲'&&group==='monthly')entries.sort((a,b)=>parseInt(stageMonth(a))-parseInt(stageMonth(b)));
 function stageMonth(entry){return stages.get(entry[1][0]).row.map.match(/\d+/)?.[0]||99}
 return listSource(entries,([key,ids])=>mapEntry(key,ids));
}
function directoryGroup(c,key){
 return [...mapGroups.values()].find(g=>g.category===c&&g.key===key);
}
function groupPage(c,key){
 const group=directoryGroup(c,key);
 return back('category',c,catLabel(c))+(group?heading(group.label(),true)+progressiveDirectory('group-directory',groupMaps(c,key)):none());
}
function mapBreadcrumb(r){
 const group=mapFamily(r);
 return group?back('group',r.category,group.label(),group.key):back('category',r.category,catLabel(r.category));
}
function previewUnits(record){
 const units=recordUnitKeys(record.units||[]);
 if(!units.some(isUnit)){
  const n=/^\d+$/.test(String(record.slots))?Math.min(10,Math.max(1,Number(record.slots))):1;
  return Array.from({length:n},()=>'不明');
 }
 return units;
}
function previewLineup(best){
 if(!best)return '';
 const team=previewUnits(best),scroll=team.length>3;
 const label=esc(team.map(unitLabel).join(' · '));
 return '<span class="preview-team'+(scroll?' has-more fade-end':'')+'" title="'+label+'"'+
  (scroll?' tabindex="0"':'')+' role="group" aria-label="'+label+'">'+team.map(u=>unitIcon(u)).join('')+'</span>';
}
function previewEntry(key,star){
 const {g,selected}=stageSelection(key,star),r=g.row;
 const best=[...g.crowns.get(selected)].sort((a,b)=>a.slots-b.slots||Number(labProven(b))-Number(labProven(a))||b.units.filter(isUnit).length-a.units.filter(isUnit).length)[0];
 const count=best?slotLabelFor(best.slots):'—';
 // Keep a real, full-height link under the row, but never make the
 // horizontal scroll surface part of a draggable link on WebKit.
 return '<div class="entry stage-preview"><a class="preview-title" href="'+esc(href('stage',key,selected))+'"><span class="preview-stage scroll-name">'+
  hanText(stageLabel(r))+'</span></a>'+previewLineup(best)+'<b class="preview-count">'+esc(count)+'</b></div>';
}

// The moving indicator stays mounted while only the underlying results change.
function choiceStrip(cls,label,items,current,attr,format){
 const index=items.indexOf(current);
 return '<div class="schedule-tabs '+cls+'" role="group" aria-label="'+esc(label)+'" style="--choices:'+items.length+';--choice:'+Math.max(0,index)+'">'+
  items.map((value,i)=>'<button type="button" '+attr+' value="'+esc(value)+'" aria-pressed="'+(index===i)+'"'+
   (cls.includes('crown-picker')?' aria-label="'+esc(crownLabel(value))+'"':'')+'>'+format(value)+'</button>').join('')+'</div>';
}
function moveChoice(button){
 const group=button.parentElement;
 const buttons=[...group.children];
 group.style.setProperty('--choice',buttons.indexOf(button));
 for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
}
function crownPicker(cls,levels,current){
 if(levels.length<2)return '';
 return choiceStrip('crown-picker '+cls,tr('왕관 선택','冠の選択'),levels,current,'data-crown',
  n=>crownIcon+'<span>'+n+'</span>');
}
function mountMapPicker(content,route){
 const strip=content.querySelector('.map-crowns');
 if(!strip)return;
 strip.addEventListener('click',e=>{
  const b=e.target.closest('[data-crown]');
  if(!b||b.getAttribute('aria-pressed')==='true')return;
  const selected=+b.value;
  labState(route).mapCrown=selected;
  moveChoice(b);
  stopStageRankLoading();
  const old=content.querySelector('[data-list-kind="map-directory"]');
  old.outerHTML=progressiveDirectory('map-directory',mapDirectorySource(route.key,selected));
  const list=content.querySelector('[data-list-kind="map-directory"]');
  observeStageRanking(list);
  animateFreshItems(list.children);
  rememberPage({...route,star:String(selected)});
 });
}

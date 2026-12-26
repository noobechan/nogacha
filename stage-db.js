'use strict';
const StageDB=(()=>{
 const roots={0:'N',1:'S',2:'C',4:'E',7:'V',13:'NA',22:'2Z',24:'A',25:'H',27:'CA',31:'Q',34:'ND',37:'G',38:'2Z_Inv'};
 const path=id=>roots[Math.floor(id/1000)]+'/'+id%1000;
 const url=(ref,cc)=>'https://jarjarblink.github.io/JDB/map.html?cc='+cc+'&id='+ref.id+'&stage='+ref.index;
 const lines=s=>s.replace(/^\uFEFF/,'').split(/\r?\n/);
 const csv=s=>lines(s).map(l=>l.split('//')[0].trim().replace(/[,\s]+$/,'')).filter(l=>/^-?\d/.test(l)).map(l=>l.split(',').map(Number));
 function mapBundle(bundle,index){
  const files=Object.entries(bundle.files||{});
  const map=files.find(([k])=>/\/(?:MapStageData|stageNormal)/.test(k))?.[1];
  const stage=files.find(([k])=>/\/stage(?!Normal)/.test(k)&&Number(k.match(/_(\d+)\.csv$/)?.[1])===index)?.[1];
  if(!map||!stage)throw Error('Missing stage CSV');
  const header=csv(map),[castle,field,...rows]=csv(stage),stats=header[index+2];
  if(!stats||!field||field.length<6||!castle)throw Error('Incomplete map');
  return {map:header.slice(0,2),stats,castle,field,enemies:rows.filter(e=>e.length>=9&&e[0]>1)};
 }
 function shared(bundle,cc){
  const files=bundle?.files||{},val=f=>Object.entries(files).find(([k])=>k.endsWith('/'+f))?.[1]||'';
  const delimiter=cc==='ja'?',':'|';
  const json=f=>JSON.parse(val(f)||'{}').MapID||{};
  const strings=new Map(lines(val('localizable.tsv')).filter(x=>/^(?:stage_restriction_charagroup_|SpecialRule)/.test(x)).map(l=>l.split('\t')));
  const exNames=lines(val('StageName_RE_'+(cc==='kr'?'ko':cc)+'.csv')).map(l=>l.split(delimiter));
  return {strings,exNames,opts:gameOptions(val('Map_option.csv')),limits:csv(val('Stage_option.csv')),items:lines(val('GatyaitemName.csv')).map(l=>l.split(delimiter)[0].trim()),
    unlocks:new Map(lines(val('MapStageLimitMessage.csv')).filter(Boolean).map(l=>{const [id,...text]=l.split(delimiter);return [+id,text.filter(Boolean).join(cc==='ja'?'':' ')]})),
    drops:new Map(csv(val('drop_chara.csv')).map(([item,,id])=>[item,id])),
    ex:csv(val('EX_group.csv')),lottery:csv(val('EX_lottery.csv')),requirements:csv(val('PlayStageLimit.csv')),
    materials:csv(val('DropItem.csv')),clear:json('MapStageDataClearCountReward.json'),rules:json('SpecialRulesMap.json'),score:json('ScoreBonusMap.json')};
 }
 function extraStages({shared,castle,ref:{id,index}}){
  const results=[];
  function add(map,stage,rate){
   if(!(map>=4000&&map<5000&&stage>=0&&rate>0))return;
   const name=shared.exNames[map-4000]?.[stage]?.trim();
   results.push({map,stage,name,rate});
  }
  const [, ,chance,map,start,end]=castle;
  if(chance>0&&end>=start&&end-start<100){
   for(let n=start;n<=end;n++)add(4000+map,n,chance/(end-start+1));
  }
  for(const row of shared.ex){
   if(row[1]!==id||row[2]!==index)continue;
   let remaining=100;
   for(let i=3;i+1<row.length;i+=2){
    const [m,s]=shared.lottery[row[i]]||[],rate=remaining*row[i+1]/100;
    add(m,s,rate);
    remaining-=rate;
   }
  }
  return results;
 }
 // Stage reward IDs below 30 use the stageDropItemID column of Gatyaitembuy.csv.
 const dropRows={11:20,12:21,13:22,14:24,15:25,16:23,17:26,18:27,19:28,20:29,21:45,22:46,23:47,24:48,25:49,26:75};
 function orbName(id){
  const n=id-30000,i=Math.floor(n/5);
  if(n<0||i>40)return '';
  const traits=tr(['빨간 적','떠있는 적','검은 적','메탈','천사','에이리언','좀비','악마','고대종'],
   ['赤い敵','浮いてる敵','黒い敵','メタル','天使','エイリアン','ゾンビ','悪魔','古代種'],
   ['Red','Floating','Black','Metal','Angel','Alien','Zombie','Aku','Relic']);
  const kinds=tr(['대미지 업','대미지 경감','엄청 강하다 강화','초 대미지 강화','맷집 강화'],
   ['ダメージアップ','ダメージ軽減','めっぽう強い強化','超ダメージ強化','打たれ強い強化'],
   ['Damage Up','Defense Up','Strong Up','Massive Damage Up','Resistant Up']);
  const type=i<13?Math.floor((i+(i>=6?1:0))/2):i<31?[0,1,2,4,5,6][Math.floor((i-13)/3)]:7+Math.floor((i-31)/5);
  const effect=i<13?(i+(i>=6?1:0))%2:i<31?2+(i-13)%3:(i-31)%5;
  return tr('본능옥','本能玉','Talent Orb')+' · '+traits[type]+' · '+kinds[effect]+' '+('DCBAS'[n%5]);
 }
 function spawn(row,scale,castleId,crown){
  const [enemy,count,first,lo,hi,hp,front,back,boss,power=100,score,attack,relative,kills]=row;
  return {enemy,count,first:relative===1?-Math.abs(first):first,lo,hi,hp,front,back,boss,
   health:Math.floor(power*scale/100),attack:Math.floor((attack||power)*(castleId===enemy&&crown>1?100:scale)/100),score,kills};
 }
 function details(s){
  const all=JSON.parse(s);
  if(!Array.isArray(all)||all.length<500)throw Error('Invalid stage index');
  return new Map(all.map(r=>[r.mapid_num*1000+r.stageid,r]));
 }
 async function fetchStage(ref,cc){
  if(!roots[Math.floor(ref.id/1000)])throw Error('Unknown map');
  const id=ref.id,index=ref.index;
  const [bundle,sharedData,names,summary,detail]=await Promise.all([
   gameData(cc,'MapData/'+path(id)+'.json'),
   gameData(cc,'MapData/_shared.json',s=>shared(JSON.parse(s),cc)),
   gameData(cc,'resLocal/Enemyname.tsv',s=>lines(s).map(x=>x.split('\t')[0].trim())),
   gameData(cc,'map_summary.json'),gameData(cc,'stage_detail.json',details).catch(()=>new Map())
  ]);
  if(!summary[id]||summary[id].n<=index)throw Error('Not released');
  const row=detail.get(id*1000+index),info=mapBundle(bundle,index);
  const hasUnit=(row?.drop||[info.stats.slice(5,8)]).some(([,item])=>item>=1000&&item<11000);
  const forms=hasUnit?await gameData(cc,'UnitData/search.json',s=>new Map(JSON.parse(s).map(u=>[u.id,u.forms.map(f=>f.valid?f.name:'')]))).catch(()=>null):null;
  return {...info,cc,ref,names,forms,shared:sharedData,detail:row,difficulty:summary[id].d?.[index],opts:sharedData.opts[id]||[]};
 }
 async function load(ref,cc){
  try{return await fetchStage(ref,cc)}
  catch(e){if(cc==='ja')throw e;return fetchStage(ref,'ja')}
 }
 return {load,url,path,mapBundle,shared,details,spawn,dropRows,extraStages,orbName};
})();
function stageInfoPage(key,star){
 const selection=stageSelection(key,star);if(!selection)return none();
 const {g,selected}=selection,r=g.row;
 return back('stage',key,tr('공략 기록','攻略記録','Clear records'),selected)+
  `<div class="unit-detail-hero stage-detail-hero db-title"><span class="stage-detail-icon">${stageIcon(r)}</span><div class="unit-detail-copy"><small>${esc(mapLabel(r))}</small>${heading(stageLabel(r),true)}</div></div>`+
  `<section id="stage-db" aria-busy="true"><p class="lab-muted" role="status">${tr('스테이지 정보를 불러오는 중…','ステージ情報を読み込み中…','Loading stage details…')}</p></section>`;
}
async function hydrateStageInfo(content,key,star){
 const host=content.querySelector('#stage-db'),selection=stageSelection(key,star);
 if(!host||!selection)return;
 const ref=stageIdentity(selection.g.row),wanted=lang==='jp'?'ja':lang;
 try{
  if(!ref)throw Error('No mapping');
  const data=await StageDB.load(ref,wanted);
  if(!host.isConnected)return;
  renderStageInfo(host,data,selection,wanted);
 }catch(_){
  if(!host.isConnected)return;
  host.innerHTML=`<div class="lab-panel"><p>${ref?tr('데이터를 가져올 수 없습니다.','データを取得できません。','Unable to load this stage.'):tr('DB에서 일치하는 스테이지를 찾지 못했습니다.','対応するステージが見つかりません。','No matching stage in the database.')}</p>
  <button class="lab-action" type="button">${tr('다시 시도','再試行','Retry')}</button>
  <a class="db-source" href="${esc(ref?StageDB.url(ref,'ja'):'https://jarjarblink.github.io/JDB/map_search.html')}" rel="noopener" target="_blank">JDB ↗</a></div>`;
  host.querySelector('button').onclick=()=>{host.setAttribute('aria-busy','true');renderPreservingSearch()};
 }finally{host.setAttribute('aria-busy','false')}
}
function renderStageInfo(host,d,selection,wanted){
 const {ref,opts,cc,field,stats,castle,shared,detail}=d,{id,index}=ref;
 const number=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—';
 const yes=tr('있음','あり','Yes'),no=tr('없음','なし','No');
 const panel=(title,inner)=>`<section class="lab-panel lab-standard db-panel"><h2>${esc(title)}</h2>${inner}</section>`;
 const kv=rows=>'<dl class="db-stats">'+rows.filter(a=>a&&a[1]!=null).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
 const lines=rows=>'<ul class="db-lines">'+rows.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>';
 const selectable=Math.max(1,Math.min(4,opts[1]||1));
 let crown=Math.min(selection.selected,selectable),frames=false;
 const range=(a,b)=>a===b||b==null?String(a):a+'–'+b;
 const t=value=>frames?(value*2)+'F':Number((value/15).toFixed(2))+'s';
 const timeRange=(a,b)=>a===b?t(a):t(a)+'–'+t(b);
 const names=n=>d.names[n-2]||'#'+(n-2);
 const starOptions=Array.from({length:selectable},(_,i)=>`<button type="button" data-db-star="${i+1}" aria-pressed="${i+1===crown}">${esc(crownLabel(i+1))}</button>`).join('');
 const mult=n=>opts[2+n]||100;
 const enemy=tr('적','敵','Enemy');
 const rarity=lang==='kr'?['기본','EX','레어','슈퍼 레어','울트라 슈퍼 레어','레전드 레어']:lang==='jp'?['基本','EX','レア','激レア','超激レア','伝説レア']:['Normal','Special','Rare','Super Rare','Uber Rare','Legend Rare'];
 function restrictions(){
  const result=[];
  for(const [m,s,stage,mask,cap,line,min,max,group] of shared.limits){
   if(m!==id||(s!==-1&&s!==crown-1)||(stage!==-1&&stage!==index))continue;
   if(mask>0)result.push(tr('등급','レア度','Rarity')+' · '+rarity.filter((_,i)=>mask&(1<<i)).join(' / '));
   if(cap)result.push(tr('출격 제한','出撃制限','Deployment limit')+' · '+cap);
   if(line)result.push(tr('편성 줄 수','編成列数','Lineup rows')+' · '+line);
   if(min||max)result.push(tr('생산 비용','生産コスト','Cost')+' · '+(min||0)+'–'+(max||'∞'));
   if(group>0)result.push(tr('편성 그룹','編成グループ','Unit group')+' · '+(shared.strings.get('stage_restriction_charagroup_'+group)||'#'+group));
  }
  const requirements=new Set(d.map[0].slice(3,5).filter(n=>n>=0));
  for(const [m,stage,key] of shared.requirements)if(m===id&&stage===index)requirements.add(key);
  for(const key of requirements)result.push(shared.unlocks.get(key)||tr('개방 조건','解放条件','Unlock condition')+' #'+key);
  const rule=shared.rules[id],special=shared.strings.get(rule?.RuleExplanationLabel);
  if(special)result.push(special.replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,''));
  if(ref.parent!==id)result.push(tr('선행 맵 클리어 후 EX 진입','先行マップクリア後にEXへ','Clear the parent map to enter EX'));
  if(opts[11]>0)result.push(tr('재도전 간격','再挑戦間隔','Cooldown')+' · '+opts[11]+tr('분','分',' min'));
  if(opts[14])result.push(tr('클리어 후 숨김','クリア後非表示','Hidden after clearing'));
  if(castle[1])result.push(tr('컨티뉴 불가','コンティニュー不可','No continues'));
  return result.length?lines(result):'<p>'+no+'</p>';
 }
 function enemyTable(){
  const header=[enemy,tr('배율','倍率','Multiplier'),tr('수','数','Count'),tr('성 체력','城体力','Base HP'),tr('첫 등장','初登場','First spawn'),tr('재등장','再登場','Respawn'),tr('레이어','レイヤー','Layer'),tr('처치 수','撃破数','Kills')];
  const entries=d.enemies.map(row=>StageDB.spawn(row,mult(crown),field[6],crown));
  if(entries.some(x=>x.attack!==x.health))header[1]=tr('체력 / 공격력','体力 / 攻撃力','HP / Attack');
  const showScore=entries.some(x=>x.score);
  if(showScore)header.push(tr('기본 점수','基礎点','Base score'));
  const rows=entries.map(({enemy:e,count,first,lo,hi,hp,front,back,boss,health,attack,kills,score})=>{
   const multi=health+'%'+(attack!==health?' / '+attack+'%':'');
   const href='https://jarjarblink.github.io/JDB/t000.html?cc='+cc+'&unit='+(e-2);
   const name=`<a target="_blank" rel="noopener" href="${esc(href)}">${esc(names(e))}</a>`;
   const firstCell=(boss?'<small class="boss">BOSS</small> ':'')+name;
   const data=[multi,count||'∞',hp+'%',t(first),count===1?'—':timeRange(lo,hi),range(front,back),kills||'—'];
   if(showScore)data.push(number(score||0));
   return '<tr><th scope="row">'+firstCell+'</th>'+data.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>';
  });
  return `<div class="db-table-wrap" tabindex="0"><table><thead><tr>${header.map(x=>'<th>'+esc(x)+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
 }
 function itemName(item){
  if(item>=30000)return StageDB.orbName(item)||tr('본능옥','本能玉','Talent Orb')+' #'+item;
  const evolution=item>=10001&&item<11000;
  const cid=evolution?item-10001:shared.drops.get(item);
  if(cid!=null&&cid>=0){
   const entry=unitRepresentatives.get('id:'+cid);
   const name=d.forms?.get(cid)?.[evolution?2:0]||(entry?unitLabel(entry):tr('캐릭터','キャラ','Unit')+' #'+cid);
   return name+(evolution?tr(' · 3단 진화',' · 第3形態',' · True Form'):'');
  }
  return shared.items[StageDB.dropRows[item]??item]||tr('아이템','アイテム','Item')+' #'+item;
 }
 const pct=n=>Number(n.toFixed(3))+'%';
 const material=shared.materials.find(a=>a[0]===id);
 function materialDrops(){
  if(!material)return '';
  const advanced=id>=34000,first=advanced?22:14,weights=material.slice(first,first+8);
  const total=weights.reduce((a,b)=>a+b,0),miss=material[13]||0;
  const draws=Math.floor(material[crown]*material[5+index]);
  if(!total||!draws)return '';
  const items=[tr('추첨 횟수','抽選回数','Draws')+' · '+draws];
  weights.forEach((n,i)=>{
   if(n>0)items.push(itemName(advanced?187+i:i===7?140:85+i)+' · '+pct((100-miss)*n/total));
  });
  if(miss)items.push(tr('미획득','ハズレ','No drop')+' · '+pct(miss));
  return panel(tr('재료 드롭','素材ドロップ','Material drops'),lines(items));
 }
 function rewards(){
  const list=[],drops=detail?.drop||[stats.slice(5,8)];
  for(const [chance,item,qty] of drops){
   if(chance<=0||item<0||!qty)continue;
   const total=drops.reduce((n,a)=>n+a[0],0);
   const rate=[-3,-4].includes(stats[8])?pct(100*chance/total):pct(chance);
   list.push(itemName(item)+' × '+number(qty)+' · '+rate);
  }
  for(const [score,item,qty] of detail?.time||[])list.push(tr('스코어 ','スコア ','Score ')+number(score)+' · '+itemName(item)+' × '+qty);
  const bonuses=shared.clear[id]?.[index]?.data||[];
  bonuses.forEach(({DropItemID:item,Quantity:qty},i)=>{if(item>=0&&qty)list.push(tr((i+1)+'회 클리어',(i+1)+'回クリア','Clear '+(i+1))+' · '+itemName(item)+' × '+qty)});
  return list.length?lines(list):'<p>'+no+'</p>';
 }
 function draw(){
  const additional=detail?.tokusyuZyoken||{};
  const general=[
   [tr('통솔력','統率力','Energy'),number(stats[0])],
   [tr('난이도','難易度','Difficulty'),d.difficulty?'★ '+d.difficulty:'—'],
   [tr('적 성 체력','敵城体力','Enemy base HP'),number(field[1])],
   [tr('스테이지 길이','ステージ幅','Stage width'),number(field[0])],
   [tr('적 출현 한도','敵出現上限','Enemy limit'),field[5]],
   [tr('기본 경험치','基本経験値','Base XP'),number(stats[1])],
   [tr('적 배율','敵倍率','Enemy magnification'),mult(crown)+'%'],
   [tr('출현 간격','出現間隔','Spawn interval'),timeRange(field[2],field[3])],
   [tr('성 배리어','城バリア','Base barrier'),(additional.siroBarrierFlg??field[8])?yes:no],
   [tr('배경','背景','Background'),'#'+field[4]],
   [tr('적 성','敵城','Enemy base'),field[6]>1?names(field[6]):'#'+castle[0]],
   [tr('BGM 전환','BGM切替','BGM change'),'#'+stats[2]+(stats[2]!==stats[4]&&stats[3]?' → #'+stats[4]+' ('+stats[3]+'%)':'')]
  ];
  const ex=StageDB.extraStages(d).map(({map,stage,name,rate})=>
   (name||'EX '+map+' / '+(stage+1))+' · '+pct(rate));
  const original={MapID:id,StageID:index,MapStageData:[...d.map,stats],Map_option:opts,Stage_option:shared.limits.filter(a=>a[0]===id&&(a[2]===index||a[2]===-1)),Stage:[castle,field,...d.enemies],
    DropItem:material,EX:shared.ex.filter(a=>a[1]===id&&a[2]===index),PlayStageLimit:shared.requirements.filter(a=>a[0]===id&&a[1]===index),
    ClearRewards:shared.clear[id]?.[index],SpecialRules:shared.rules[id],ScoreBonus:shared.score[id],StageDetail:detail};
  host.innerHTML=`<div class="db-meta"><span>${cc==='ja'?'JP':cc.toUpperCase()} · ${id} / ${index+1}</span>
   <a class="db-source" href="${esc(StageDB.url(ref,cc))}" rel="noopener" target="_blank">${tr('JDB 원문','JDBで見る','Open in JDB')} ↗</a></div>`+
   (cc!==wanted?'<p class="lab-muted">'+tr('해당 버전의 정보가 없어 일본판 데이터를 표시합니다.','日本版のデータを表示しています。','Showing Japanese data because this version is unavailable.')+'</p>':'')+
   (selectable>1?'<div class="schedule-tabs db-stars">'+starOptions+'</div>':'')+
   panel(tr('기본 정보','基本情報','Stage overview'),kv(general))+
   panel(tr('출현 적','出現する敵','Enemy spawns'),`<button type="button" class="db-frame" data-frame aria-pressed="${frames}">${tr('프레임 표시','フレーム表示','Show frames')} · 30 fps</button>`+enemyTable()+
    '<p class="lab-muted">'+tr('좌우로 밀어 전체 출현 정보를 확인하세요.','横にスクロールして出現情報を確認できます。','Scroll across for all spawn details.')+'</p>')+
   panel(tr('도전 조건 및 출격 제한','挑戦条件と出撃制限','Requirements & restrictions'),restrictions())+
   panel(tr('클리어 보상','クリア報酬','Rewards'),rewards())+materialDrops()+
   (ex.length?panel(tr('추가 스테이지','追加ステージ','Extra stages'),lines(ex)):'')+
   `<details class="lab-panel db-raw"><summary>${tr('DB 원본 수치','DBの元データ','Source data')}</summary><pre>${esc(JSON.stringify(original,null,2))}</pre></details>`;
  host.querySelectorAll('[data-db-star]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.dbStar===crown)));
 }
 host.onclick=e=>{
  const choice=e.target.closest('[data-db-star]'),toggle=e.target.closest('[data-frame]');
  if(!choice&&!toggle)return;
  const scroll=host.querySelector('.db-table-wrap').scrollLeft;
  if(choice)crown=+choice.dataset.dbStar;
  if(toggle)frames=!frames;
  draw();host.querySelector('.db-table-wrap').scrollLeft=scroll;
  host.querySelector(choice?'[data-db-star][aria-pressed="true"]':'[data-frame]').focus({preventScroll:true});
 };
 draw();
}

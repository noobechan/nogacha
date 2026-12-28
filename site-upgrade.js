const categories=["旧レ","真レ","零レ","塔","降臨","強襲","超獣","開眼","コラボ","他"];
const names={kr:{"旧レ":"레전드 스토리","真レ":"신 레전드 스토리","零レ":"레전드 스토리 제로","塔":"탑 스테이지","降臨":"강림 스테이지","強襲":"강습 스테이지","超獣":"초수 스테이지","開眼":"각성 및 광란","コラボ":"콜라보 스테이지","他":"기타"},jp:{"旧レ":"旧レジェンド","真レ":"真レジェンド","零レ":"零レジェンド","塔":"塔ステージ","降臨":"降臨ステージ","強襲":"強襲ステージ","超獣":"超獣ステージ","開眼":"開眼と狂乱","コラボ":"コラボステージ","他":"その他"}};
names.en=Object.fromEntries(categories.map((c,i)=>[c,['Stories of Legend','Uncanny Legends','Zero Legends','Towers','Advent Stages','Gauntlets','Behemoth Stages','Awakening & Crazed','Collabs','Other'][i]]));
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
  if(lang==='en')return formatStageLabel(translated('stages',stageKey(r),'en')||r.names?.en||Reference.stages[stageKey(r)]||r.stage);
  const key=stageKey(r),regional=window.NogachaJDBResult?.meta?.stages?.[key]?.rule==='regional-pair';
  const label=lang === 'jp' ? (JP_STAGE_OVERRIDES[key]||(regional&&translated('stages',key,'ja'))||r.stage) :
    correctKrLabel(manual.translations.stages[key]?.kr || (r.names?.kr!==r.stage&&r.names?.kr) ||
      translated('stages',key) || r.stage);
  return formatStageLabel(label);
}
function mapLabel(r) {
  if(lang==='en')return translated('maps',mapKey(r),'en')||translated('maps',r.map,'en')||Reference.maps[r.map]||r.map;
  if(lang==='jp')return window.NogachaJDBResult?.meta?.maps?.[r.map]?.rule==='regional-pair'?translated('maps',r.map,'ja')||r.map:r.map;
  return manual.translations.maps[r.map]?.kr ||
    translated('maps',mapKey(r)) || translated('maps',r.map) || r.map;
}
function valueLabel(v) {
  if(lang==='en')return ({'推定':'Estimated','不明':'Unknown','未出':'Unrecorded'})[v]||v||'—';
  return (lang === 'kr' && ({'推定':'추정','不明':'불명'})[v]) || v || '—';
}
// Group only verified identical JDB IDs. Unknown source keys remain separate.
let syncedCatalog=null;
const unitCatalog=()=>syncedCatalog||window.NogachaUnitCatalog||{};
const correctedUnitKey=u=>['キュウべぇ','キュゥべえ','キュゥべえ＆ネコ','キュウべぇ＆ネコ','큐베&고양이','catalog:293'].includes(u)?'タンクキュウべぇ':u;
function unitFamily(u){u=correctedUnitKey(u);return jdbFamilies[u]||unitCatalog()[u]||unitCatalog()['catalog:'+UNIT_SEARCH_ALIAS_IDS[u]];}
function unitIdentity(u){const id=unitFamily(u)?.id;return Number.isInteger(id)&&id>=0?'id:'+id:'raw:'+u}
function canonicalUnit(u){u=correctedUnitKey(u);return unitRepresentatives.get(unitIdentity(u))||u}
function unitLabel(u) {
  u=canonicalUnit(u);
  const locale=lang==='jp'?'ja':'kr', family=unitFamily(u);
  if(lang==='en')return family?.final?.en||Reference.units[family?.id]?.at(-1)||translated('units',u,'en')||
    (u==='脱獄ちび'?"Prison Break Li'l Cat":family?.final?.ja||family?.final?.kr||family?.final?.tw||valueLabel(u));
  const fixed=manual.translations.units?.[u]?.[locale];
  const label=fixed || family?.final?.[locale] || family?.final?.ja || family?.final?.kr || family?.final?.en || family?.final?.tw || translated('units',u,locale) || valueLabel(u);
  return locale==='kr'?correctKrLabel(label):label;
}
// Community and user-supplied aliases, keyed by stable JDB unit ID. Search only; never changes labels or rankings.
const UNIT_SEARCH_ALIASES=Object.freeze({
  0: ["모히칸","모히","モヒカン","モヒ"],
  1: ["고무","벽","탱크","ゴム","基本ゴム","タンク","壁"],
  2: ["암흑","배틀","暗黒","基本暗黒","バトル"],
  3: ["불끈","징글","각선미","ムキ","ムキあし","キモ","基本ムキ","基本キモ"],
  4: ["라이온","황소","ライオン","牛"],
  5: ["천공","새","天空","基本天空"],
  6: ["섬","피쉬","고래","島","基本島","クジラ"],
  7: ["킹드","드래곤","도마뱀","キンドラ","ドラゴン","基本ドラ"],
  8: ["쟈라미","거신","ジャラミ","巨神"],
  9: ["마초","マッチョ"],
  10: ["댄서","ダンサー"],
  11: ["미스터","하이퍼미스터","Mr.","HyperMr."],
  12: ["밧줄","밧줄궁극","縛り","猫縛り"],
  13: ["다크라이더","닼라","暗黒嬢"],
  14: ["중기","중기캣","중기CAT","重機","重機CAT"],
  15: ["캔디","ぺろきゃん"],
  17: ["자전거"],
  18: ["날다람","닌자","ムササビ","忍者"],
  19: ["해골","샌즈","ボーン"],
  20: ["파티쉐","파티셰","パティシエ"],
  21: ["주먹밥","にぎり","おにぎり"],
  22: ["아미고","アミーゴ"],
  23: ["훈도시","ななふん"],
  24: ["발키리","각발","ヴァルキリー","ヴァル"],
  25: ["각무","각무트","무트","ムート","覚醒ムート","覚ムー"],
  26: ["발공","발차기공주"],
  27: ["발공","발차기공주"],
  60: ["조각","조각상","스테츄"],
  63: ["봉","운동회","납치","棒倒し"],
  69: ["발공","발차기공주"],
  70: ["고양리맨","회사원","샐러리맨"],
  74: ["피쉬더노엘","피시더노엘","루돌프","산타","붕어빵"],
  77: ["드로이드","삼성","갤럭시","이재용"],
  78: ["우주","냐앙소령","소령"],
  80: ["바바리맨"],
  81: ["알라딘","양탄자"],
  82: ["닌자청","닌자주황","주황닌자","청","주황"],
  88: ["국수","줄넘기","蕎麦屋","なわとび"],
  91: ["광모히칸","광모","대광모히칸","狂モヒ","狂乱モヒ","大狂乱モヒ"],
  92: ["광고무","광벽","대광고무","대광벽","狂ゴム","狂乱ゴム","大狂乱ゴム","狂壁"],
  93: ["광암흑","대광암흑","광배틀","狂暗黒","狂乱暗黒","大狂乱暗黒"],
  94: ["광불끈","대광불끈","광징글","狂ムキ","狂乱ムキ","大狂乱ムキ"],
  95: ["광라","광라이온","대광라이온","광황소","狂ライオン","狂乱ライオン","大狂乱ライオン","狂牛"],
  96: ["광천공","대광천공","광새","狂天空","狂乱天空","大狂乱天空"],
  97: ["광섬","대광섬","광피쉬","狂島","狂乱島","大狂乱島"],
  98: ["광킹드","대광킹드","광드래곤","狂ドラ","狂乱ドラ","狂キンドラ","大狂乱キンドラ"],
  99: ["광쟈라미","대광쟈라미","광거신","대광거신","狂ジャラミ","大狂乱ジャラミ"],
  100: ["소녀","모솔","장미란"],
  101: ["밀리언아서"],
  103: ["폭발","폭팔"],
  108: ["페이스북"],
  120: ["유술사","癒術士"],
  121: ["메르크","メルク"],
  122: ["여왕","휴일","휴가"],
  126: ["채피","チャッピー"],
  127: ["봄버","플라워","ボンバー","フラワー"],
  130: ["우루룬","각우루룬","ウルルン"],
  132: ["강권"],
  141: ["꼬맹이 신","꼬신","신"],
  154: ["훌라","스프링훌라","フープ"],
  172: ["꼬옹마","꼬야옹마","コニャンダム"],
  175: ["개복치"],
  176: ["징글"],
  179: ["타쿠야","뷰티유키","뷰티","タクヤ"],
  181: ["뷰티"],
  182: ["크크크루","쿠쿠크루"],
  184: ["닌자","미스터"],
  191: ["티티","ティティ"],
  201: ["군악대장","떡치기"],
  202: ["만두"],
  209: ["꼬모히칸","꼬모","꼬히칸","ちびモヒ","ちびモヒカン"],
  210: ["꼬고무","꼬벽","꼬탱크","ちびゴム","ちびタンク"],
  211: ["꼬암흑","꼬배틀","ちび暗黒"],
  213: ["버거","부거","부가"],
  245: ["꼬불끈","꼬징글","ちびムキ","ちびムキあし"],
  246: ["꼬라이온","꼬라","꼬황소","ちびライオン"],
  247: ["꼬천공","꼬새","ちび天空"],
  260: ["타임머신","냥웨이","탐머","タイムマシン"],
  267: ["폭풍","허리케인","타이푼","あらし","ハリケーン","タイフーン"],
  268: ["냥미","ミーニャ"],
  284: ["익스","익스프레스","특급","우등","エクス","エクスプレス","超特急","特急"],
  287: ["골퍼","리거","야구","ゴルファー"],
  299: ["마마마"],
  300: ["마마마"],
  301: ["탱크큐베","큐베","タンクキュウべぇ","キュウべぇ","キュゥべえ"],
  303: ["급식","급식당번","급당","타코야끼","給食","給食当番"],
  311: ["꼬섬","꼬피쉬","ちび島"],
  312: ["꼬킹드","꼬드래곤","ちびドラ","ちびキンドラ"],
  313: ["꼬쟈라미","꼬거신","ちびジャラミ"],
  315: ["PPAP","피코타로"],
  317: ["피코타로"],
  319: ["개심","살의","살냥이","改心","殺意"],
  323: ["무사시","武蔵","宮木"],
  324: ["거북카","클리너","カメカー","クリーナー"],
  328: ["크래시피버"],
  329: ["이스터에그"],
  340: ["빨간머리유키","유키","불끈","빨머","빨머유키","赤髪ムキ"],
  342: ["은혜 갚은","은갚고"],
  352: ["신선","仙人"],
  369: ["페이트"],
  373: ["페이트"],
  374: ["페이트"],
  379: ["카레","カレー"],
  382: ["크리스탈","유리","ガラス","クリスタル"],
  384: ["실황 파워풀 프로야구"],
  385: ["실황 파워풀 프로야구"],
  386: ["실황 파워풀 프로야구"],
  387: ["실황 파워풀 프로야구"],
  388: ["실황 파워풀 프로야구"],
  389: ["실황 파워풀 프로야구"],
  399: ["멘토리"],
  400: ["멘토리","이모토"],
  402: ["에반게리온"],
  403: ["에반게리온"],
  404: ["기린2호기","기린초호기","2호기","초호기","初号キリン"],
  405: ["에반게리온"],
  418: ["광귀여미","광귀","광여미","狂乱もねこ","狂もねこ"],
  419: ["포코타","포코팡"],
  420: ["오비스","포코팡"],
  421: ["코코","포코팡"],
  426: ["맴매","ぶんぶん"],
  432: ["적극적인 곰","쿠마"],
  433: ["적극적인 곰","쿠마"],
  437: ["신","골든신","초신","神さま","神様"],
  442: ["바캉스","유모차","バケーション","子連れ"],
  452: ["미래","현대","고대고양이","미냥이","현냥이","고냥이","未来","現代","古代"],
  457: ["페이트"],
  462: ["메타필리","메필","필리버스터","메필버","필버","メタフィリ","フィリバスター"],
  464: ["도그마루","도그에몽","도그","土偶","ドグ丸","ドグえもん"],
  473: ["빅쿠리맨"],
  474: ["빅쿠리맨"],
  475: ["빅쿠리맨"],
  476: ["빅쿠리맨"],
  477: ["빅쿠리맨"],
  483: ["카노","소우마","カノとソウマ"],
  501: ["닌텐도","스위치","닌텐도 스위치","둘이서","둘냥"],
  504: ["대도둑","점주"],
  507: ["아이언","슈냥이","메냥이","아냥이","アイアン","ジャイ"],
  508: ["스트리트 파이터"],
  509: ["스트리트 파이터"],
  518: ["스트리트 파이터"],
  521: ["나가","메두사","ナーガ"],
  527: ["슬라임","젤리","젤리만쥬","만쥬","ゼリー","まんじゅう","スライム"],
  528: ["근위병","보드카","코사크","近衛兵","ウォッカ"],
  531: ["프랑켄","쿠마","네코쿠마","냥코쿠마","블쿠","블랙쿠마","좀쿠마","クマンケン","黒クマ","白クマ"],
  532: ["우르스","ウルス"],
  538: ["미쿠","ネコミク"],
  545: ["버블","팬텀","バブル"],
  553: ["플라잉치킨","베이커리","치킨","フラチキ","ベーカリー"],
  554: ["우리르","ウリル"],
  557: ["빅쿠리맨"],
  568: ["이디","이디NX","イディ","イディNX"],
  581: ["볼더","스톤","ごろにゃん","ごろにゃーん"],
  604: ["란마","らんま"],
  606: ["란마"],
  610: ["가면킹","カーメン"],
  613: ["드론","ドロン"],
  621: ["연구가","악마연구가","악구가","研究家","悪魔研究家"],
  622: ["자간드","ジャガンドー"],
  623: ["브라스밴드","하멜론","무소유","수도승","밴드","브라스","ブラスバンド","ハーメルン","虚無僧"],
  635: ["1억불","100만불","1億ドル","100万ドル"],
  643: ["초인","超人"],
  650: ["여친"],
  651: ["철라이온","라이온"],
  652: ["벽","고무","탱크","지우개"],
  653: ["나라","ナーラ"],
  656: ["토용","はにわ"],
  658: ["배달","딸배","비각","飛脚"],
  659: ["타장","타잔","ターさん"],
  669: ["선인장","サボテン"],
  675: ["스매시","테니스","スマッシュ"],
  676: ["버섯","キノコ"],
  677: ["월드 트리거"],
  678: ["월드 트리거"],
  679: ["월드 트리거"],
  685: ["슈퍼카","スーパーカー"],
  689: ["동상","10년","石の上"],
  691: ["루자","ルーザ"],
  695: ["살탱크"],
  700: ["히트맨","ヒットマン"],
  706: ["비누","ウォッシュ"],
  707: ["나무통","バレル"],
  708: ["주경야독","제트","ジェット","金次郎"],
  716: ["폴리스","경찰","ポリス"],
  717: ["농부","ファーマー"],
  718: ["냥코콘","콘","옥수수","コーン"],
  720: ["악마각하","각하","쿠마","악쿠마","アックマ"],
  724: ["에그호","タマ号","タマゴ"],
  728: ["냥코라테스","소라크테스","소크라테스","ソラク","ネコラティス"],
  743: ["미친머리","타워 오브 서바이버","Tower of Saviors"],
  744: ["타워 오브 서바이버","Tower of Saviors"],
  745: ["타워 오브 서바이버","Tower of Saviors"],
  752: ["바검","바람의 검심"],
  753: ["바검","바람의 검심"],
  766: ["개복치"],
  767: ["개복치"],
  771: ["노바","닥터노바","ノーヴァ"],
  776: ["장수","견습","무사","견습무사","졸병","무사냥이","武将"],
  780: ["피구","피구선수","닷지","닷지볼","닷지볼러","볼링","ボウラー"],
  785: ["살징글"],
  795: ["바키"],
  796: ["바키"],
  797: ["바키"],
  798: ["바키"],
  801: ["냐톤","뉴톤","뉴턴","ニャトーン"],
  808: ["소닉"],
  813: ["개복치","게","꽃게"],
  819: ["래퍼","목수","ラッパー"],
  822: ["파트너","회사원","샐러리맨"],
  831: ["냥코레인저","냥코레인져"],
  832: ["냥코레인저","냥코레인져"],
  833: ["옐로","냥코레인저","냥코레인져","イエロー"],
  834: ["그린","냥코레인저","냥코레인져","グリーン"],
  835: ["냥코레인저","냥코레인져"],
  836: ["냥코킹","냥코레인저","냥코레인져","ニャンコオー"],
  848: ["귀칼","귀멸의 칼날"],
  849: ["귀칼","귀멸의 칼날"],
  851: ["세일","신문","セール"],
  852: ["살라이온","살황소","살의황소","살의라이온","살천공","살새","살의새","살의천공"],
  854: ["냐윈","다뷘","다윈","ニャーヴィン"],
  857: ["냥코레인저","냥코레인져"],
  858: ["냥코레인저","냥코레인져"],
  863: ["투명인간"],
  867: ["팩맨","블링키"],
  868: ["팩맨","잉키"],
  871: ["가재"]
});
// Fallback for the first render before the asynchronous JDB family overlay is ready.
const UNIT_SEARCH_ALIAS_IDS=Object.freeze({"脱獄ちび":885,"1億ドル":635,"Hyper Mr.":11,"あらし":267,"ごろにゃん":581,"ちびゴム":210,"ちびドラ":312,"ちびムキ":245,"ちびモヒ":209,"ちびライオン":246,"ちび天空":247,"ちび島":311,"ちび暗黒":211,"ななふん":23,"にぎり":21,"はにわ":656,"ぺろきゃん":15,"らんま":604,"アイアン":507,"アックマ":720,"アミーゴ":22,"イエロー":833,"イディ":568,"ウォッカ":528,"ウォッシュ":706,"ウリル":554,"ウルス":532,"ウルルン":130,"エクス":284,"カノとソウマ":483,"カメカー":324,"カレー":379,"カーメン":610,"ガラス":382,"キノコ":676,"キモネコ":3,"キュウべぇ":293,"クマンケン":531,"クリーナー":324,"グリーン":834,"コーン":718,"ゴルファー":287,"サボテン":669,"ジェット":708,"ジャイ":507,"ジャガンドー":622,"スマッシュ":675,"スーパーカー":685,"セール":851,"ゼリー":527,"ソラク":728,"タイムマシン":260,"タクヤ":179,"タマゴ":724,"タマ号":724,"タンク":1,"タンクキュウべぇ":301,"ターさん":659,"ダンサー":10,"チャッピー":126,"ティティ":191,"ドロン":613,"ナーガ":521,"ナーラ":653,"ニャトーン":801,"ニャンコオー":836,"ニャーヴィン":854,"ネコ":0,"ネコミク":538,"ノーヴァ":771,"ハーメルン":623,"バケーション":442,"バブル":545,"バレル":707,"パティシエ":20,"ヒットマン":700,"ファーマー":717,"フラチキ":553,"フープ":154,"ブラスバンド":623,"ベーカリー":553,"ボウラー":780,"ボンバー":127,"ボーン":19,"ポリス":716,"マッチョ":9,"ミーニャ":268,"ムササビ":18,"ムート":25,"メタフィリ":462,"メルク":121,"ラッパー":819,"ルーザ":691,"ヴァルキリー":24,"仙人":352,"初号キリン":404,"土偶":464,"基本キモ":3,"基本ゴム":1,"基本ドラ":7,"基本ムキ":3,"基本天空":5,"基本島":6,"基本暗黒":2,"改心":319,"暗黒嬢":13,"未来":452,"棒倒し":63,"武将":776,"武蔵":323,"狂ライオン":95,"狂乱もねこ":418,"狂乱ゴム":92,"狂乱ドラ":98,"狂乱モヒ":91,"狂乱天空":96,"狂乱島":97,"狂乱暗黒":93,"現代":452,"癒術士":120,"白クマ":531,"石の上":689,"研究家":621,"神さま":437,"給食":303,"縛り":12,"蕎麦屋":88,"虚無僧":623,"赤髪ムキ":340,"超人":643,"超特急":284,"近衛兵":528,"重機":14,"飛脚":658,"黒クマ":531});
function communityUnitAliases(u){const id=unitFamily(u)?.id??UNIT_SEARCH_ALIAS_IDS[u];return UNIT_SEARCH_ALIASES[id]||[];}
function unitAliases(u){
  const canonical=canonicalUnit(u),keys=unitGroups.get(unitIdentity(canonical))||[canonical];
  return [...new Set(keys.flatMap(k=>[k,translated('units',k,'en'),...(window.Reference?.units[unitFamily(k)?.id]||[]),translated('units',k),translated('units',k,'ja'),...(unitFamily(k)?.aliases||[]),...communityUnitAliases(k)]).filter(Boolean))];
}
function unitRarity(u){
  const r=unitFamily(canonicalUnit(u))?.rarity;
  const labels=lang==='en'?['Normal','Special','Rare','Super Rare','Uber Rare','Legend Rare']:lang==='jp'?['基本','EX','レア','激レア','超激レア','伝説レア']:['기본','EX','레어','슈퍼 레어','울트라 슈퍼 레어','레전드 레어'];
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
  // Register all eligible families independently of sheet usage. Stable catalog URLs resolve to recorded representatives later.
  for(const u of Object.keys(unitCatalog())){
    const identity=unitIdentity(u);
    if(!unitRepresentatives.has(identity)){unitRepresentatives.set(identity,u);unitGroups.set(identity,[u]);}
    else{const group=unitGroups.get(identity);if(!group.includes(u))group.push(u);}
  }
  // Keep every previously known sheet alias searchable even when absent in current records.
  for(const u of Object.keys(jdbFamilies)){
    const group=unitGroups.get(unitIdentity(u));if(group&&!group.includes(u))group.push(u);
  }
  for(const r of records)if(validRecord(r)){
    for(const u of new Set(r.units.filter(isUnit).map(canonicalUnit))){
      if(!units.has(u))units.set(u,{count:0,stages:new Set(),stageCrowns:new Map(),byCategory:new Map()});
      const entry=units.get(u),key=stageKey(r);entry.count++;entry.stages.add(key);
      entry.byCategory.set(r.category,(entry.byCategory.get(r.category)||0)+1);
      if(!entry.stageCrowns.has(key))entry.stageCrowns.set(key,new Set());
      entry.stageCrowns.get(key).add(Number(r.crown)||1);
    }
  }
  for(const u of Object.keys(unitCatalog())){const key=canonicalUnit(u);if(!units.has(key))units.set(key,{count:0,stages:new Set(),stageCrowns:new Map(),byCategory:new Map()});}
}
// Sorting and filtering repeatedly ask for the same sheet dates.
const dateValues=new Map();
function dateValue(r) {
  const saved=dateValues.get(r.date);
  if(saved!==undefined)return saved;
  const parts = /^(\d{2}|\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(r.date || '');
  const value=parts ? Date.UTC(parts[1].length===2 ? 2000+Number(parts[1]) : Number(parts[1]),parts[2]-1,parts[3]) : Infinity;
  dateValues.set(r.date,value);return value;
}
function rebuild(rows) {
  dateValues.clear();
  records = rows.filter(r=>r?.category && r.stage && Array.isArray(r.units)).map(r=>({...r,
    units:r.units.flatMap(u=>String(u).split(/[,，]/).map(x=>correctedUnitKey(x.trim())).filter(Boolean))}));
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

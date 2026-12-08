const fs=require('fs'),vm=require('vm'),assert=require('assert');
const code=fs.readFileSync(__dirname+'/../jdb-translate.js','utf8');
const ctx={window:{},localStorage:{getItem:()=>null,setItem:()=>{}},console,
  setTimeout(){return 0},clearTimeout(){},fetch:async()=>({ok:false}),
  AbortController:class{constructor(){this.signal={}} abort(){}},Date,Array,Map,Set,JSON,String,Number,Promise};
vm.createContext(ctx);vm.runInContext(code,ctx);
const lang={ja:['伝説のはじまり','大地を揺るがす','ネコ','ネコモヒカン'],kr:['전설의 시작','대지를 흔들다','고양이','고양이 모히칸'],en:['The Legend Begins','Earthshaker','Cat','Mohawk Cat'],tw:['傳說的開始','天搖地動','貓咪','摩西根貓']};
const file={},unit={};
for(const [cc,[m,s,n,f]] of Object.entries(lang)){
 const sep=cc==='ja'?',':'|',suffix=cc==='kr'?'ko':cc;
 file[cc]={[`static/data/${cc}/resLocal/Map_Name.csv`]:'0'+sep+m+'\n',
            [`static/data/${cc}/resLocal/StageName_RN_${suffix}.csv`]:s+sep+'＠\n'};
 unit[cc]=[{id:0,forms:[{name:n},{name:f}]}];
}
const rec=[{category:'旧レ',map:'伝説のはじまり',stage:'大地を揺るがす',slots:1,url:'https://example.com',names:{jp:'大地を揺るがす'},units:['ネコ','モヒ','ムート']}];
const out=ctx.window.NogachaJDB.calculate(rec,file,unit,{'モヒ':[0,1]});
assert.strictEqual(out.translations.maps['伝説のはじまり'].kr,'전설의 시작');
assert.strictEqual(out.translations.stages['旧レ|伝説のはじまり|大地を揺るがす'].en,'Earthshaker');
assert.strictEqual(out.translations.stages['旧レ|伝説のはじまり|大地を揺るがす'].tw,'天搖地動');
assert.strictEqual(out.translations.units['モヒ'].en,'Mohawk Cat');
assert.strictEqual(out.translations.units['ネコ'].kr,'고양이');
assert.strictEqual(out.translations.units['ムート'],undefined);
assert.strictEqual(out.report.after.kr,0);
// An unlocalized source map can be grounded by a reviewed JDB ID and the
// chapter's positional StageName2 table (NOT StageName_R2Z).
for(const cc of ['ja','kr','en','tw']){
 const sep=cc==='ja'?',':'|',suffix=cc==='kr'?'ko':cc;
 file[cc][`static/data/${cc}/resLocal/Map_Name.csv`] += '22002'+sep+({'ja':'宇宙編第3章（ゾンビ）','kr':'우주편 제3장 (좀비)','en':'Cats of the Cosmos Ch. 3 (Zombie)','tw':'宇宙篇第3章（不死生物）'}[cc])+'\n';
 const names={ja:['火星','ビッグバン'],kr:['화성','빅뱅'],en:['Mars','Big Bang'],tw:['火星','大霹靂']}[cc];
 file[cc][`static/data/${cc}/resLocal/StageName2_${suffix}.csv`]=names.map(x=>x+sep).join('\n');
}
const zombie=[{category:'他',map:'宇宙編3章ゾンビ',stage:'ビッグバン',slots:1,url:'x',names:{jp:'ビッグバン'},units:[]}];
const outZombie=ctx.window.NogachaJDB.calculate(zombie,file,unit,{}, {},{'宇宙編3章ゾンビ':22002});
assert.strictEqual(outZombie.translations.maps['宇宙編3章ゾンビ'].kr,'우주편 제3장 (좀비)');
assert.strictEqual(outZombie.translations.stages['他|宇宙編3章ゾンビ|ビッグバン'].en,'Big Bang');
console.log('PASS: JDB browser JS matcher');
const manual=JSON.parse(fs.readFileSync(__dirname+'/../manual-review.json','utf8'));
const manualRecords=Object.keys(manual.translations.stages).concat(manual.excluded.stages).map(k=>{const [category,map,stage]=k.split('|');return {category,map,stage,slots:2,url:'x',names:{jp:stage},units:[]}});
for(const map of Object.keys(manual.translations.maps).concat(manual.excluded.maps))manualRecords.push({category:'他',map,stage:'test',slots:2,url:'x',names:{jp:'test'},units:[]});
manualRecords[0].units=['タマゴ',manual.compound,...manual.excluded.units];
const checked=ctx.window.NogachaJDB.calculate(manualRecords,file,unit,{}, {}, {}, {}, manual);
for(const [kind,entries] of Object.entries(manual.translations))for(const [k,v] of Object.entries(entries))assert.strictEqual(checked.translations[kind][k].kr,v.kr);
assert.strictEqual(checked.report.unitCount,13);
assert.strictEqual(checked.report.excludedCount.stages,17);
assert.strictEqual(checked.report.excludedCount.maps,5);
assert.strictEqual(checked.report.excludedCount.units,5);
assert(!checked.review.units.some(r=>r.unit===manual.compound||manual.excluded.units.includes(r.unit)));
assert(checked.review.units.some(r=>r.unit==='ごろにゃん'));
console.log('PASS: browser manual review and compound split');

// Japanese-only units must remain visible with their official names.
unit.ja.push({id:99,forms:[{name:'ネコ店長＆ネコ店員'}]});
const jpOnly=ctx.window.NogachaJDB.calculate([{...rec[0],units:['店長']}],file,unit,{'店長':[99,0]});
assert.strictEqual(jpOnly.translations.units['店長'].ja,'ネコ店長＆ネコ店員');
assert.strictEqual(jpOnly.report.coverage.units.ja,1);
console.log('PASS: Japanese-only official unit name');

assert.strictEqual(out.unitFamilies['ネコ'].final.kr,'고양이 모히칸');
assert(out.unitFamilies['ネコ'].aliases.includes('고양이'));
assert(out.unitFamilies['モヒ'].aliases.includes('ネコ'));
console.log('PASS: evolution family metadata');

const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
const app=read('app.js'),lab=read('lab.js'),sw=read('sw.js'),html=read('index.html');
for(const f of ['app.js','lab.js','sw.js','site-upgrade.js'])new vm.Script(read(f),{filename:f});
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

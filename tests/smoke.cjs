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
let missing=false;
for(let i=0;i<ranks.length;i++){
 const [rank,date]=ranks[i];if(!Number.isFinite(date))missing=true;
 else {assert(!missing);if(i&&rank===ranks[i-1][0])assert(date>=ranks[i-1][1]);}
}
assert(run('[...units.values()].every(u=>[...u.stages].every(key=>stages.has(key)))'));
console.log('PASS: grouped stages, crowns, KR markers, ranking ties, undated records and unit references');
run("rebuild([1,2,3,4].map(crown=>({...records[0],crown,slots:crown})))");
assert(run('stages.size===1 && [...stages.values()][0].crowns.size===4'));

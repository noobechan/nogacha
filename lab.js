'use strict';
const labFilters=new Map();
const labKey=r=>JSON.stringify([r.view,r.key,r.star]);
const labRead=(k,d)=>{try{return JSON.parse(localStorage.getItem('uilab:'+k))??d}catch(_){return d}};
const labWrite=(k,v)=>{try{localStorage.setItem('uilab:'+k,JSON.stringify(v))}catch(_){}};
const labDate=r=>{const t=dateValue(r);return Number.isFinite(t)?t:0};
const labDateText=r=>labDate(r)?new Date(labDate(r)).toISOString().slice(0,10):'';
const labProven=r=>validRecord(r)&&/^https?:\/\//i.test(String(r.url))&&r.units.length&&!r.units.some(u=>!isUnit(u));
const labCats=()=>[['',tr('전체','すべて')],...categories.map(c=>[c,catLabel(c)])];
const labSorts=()=>[['',tr('기본 정렬','標準順')],['recent',tr('최근 등록순','新しい順')],['old',tr('오래된 순','古い順')],['slots',tr('덱 수 적은 순','少ない枠数順')],['slotsDesc',tr('덱 수 많은 순','多い枠数順')]];
const labChoices=new Map();
function labRangeBounds(k){return k==='max'?[1,10]:[1,4]}
function labRangeValues(k,v){const [min,max]=labRangeBounds(k);if(!Array.isArray(v))return [min,max];const lo=Math.max(min,Math.min(max,Math.round(Number(v[0])||min))),hi=Math.max(lo,Math.min(max,Math.round(Number(v[1])||max)));return [lo,hi]}
function labRangeText(k,lo,hi){const [min,max]=labRangeBounds(k);if(lo===min&&hi===max)return tr('전체','すべて');const label=n=>k==='max'?n+tr('덱','枠'):crownLabel(n);return lo===hi?label(lo):label(lo)+' ~ '+label(hi)}
function labRange(k,l,v){const [min,max]=labRangeBounds(k),[lo,hi]=labRangeValues(k,v),pct=n=>(n-min)/(max-min)*100;return '<div class="lab-range-field" data-lab-dual="'+k+'" data-lo="'+lo+'" data-hi="'+hi+'"><div class="lab-range-head"><span>'+esc(l)+'</span><output aria-live="polite">'+esc(labRangeText(k,lo,hi))+'</output></div><div class="lab-dual-track" style="--lo:'+pct(lo)+'%;--hi:'+pct(hi)+'%"><div class="lab-dual-rail"><i></i></div><button type="button" class="lab-dual-thumb" data-edge="lo" role="slider" aria-label="'+esc(l+' '+tr('최소','最小'))+'" aria-valuemin="'+min+'" aria-valuemax="'+hi+'" aria-valuenow="'+lo+'"></button><button type="button" class="lab-dual-thumb" data-edge="hi" role="slider" aria-label="'+esc(l+' '+tr('최대','最大'))+'" aria-valuemin="'+lo+'" aria-valuemax="'+max+'" aria-valuenow="'+hi+'"></button></div><div class="lab-range-ticks">'+Array.from({length:max-min+1},(_,i)=>'<span>'+(min+i)+'</span>').join('')+'</div></div>'}
let labDrag=null;
const rangeMotions=new WeakMap();
function labRangeOutput(output,value){
 if(output.textContent===value)return;
 const current=rangeMotions.get(output);
 if(reducedMotion.matches||typeof output.animate!=='function'){
  current?.forEach(a=>a.cancel());output.textContent=value;return;
 }
 const changing=current?.[0].playState==='running';
 const width=output.offsetWidth;
 current?.forEach(a=>a.cancel());
 const label=document.createElement('span');
 label.textContent=value;output.replaceChildren(label);
 const target=output.offsetWidth;
 const options={duration:212,easing:'cubic-bezier(.2,.7,.25,1)'};
 const motions=[label.animate([{opacity:changing ? .9 : .68,transform:changing?'translateY(.6px)':'translateY(2px)'},{opacity:1,transform:'translateY(0)'}],options)];
 if(Math.abs(width-target)>1)motions.push(output.animate([{width:width+'px'},{width:target+'px'}],options));
 rangeMotions.set(output,motions);
}
function labRangePaint(field,lo,hi,visualLo=lo,visualHi=hi){
 const k=field.dataset.labDual,[min,max]=labRangeBounds(k),track=field.querySelector('.lab-dual-track');
 track.style.setProperty('--lo',((visualLo-min)/(max-min)*100)+'%');
 track.style.setProperty('--hi',((visualHi-min)/(max-min)*100)+'%');
 if(Number(field.dataset.lo)===lo&&Number(field.dataset.hi)===hi)return;
 field.dataset.lo=lo;field.dataset.hi=hi;
 labRangeOutput(field.querySelector('output'),labRangeText(k,lo,hi));
 const low=field.querySelector('[data-edge="lo"]'),high=field.querySelector('[data-edge="hi"]');
 low.setAttribute('aria-valuenow',lo);low.setAttribute('aria-valuemax',hi);
 high.setAttribute('aria-valuenow',hi);high.setAttribute('aria-valuemin',lo);
}

// Animate only visible list entries; preserve layout, focus and the scroll position.
let labListAnimations=[];
const labListSelector='.stage-ranking-table tbody>tr,.unit-ranking-table tbody>tr,.player-ranking-table tbody>tr,.unit-detail-table tbody>tr,.player-detail-table tbody>tr,#lab-results>.lab-result,#lab-results>.lab-history-empty,#lab-results>.lab-muted,#lab-results>.lab-empty,.lab-history-list>.lab-history-item';
function labCancelListMotion(){for(const a of labListAnimations)a.cancel();labListAnimations=[]}
function labMotionKey(el){
 const link=el.querySelector('a[href^="#/"]')?.getAttribute('href')||'';
 return el.dataset.labMotionKey||el.dataset.player||(link?(link+'|'+(el.matches('.player-stage-start')?el.cells[1]?.textContent||'':'')):el.tagName+'|'+el.className);
}
function labVisibleList(){
 const root=$('app'),out=[];if(!root)return out;
 const viewport=window.innerHeight,buffer=120,keys=new Map();
 for(const el of root.querySelectorAll(labListSelector)){
  if(el.hidden)continue;
  const rect=el.getBoundingClientRect();
  if(!rect.height||rect.bottom < -buffer)continue;
  if(rect.top>viewport+buffer)break;
  const key=labMotionKey(el),n=keys.get(key)||0;keys.set(key,n+1);
  out.push({el,key:key+'|'+n,top:rect.top,scale:el.offsetHeight?rect.height/el.offsetHeight:1,text:el.textContent});
  if(out.length>=24)break;
 }
 return out;
}
function labListSnapshot(){
 if(reducedMotion.matches){labCancelListMotion();return null}
 const before=new Map(labVisibleList().map(x=>[x.key,x]));
 labCancelListMotion();return before;
}
function labMotionFrames(before,after){
 if(!before)return [{transform:'translateY(9px)',opacity:.9},{transform:'translateY(0)',opacity:1}];
 const delta=Math.max(-240,Math.min(240,(before.top-after.top)/(after.scale||1)));
 if(Math.abs(delta)<.75)return null;
 return [{transform:'translateY('+delta+'px)',opacity:1},{transform:'translateY(0)',opacity:1}];
}
function labListAnimate(before){
 if(!before||reducedMotion.matches)return;
 const after=labVisibleList();
 for(const item of after){
  const frames=labMotionFrames(before.get(item.key),item);
  if(frames&&typeof item.el.animate==='function'){
   const a=item.el.animate(frames,{duration:336,easing:'cubic-bezier(.20,.70,.25,1)'});
   labListAnimations.push(a);
  }
 }
}
const labPanelAnimations=new WeakMap();
function labPanelExpanded(panel){return panel.dataset.labExpanded===undefined?panel.open:panel.dataset.labExpanded==='true'}
function labTogglePanel(panel,next=!labPanelExpanded(panel)){
 const clip=panel.querySelector(':scope > .lab-body-clip');
 if(!clip||next===labPanelExpanded(panel))return;
 const running=labPanelAnimations.get(panel);
 labState(renderedRoute).open=next;
 if(reducedMotion.matches||typeof clip.animate!=='function'||typeof requestAnimationFrame!=='function'){
  labPanelAnimations.delete(panel);
  if(running){cancelAnimationFrame(running.frame);running.motion.cancel()}
  delete panel.dataset.labExpanded;panel.open=next;queueHistoryPageSave();return;
 }
 panel.dataset.labExpanded=String(next);
 queueHistoryPageSave();
 if(running){running.direction*=-1;return}
 panel.open=true;
 // Keep the original easing, but advance the layout track on painted frames.
 // A slow frame while a large detail list mounts must not skip the whole reveal.
 const rows=next?['0fr','1fr']:['1fr','0fr'];
 const duration=next?376:328;
 const motion=clip.animate(rows.map(gridTemplateRows=>({gridTemplateRows})),{
  duration,easing:'cubic-bezier(.20,.70,.25,1)',fill:'both'
 });
 motion.pause();motion.currentTime=0;
 const run={motion,direction:1,frame:0};
 labPanelAnimations.set(panel,run);
 let last=performance.now(),time=0;
 const tick=now=>{
  if(labPanelAnimations.get(panel)!==run)return;
  // A reversed easing curve is fastest near zero. Taper the last steps so
  // immediately tapping again also lands softly on the resting height.
  const cap=run.direction<0?Math.min(32,Math.max(.35,time*.5)):32;
  const step=Math.max(0,Math.min(now-last,cap));
  last=now;
  time=Math.max(0,Math.min(duration,time+run.direction*step));
  const ended=run.direction>0?time===duration:time===0;
  if(!ended&&panel.isConnected&&!reducedMotion.matches){
   motion.currentTime=time;
   run.frame=requestAnimationFrame(tick);
   return;
  }
  // Rest on the identical grid track, without measuring zoomed CSS pixels.
  labPanelAnimations.delete(panel);
  panel.open=labPanelExpanded(panel);
  delete panel.dataset.labExpanded;
  motion.cancel();
  if(panel.isConnected)queueHistoryPageSave();
 };
 run.frame=requestAnimationFrame(tick);
}

document.addEventListener('click',e=>{
 const summary=e.target.closest('.lab-detail-tools details.lab-panel>summary');
 if(!summary||e.defaultPrevented)return;
 e.preventDefault();labTogglePanel(summary.parentElement);
});

function labRangeCommit(field){const k=field.dataset.labDual,f=labState(),r=locationRoute();f[k]=[Number(field.dataset.lo),Number(field.dataset.hi)];f.limit=40;f.open=true;if(r.view==='player')labDetail(r,true);else if(r.view==='tools'&&r.key==='combo')labResults(true)}
function labPointerValue(rail,k,x){const [min,max]=labRangeBounds(k);return min+Math.max(0,Math.min(1,(x-rail.left)/Math.max(1,rail.width)))*(max-min)}
function labRangeMove(e){const d=labDrag;if(!d||e.pointerId!==d.id)return;const {field,track}=d,k=field.dataset.labDual;let lo=Number(field.dataset.lo),hi=Number(field.dataset.hi),v=labPointerValue(d.rail,k,e.clientX);if(d.overlap&&Math.abs(v-d.start)>.03){d.edge=v<d.start?'lo':'hi';d.overlap=false;track.querySelector('[data-edge="'+d.edge+'"]').focus({preventScroll:true})}if(d.edge==='lo'){v=Math.min(v,hi);lo=Math.round(v);labRangePaint(field,lo,hi,v,hi)}else{v=Math.max(v,lo);hi=Math.round(v);labRangePaint(field,lo,hi,lo,v)}}
document.addEventListener('pointerdown',e=>{const track=e.target.closest('.lab-dual-track');if(!track||e.button!==0||labDrag)return;const field=track.closest('[data-lab-dual]'),k=field.dataset.labDual,rail=track.querySelector('.lab-dual-rail').getBoundingClientRect(),v=labPointerValue(rail,k,e.clientX),lo=Number(field.dataset.lo),hi=Number(field.dataset.hi);let edge=e.target.closest('[data-edge]')?.dataset.edge;if(!edge||lo===hi)edge=v<lo?'lo':v>hi?'hi':edge|| (Math.abs(v-lo)<=Math.abs(v-hi)?'lo':'hi');e.preventDefault();labDrag={id:e.pointerId,field,track,edge,rail,frame:0,overlap:lo===hi&&Math.abs(v-lo)<.15,start:lo};track.classList.add('is-dragging');track.setPointerCapture(e.pointerId);track.querySelector('[data-edge="'+edge+'"]').focus({preventScroll:true});labRangeMove(e)});
document.addEventListener('pointermove',e=>{
 const d=labDrag;if(!d||d.id!==e.pointerId)return;
 d.latest=e;
 if(!d.frame)d.frame=requestAnimationFrame(()=>{d.frame=0;if(labDrag===d)labRangeMove(d.latest)});
},{passive:true});
function labRangeEnd(e){const d=labDrag;if(!d||e.pointerId!==d.id)return;if(d.frame)cancelAnimationFrame(d.frame);if(e.type==='pointerup')labRangeMove(e);labDrag=null;if(!d.field.isConnected)return;d.track.classList.remove('is-dragging');labRangePaint(d.field,Number(d.field.dataset.lo),Number(d.field.dataset.hi));labRangeCommit(d.field)}
document.addEventListener('pointerup',labRangeEnd);document.addEventListener('pointercancel',labRangeEnd);document.addEventListener('lostpointercapture',labRangeEnd);
document.addEventListener('keydown',e=>{const thumb=e.target.closest('.lab-dual-thumb');if(!thumb||!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(e.key))return;const field=thumb.closest('[data-lab-dual]'),[min,max]=labRangeBounds(field.dataset.labDual),edge=thumb.dataset.edge;let lo=Number(field.dataset.lo),hi=Number(field.dataset.hi);const n=edge==='lo'?lo:hi,low=edge==='lo'?min:lo,high=edge==='lo'?hi:max,v=e.key==='Home'?low:e.key==='End'?high:Math.max(low,Math.min(high,n+(['ArrowRight','ArrowUp'].includes(e.key)?1:-1)));e.preventDefault();if(edge==='lo')lo=v;else hi=v;labRangePaint(field,lo,hi);labRangeCommit(field)});

function labCategories(value){return Array.isArray(value)?value.filter(Boolean):value?[value]:[]}
function labCategoryMatch(category,value){const cs=labCategories(value);return !cs.length||cs.includes(category)}
function labChoiceLabel(k,opts,v){
 const cats=labCategories(v);
 return k==='category'?(cats.length===0?tr('전체','すべて'):cats.length===1?catLabel(cats[0]):tr(cats.length+'개 분류 선택',cats.length+'区分を選択')):(opts.find(([id])=>String(id)===String(v))||opts[0]||[])[1]||tr('선택','選択');
}
function labSelect(k,l,opts,v=''){
 if(k==='max'||k==='crown')return labRange(k,l,v);
 const full=false;
 labChoices.set(k,{label:l,opts,full});
 const label=labChoiceLabel(k,opts,v);
 return '<div class="lab-field lab-choice-field'+(k==='category'?' lab-category-field':'')+'"><span>'+esc(l)+'</span><button type="button" class="lab-choice" data-lab-choose="'+esc(k)+'" aria-haspopup="'+(full?'dialog':'listbox')+'" aria-expanded="false"><strong>'+esc(label)+'</strong><span class="lab-chevron" aria-hidden="true"></span></button></div>'
}
let labInline=null;
function labInlineClose(){
 if(!labInline)return;
 const {box,trigger,motion}=labInline;labInline=null;trigger.setAttribute('aria-expanded','false');box.classList.add('is-closing');
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||typeof box.animate!=='function'){motion?.cancel();box.remove();return}
 const style=getComputedStyle(box),from={transform:style.transform,opacity:Number(style.opacity)};
 motion?.cancel();
 const direction=box.style.top==='auto'?1:-1;
 const animation=box.animate([from,{transform:'translateY('+(direction*4)+'px)',opacity:0}],{duration:192,easing:'cubic-bezier(.40,0,1,1)',fill:'both'});
 animation.finished.then(()=>box.remove(),()=>box.remove());setTimeout(()=>box.remove(),240);
}
function labInlineDraw(){const s=labInline;if(!s)return;const {k,source,box,selected}=s;const multi=k==='category';
 const existing=box.querySelector('.lab-inline-options');
 if(existing&&multi){
  for(const button of existing.querySelectorAll('[data-lab-inline-value]')){const key=button.dataset.labInlineValue,active=key?selected.has(key):!selected.size;if(button.classList.contains('is-picked')===active)continue;button.classList.toggle('is-picked',active);button.setAttribute('aria-pressed',String(active));button.querySelector('i').textContent=active?'✓':''}
  const label=box.querySelector('.lab-inline-bottom>span');if(label)label.textContent=tr(selected.size?selected.size+'개 선택':'전체',selected.size?selected.size+'区分選択':'すべて');return;
 }
 box.innerHTML='<div class="lab-inline-options" role="group" aria-label="'+esc(source.label)+'">'+source.opts.map(([id,label])=>{const key=String(id),active=multi?(key?selected.has(key):!selected.size):selected.has(key);const pic=k==='category'&&id&&catAssets[id]?'<img src="'+esc(bootCategorySrc(catAssets[id]))+'" alt="">':'';return '<button type="button" class="lab-inline-option'+(active?' is-picked':'')+'" data-lab-inline-value="'+esc(key)+'" aria-pressed="'+active+'">'+pic+'<span>'+esc(label)+'</span><i aria-hidden="true">'+(active?'✓':'')+'</i></button>'}).join('')+'</div>'+(multi?'<div class="lab-inline-bottom"><span>'+esc(tr(selected.size?selected.size+'개 선택':'전체',selected.size?selected.size+'区分選択':'すべて'))+'</span><button class="lab-primary" type="button" data-lab-inline-apply>'+esc(tr('적용','適用'))+'</button></div>':'');
}
function labInlineOpen(k,trigger){if(labInline?.trigger===trigger){labInlineClose();return}labInlineClose();const source=labChoices.get(k);if(!source)return;const r=locationRoute(),f=labState(r),box=document.createElement('div');box.className='lab-inline-menu'+(k==='category'?' lab-category-menu':'');document.body.append(box);trigger.setAttribute('aria-expanded','true');labInline={k,source,route:r,trigger,box,selected:new Set(k==='category'?labCategories(f.category):[String(f[k]??(k==='recentMode'?'date':source.opts[0]?.[0]??''))])};labInlineDraw();labPositionMenu(box,trigger);if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof box.animate==='function'){const direction=box.style.top==='auto'?1:-1;labInline.motion=box.animate([{opacity:.9,transform:'translateY('+(direction*9)+'px)'},{opacity:1,transform:'translateY(0)'}],{duration:284,easing:'cubic-bezier(.20,.70,.25,1)',fill:'backwards'})}}
function labRefreshSelection(){
 const before=labListSnapshot(),y=scrollY;
 const oldPanel=$('app').querySelector('.lab-detail-tools details');
 const wasOpen=oldPanel&&labPanelExpanded(oldPanel);
 ++filterSerial;if(pendingRegion)region=pendingRegion;pendingRegion=null;filterAnimations.forEach(a=>a.cancel());filterAnimations=[];
 renderPreservingSearch();window.scrollTo({top:y,left:0,behavior:'instant'});
 const panel=$('app').querySelector('.lab-detail-tools details');
 if(wasOpen&&panel&&!panel.open&&!reducedMotion.matches){panel.open=true;labTogglePanel(panel,false)}
 labListAnimate(before);
}
function labInlineApply(){
 const s=labInline;if(!s)return;
 const {trigger,source,k,selected,route}=s,f=labState(route);
 f[k]=k==='category'?[...selected]:[...selected][0]??'';
 f.limit=40;f.open=true;
 labInlineClose();
 trigger.querySelector('strong').textContent=labChoiceLabel(k,source.opts,f[k]);
 trigger.focus({preventScroll:true});
 // Update only the affected list. Keep the open panel, search field and
 // slider handles in place so a selection cannot flash the entire page.
 if(route.view==='tools'){labResults(true);return}
 if(route.view==='player'||route.view==='unit'){labDetail(route,true);return}
 const host=$('app').querySelector(progressiveSelector);
 if(!host||pendingRegion){labRefreshSelection();return}
 const before=labListSnapshot();
 const src=route.view==='decks'?stageRankSourceForPage():route.view==='units'?unitRankSourceForPage():playerRankSourceForPage();
 resetProgressiveTable(host,src,route.view==='decks'?4:3);
 if(route.view==='players')observePlayerAvatars(host);
 const field=$('app').querySelector('input[data-query]');
 if(field?.value)search(field);
 labListAnimate(before);
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&labInline){const trigger=labInline.trigger;labInlineClose();trigger.focus();e.preventDefault()}});
document.addEventListener('click',e=>{if(!labInline)return;const o=e.target.closest('[data-lab-inline-value]');if(o&&labInline.box.contains(o)){const s=labInline,k=o.dataset.labInlineValue;if(s.k==='category'){if(!k)s.selected.clear();else if(s.selected.has(k))s.selected.delete(k);else s.selected.add(k);labInlineDraw()}else{s.selected=new Set([k]);labInlineApply()}return}if(e.target.closest('[data-lab-inline-apply]')){labInlineApply();return}if(!labInline.box.contains(e.target)&&!labInline.trigger.contains(e.target))labInlineClose()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-lab-choose]');if(b){labInlineOpen(b.dataset.labChoose,b)}});

function labInput(k,l,t,v=''){return '<label class="lab-field"><span>'+esc(l)+'</span><input data-lab-field="'+k+'" type="'+t+'" value="'+esc(v)+'"></label>'}
function labIcon(k){const paths={search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',clock:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',history:'<path d="M3 11a9 9 0 1 1 2.4 7M3 5v6h6M12 7v5l3 2"/>',share:'<path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8"/>',report:'<path d="M5 21V4h14l-3 5 3 5H5"/>'};return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(paths[k]||'')+'</svg>'}
const labBtn=(a,l)=>'<button type="button" data-lab-action="'+a+'">'+(['share','report'].includes(a)?labIcon(a):'')+esc(l)+'</button>';
const labNav=(k,l)=>'<a class="lab-action" href="'+esc(href('tools',k))+'">'+esc(l)+'</a>';
const labPanel=(t,b,o=false)=>'<details class="lab-panel"'+(o?' open':'')+'><summary>'+esc(t)+'</summary><div class="lab-body-clip"><div class="lab-body">'+b+'</div></div></details>';
function labState(r=locationRoute()){const k=labKey(r);if(!labFilters.has(k))labFilters.set(k,{});return labFilters.get(k)}
// Start a clean visit; only a history traversal reapplies that visit's snapshot.
function labResetPageState(){labInlineClose();labCancelListMotion();labDrag=null;labFilters.clear();labChoices.clear();region='all'}
function labTrack(r){if(!['stage','unit','player','category','map'].includes(r.view))return;const label=$('app').querySelector('h1')?.textContent;if(!label)return;const link=href(r.view,r.key,r.star);labWrite('recent',[{link,label,view:r.view,key:r.key,star:r.star},...labRead('recent',[]).filter(x=>x.link!==link)].slice(0,20))}
function labHistoryItem(x){let v=x.view,k=x.key,star=x.star;try{if(!v){[v,k,star]=x.link.slice(2).split('/').map(decodeURIComponent)}}catch(_){}let label=x.label,meta=[],pic='';
 if(v==='stage'){const g=stages.get(k);if(g){const r=g.row;label=stageLabel(r);meta=[catLabel(r.category),mapLabel(r)];if(g.crowns.size>1||Number(star)>1)meta.push(crownLabel(Number(star)||[...g.crowns.keys()].sort((a,b)=>a-b)[0]));pic=stageIcon(r)}}
 if(v==='map'){const g=stages.get(maps.get(k)?.[0]);if(g){label=mapLabel(g.row);meta=[catLabel(g.row.category),tr('맵','マップ')];pic=stageIcon(g.row)}}
 if(v==='category'){label=catLabel(k);meta=[tr('스테이지 분류','ステージ区分')];if(catAssets[k])pic='<img class="stage-category-icon" src="'+esc(bootCategorySrc(catAssets[k]))+'" alt="">'}
 if(v==='player'){const p=players.find(p=>p.key===k);if(p){label=p.name;meta=[playerSearchPlatforms(p),tr('전체 순위','総合順位')+' #'+p.rank];pic=playerAvatar(p)}}
 if(v==='unit'){const u=canonicalUnit(k),rank=unitRanking().find(x=>x.id===u);if(rank){label=unitLabel(u);meta=[unitRarity(u)||tr('등급 미확인','レア度不明'),rank.rank===null?tr('사용 기록 없음','使用記録なし'):tr('전체 순위','総合順位')+' #'+rank.rank];pic=unitIcon(u)}}
 return '<a class="lab-history-item lab-standard" href="'+esc(x.link)+'">'+(pic?'<span class="lab-history-icon">'+pic+'</span>':'')+'<span class="lab-history-copy"><strong>'+wrapName(label)+'</strong>'+(meta.length?'<small>'+hanText(meta.join(' · '))+'</small>':'')+'</span><i class="lab-chevron" aria-hidden="true"></i></a>'
}
function labHistory(){const rows=labRead('recent',[]);return '<div class="lab-history-top"><span>'+esc(tr('최근 20개 페이지','最近20ページ'))+'</span>'+labBtn('clear',tr('기록 지우기','履歴を消去'))+'</div>'+(rows.length?'<div class="lab-history-list">'+rows.map(labHistoryItem).join('')+'</div>':'<div class="lab-panel lab-standard lab-history-empty"><span class="lab-tool-icon">'+labIcon('history')+'</span><strong>'+esc(tr('최근 열람한 기록이 없습니다.','閲覧履歴はありません。'))+'</strong><small>'+esc(tr('스테이지, 유닛 또는 플레이어를 열면 여기에 표시됩니다.','ステージ・キャラ・プレイヤーを開くとここに表示されます。'))+'</small>'+labNav('combo',tr('공략 찾아보기','攻略を探す'))+'</div>')}
function labPlayerView(scope){const cats=labCategories(labState({view:'players',key:'',star:''}).category),subset=scope==='kr'?players.filter(p=>KOREAN_PLAYERS.has(p.key)):players;if(!cats.length)return null;let last=-1,rank=0;return subset.map(p=>({...p,count:p.posts.filter(r=>labCategoryMatch(r.category,cats)).length})).filter(p=>p.count>0).sort((a,b)=>b.count-a.count||Number(KOREAN_PLAYERS.has(b.key))-Number(KOREAN_PLAYERS.has(a.key))||a.name.localeCompare(b.name)).map((p,i)=>{if(p.count!==last){last=p.count;rank=i+1}return {...p,rank}})}
function labStageRanking(){const cats=labCategories(labState({view:'decks',key:'',star:''}).category),ranked=stageRanking();if(!cats.length)return ranked;let prev=null,rank=0;return ranked.filter(({g})=>labCategoryMatch(g.row.category,cats)).map(({g},i)=>{if(g.best.slots!==prev){prev=g.best.slots;rank=i+1}return {g,rank}})}

let labChanged=new Set(),labHasPrevious=false;
function labRecordId(r){return String(r.id||JSON.stringify([r.category,r.map,r.stage,r.crown,r.player,r.url]))}
function labSignature(r){return JSON.stringify([r.category,r.map,r.stage,r.crown,r.slots,r.player,r.date,r.url,r.units])}
function labSnapshot(data){
 const previous=labRead('snapshot',null);
 const next=previous?.stamp===data.updated?null:Object.fromEntries(data.records.map(r=>[labRecordId(r),labSignature(r)]));
 if(previous&&previous.stamp!==data.updated){
  labHasPrevious=true;
  labChanged=new Set(Object.keys(next).filter(id=>previous.rows?.[id]!==next[id]));
  labWrite('changes',{stamp:data.updated,ids:[...labChanged]});
 }else{
  const old=labRead('changes',null);
  labHasPrevious=!!old&&old.stamp===data.updated;labChanged=new Set(labHasPrevious?old.ids:[]);
 }
 if(next){
  labWrite('snapshot',{stamp:data.updated,rows:next});
 }
}
function labPredicate(f){
 const cats=labCategories(f.category),[lo,hi]=labRangeValues('max',f.max),[cl,ch]=labRangeValues('crown',f.crown);
 return r=>(!cats.length||cats.includes(r.category))&&r.slots>=lo&&r.slots<=hi&&
  crownCount(r)>=cl&&crownCount(r)<=ch&&(!f.proven||labProven(r));
}
function labMatches(r,f){return labPredicate(f)(r)}
function labSort(rs,s){const a=[...rs];if(s==='recent')a.sort((x,y)=>labDate(y)-labDate(x));if(s==='old')a.sort((x,y)=>(labDate(x)||Infinity)-(labDate(y)||Infinity));if(s==='slots')a.sort((x,y)=>Number(x.slots)-Number(y.slots));if(s==='slotsDesc')a.sort((x,y)=>Number(y.slots)-Number(x.slots));return a}
function labCheck(k,l,v){return '<label class="lab-check"><input type="checkbox" data-lab-field="'+k+'"'+(v?' checked':'')+'>'+esc(l)+'</label>'}
function labControls(r){const f=labState(r),v=r.view;let s=labSelect('category',tr('스테이지 분류','ステージ区分'),labCats(),f.category);
 if(v==='player'){s+=labSelect('sort',tr('정렬','並び替え'),labSorts(),f.sort)+labRange('max',tr('덱 수 조건','枠数条件'),f.max)+labRange('crown',tr('왕관 조건','冠条件'),f.crown)+labCheck('proven',tr('링크·유닛 정보가 있는 기록만','リンク・キャラ記録ありのみ'),f.proven)}
 return labPanel(tr('필터 및 정렬','絞り込み・並び替え'),'<div class="lab-fields">'+s+'</div><div class="lab-actions">'+labBtn('reset',tr('초기화','リセット'))+'<small data-lab-count aria-live="polite"></small></div>',f.open)}

function labDetail(r=locationRoute(),animate=false){const before=animate?labListSnapshot():null,f=labState(r),a=$('app');let n=0;
 if(r.view==='player'){const host=a.querySelector('.player-detail-table');if(!host)return;const {source,count}=playerDetailSource(r.key,f);n=count;resetProgressiveTable(host,source,4,n)}
 if(r.view==='unit'){const host=a.querySelector('.unit-detail-table');if(!host)return;const source=unitDetailSource(r.key,f);n=source.length;resetProgressiveTable(host,source,2,n)}
 const o=a.querySelector('[data-lab-count]');if(o)o.textContent=tr('표시 기록: ','表示件数: ')+n;labListAnimate(before)}
// Apply category selection before generating the table, not by replacing it after mount.
function labUnitRanking(){
 const cat=labCategories(labState({view:'units',key:'',star:''}).category);
 if(!cat.length)return unitRanking();
 const m=new Map();
 for(const x of records)if(validRecord(x)&&cat.includes(x.category))for(const u of recordUnitKeys(x.units).filter(isUnit))m.set(u,(m.get(u)||0)+1);
 let last=-1,rank=0;
 return [...units.keys()].map(u=>[u,m.get(u)||0]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([id,count],i)=>{if(count!==last){last=count;rank=i+1}return {id,entry:{count},rank:count?rank:null}});
}
function labPlayerPosts(p,f){return labSort(p.posts.filter(labPredicate(f)),f.sort||'recent')}
function labInitialDetail(c,r){
 const host=c.querySelector(r.view==='player'?'.player-detail-table':'.unit-detail-table');
 if(!host)return;
 // Both detail builders apply the complete filter before rendering the first batch.
 const count=c.querySelector('[data-lab-count]');
 if(count)count.textContent=tr('표시 기록: ','表示件数: ')+host.dataset.recordCount;
}

let labStageTitleObserver=null;
function labFitStageTitle(c){
 if(labStageTitleObserver){labStageTitleObserver.disconnect();labStageTitleObserver=null}
 const h=c.querySelector('.stage-detail-hero>.stage-detail-title>h1');if(!h)return;
 const host=h.parentElement;let lastWidth=-1;
 const fit=(force=false)=>{if(!h.isConnected)return;const width=h.clientWidth;if(!width||(!force&&width===lastWidth))return;lastWidth=width;h.style.fontSize='';const base=parseFloat(getComputedStyle(h).fontSize),floor=Math.min(base,13);let size=base;
  for(let i=0;i<4&&h.scrollWidth>width+1&&size>floor;i++){size=Math.max(floor,Math.min(size-.25,size*width/h.scrollWidth));h.style.fontSize=size.toFixed(2)+'px'}
  if(h.scrollWidth>width+1){h.tabIndex=0;h.title=h.textContent}else{h.removeAttribute('tabindex');h.removeAttribute('title')}
 };
 fit(true);if(typeof ResizeObserver==='function'){labStageTitleObserver=new ResizeObserver(()=>fit());labStageTitleObserver.observe(host)}
 if(document.fonts?.ready)document.fonts.ready.then(()=>fit(true));
}
function labFooterControls(){
 const label=s=>'<span class="lab-footer-label">'+esc(s)+'</span>';
 const link=(url,s,external=false)=>'<a class="lab-footer-control" href="'+esc(url)+'"'+(external?' target="_blank" rel="noopener noreferrer"':'')+'>'+label(s)+'</a>';
 return link(href('tools','report'),tr('오류·누락 제보','誤り・不足報告'))+link(href('tools','status'),tr('사이트 상태','サイト状態'))+link('https://github.com/noobechan/nogacha/tree/main/fonts',tr('라이선스','ライセンス'),true)+'<a class="lab-footer-control" href="#footer-install" role="button" data-lab-action="install">'+label(tr('홈 화면 추가','ホーム画面に追加'))+'</a>';
}
function labEnhance(c,r){labInlineClose();const v=r.view,f=labState(r);labFitStageTitle(c);
 if(v==='')c.insertAdjacentHTML('beforeend','<section class="lab-home-tools"><div class="lab-home-grid">'+[['combo','search',tr('조건 검색','条件検索'),tr('덱 수 · 왕관 등으로 검색','枠数・冠などで検索')],['recent','clock',tr('최근 공략','最近の攻略'),tr('새로 등록된 기록 확인','新着記録を確認')],['history','history',tr('최근 열람','閲覧履歴'),tr('이전에 본 페이지로 이동','前に見たページへ')]].map(([key,icon,t,sub])=>'<a class="card lab-home-card" href="'+esc(href('tools',key))+'">'+labIcon(icon).replace('<svg ','<svg class="category-icon lab-home-icon" ')+'<span class="lab-tool-copy"><strong>'+esc(t)+'</strong><small>'+esc(sub)+'</small></span></a>').join('')+'</div></section>');
 if(['unit','player'].includes(v)&&c.querySelector('.unit-detail-hero')){c.querySelector('.unit-detail-hero').insertAdjacentHTML('afterend','<div class="lab-detail-tools">'+labControls(r)+'</div>');labInitialDetail(c,r)}
 if(['players','units','decks'].includes(v)){const target=c.querySelector(v==='players'?'.player-ranking-table':v==='units'?'.unit-ranking-table':'.stage-ranking-table');target?.insertAdjacentHTML('beforebegin','<div class="lab-rank-filter'+(v==='players'?' lab-player-rank-filter':'')+'">'+labSelect('category',tr('스테이지 분류','ステージ区分'),labCats(),f.category)+'</div>');if(v==='players'){const tabs=c.querySelector('.player-tabs'),filter=c.querySelector('.lab-player-rank-filter');if(tabs&&filter)filter.append(tabs)}}
 labTrack(r);if(v==='tools'&&['combo','recent'].includes(r.key))labResults();if(v==='tools'&&r.key==='history')observePlayerAvatars(c);
 const footer=$('sync')?.parentElement;if(footer&&footer.dataset.lang!==lang){footer.dataset.lang=lang;footer.querySelector('.lab-footer')?.remove();footer.querySelector('.lab-footer-creator')?.remove();footer.querySelector('.lab-footer-guide')?.remove();footer.insertAdjacentHTML('beforeend','<div class="lab-footer-guide"><a href="'+esc(href('tools','guide'))+'">'+esc(tr('사이트 사용법','サイトの使い方'))+'</a></div><div class="lab-footer">'+labFooterControls()+'</div><div class="lab-footer-creator"><a href="https://www.youtube.com/channel/UC5ZOxYUst4kOWmI-EcBtrWQ" target="_blank" rel="noopener noreferrer"><svg class="lab-creator-youtube" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="4" fill="#ff0033"/><path d="M10 8.5 16 12 10 15.5Z" fill="#fff"/></svg><span>싱싱한뉴비</span></a></div>')}
}

function labGuide(){
 const groups=[
  ['01','검색과 이동','検索と移動','홈에서 스테이지·유닛·플레이어 이름을 검색하세요. 결과를 누르면 상세 기록으로 이동합니다. 스테이지 분류를 누르면 맵과 스테이지 목록을 차례로 볼 수 있습니다.','ホームでステージ・キャラ・プレイヤー名を検索し、結果から詳細へ移動できます。ステージ区分からマップとステージの一覧も順に閲覧できます。','홈 검색','ホーム検索','',''],
  ['02','스테이지 랭킹과 왕관','ステージランキングと冠','기록된 최대 덱 수가 큰 스테이지부터 표시합니다. 동일 덱 수는 같은 순위입니다. 분류를 선택하여 범위를 좁히고, 상세 페이지에서 왕관 버튼을 눌러 해당 난이도의 공략을 확인하세요. 링크 아이콘은 원본 게시물을 엽니다.','記録された最大枠数が多いステージから表示します。同枠数は同順位です。区分を絞り込み、詳細の冠ボタンで難易度別攻略を確認できます。リンクアイコンから元の投稿を開けます。','스테이지 랭킹','ステージランキング','decks',''],
  ['03','유닛 순위와 상세','キャラランキングと詳細','사용 기록 횟수 순으로 정렬합니다. 사용 기록이 없는 유닛은 N/A로 표시합니다. 유닛을 누르면 관련 스테이지와 왕관을 확인할 수 있습니다. 확인된 진화 형태와 별칭은 통합합니다.','使用記録数の順に表示し、使用記録のないキャラはN/Aと表示します。キャラを開くと関連ステージと冠を確認できます。確認済みの進化形態・別名は統合されます。','유닛 순위','キャラランキング','units',''],
  ['04','플레이어 순위와 상세','プレイヤーランキングと詳細','전체 또는 한국을 선택하고 스테이지 분류를 설정할 수 있습니다. 플레이어 상세의 필터 및 정렬에서 덱 수·왕관 등으로 기록을 좁혀 보세요.','全体または韓国を選択し、ステージ区分を設定できます。詳細の絞り込み・並び替えで枠数・冠などから記録を絞り込めます。','플레이어 순위','プレイヤーランキング','players',''],
  ['05','조건 검색','条件検索','분류는 여러 개를 선택한 뒤 적용할 수 있습니다. 덱 수와 왕관의 양쪽 핸들로 범위를 설정하고 정렬을 선택한 후 검색 결과 보기를 누르세요. 양쪽 끝은 전체 범위입니다. 초기화로 기본값을 복원합니다.','複数の区分を選択して適用できます。枠数と冠は両端のハンドルで範囲を指定し、並び替えを選んで検索結果を見るを押します。両端まで広げると全範囲になります。リセットで初期値に戻ります。','조건 검색','条件検索','tools','combo'],
  ['06','최근 공략과 최근 열람','最近の攻略と閲覧履歴','최근 공략에서 등록일 기준의 공략과 이전 방문 이후 변경 기록을 확인할 수 있습니다. 최근 열람은 마지막 20개 페이지를 기억하며 기록 지우기로 삭제할 수 있습니다. 변경 비교와 열람은 현재 브라우저에 저장됩니다.','最近の攻略では登録日順と前回閲覧以降の変更を確認できます。閲覧履歴は直近20ページを保存し、履歴を消去できます。比較用データと履歴は現在のブラウザに保存されます。','최근 공략','最近の攻略','tools','recent'],
  ['07','하단 빠른 이동 바','クイックナビ','왼쪽은 순위 메뉴, 가운데는 홈, 오른쪽은 뒤로 가기입니다. 바를 아래로 끌어 숨긴 후 빈 곳을 두 번 누르면 복원됩니다. 뒤로 가기를 이용하면 이전 페이지의 설정과 스크롤을 복원합니다.','左はランキングメニュー、中央はホーム、右は戻るボタンです。バーを下にドラッグして隠し、余白をダブルタップすると再表示できます。戻ると前のページの設定とスクロール位置が復元されます。','최근 열람','閲覧履歴','tools','history'],
  ['08','언어·테마·홈 화면 추가','言語・テーマ・ホーム画面に追加','상단의 KR·JP와 해·달 버튼으로 언어와 테마를 변경합니다. 처음에는 기기 설정을 따릅니다. 하단 홈 화면 추가로 설치 안내를 확인할 수 있습니다.','上部のKR・JPと太陽・月ボタンで言語とテーマを変更します。初期設定は端末に従います。下部のホーム画面に追加からインストール案内を確認できます。','홈','ホーム','',''],
  ['09','데이터 갱신 및 제보','データ更新と報告','사이트 상태에서 갱신 시각과 기록 현황을 확인하고 데이터 다시 불러오기를 사용할 수 있습니다. 링크가 없거나 미확인인 기록도 포함될 수 있습니다. 오류·누락 제보에서 수정 요청을 보낼 수 있습니다.','サイト状態で更新日時と記録状況を確認し、データの再読み込みができます。リンクなし・未確認の記録も含まれる場合があります。誤り・不足報告から修正を依頼できます。','사이트 상태','サイト状態','tools','status']
 ];
 return '<p class="lab-guide-intro">'+esc(tr('검색부터 공략 확인, 필터와 빠른 이동까지 사이트의 주요 기능을 한눈에 확인하세요.','検索から攻略の確認、絞り込みやクイックナビまで、主な機能を確認できます。'))+'</p>'+groups.map(([n,ko,ja,descKo,descJa,linkKo,linkJa,view,key])=>'<section class="lab-panel lab-standard lab-guide-section"><h2><span class="lab-guide-number">'+n+'</span>'+esc(tr(ko,ja))+'</h2><p>'+esc(tr(descKo,descJa))+'</p><a class="lab-guide-action" href="'+esc(href(view,key))+'">'+esc(tr(linkKo,linkJa))+'<span aria-hidden="true">›</span></a>'+(n==='06'?'<a class="lab-guide-action" href="'+esc(href('tools','history'))+'">'+esc(tr('최근 열람','閲覧履歴'))+'<span aria-hidden="true">›</span></a>':n==='09'?'<a class="lab-guide-action" href="'+esc(href('tools','report'))+'">'+esc(tr('오류·누락 제보','誤り・不足報告'))+'<span aria-hidden="true">›</span></a>':'')+'</section>').join('');
}
function labPage(k){const f=labState(),h=t=>back('','',title(''))+heading(t);
 if(k==='guide')return h(tr('사이트 사용법','サイトの使い方'))+labGuide();
 if(k==='combo')return h(tr('조건 검색','条件検索'))+'<div class="lab-panel lab-standard"><div class="lab-fields">'+labSelect('category',tr('스테이지 분류','ステージ区分'),labCats(),f.category)+labSelect('sort',tr('정렬','並び替え'),labSorts(),f.sort??'')+labRange('max',tr('덱 수 조건','枠数条件'),f.max)+labRange('crown',tr('왕관 조건','冠条件'),f.crown)+'</div>' +'<div class="lab-actions lab-form-actions">'+labBtn('reset',tr('초기화','リセット'))+labBtn('search',tr('검색 결과 보기','検索結果を見る'))+'</div></div><div id="lab-results"></div>';
 if(k==='recent')return h(tr('최근 공략','最近の攻略'))+'<div class="lab-panel lab-standard"><div class="lab-fields">'+labSelect('category',tr('스테이지 분류','ステージ区分'),labCats(),f.category)+labSelect('recentMode',tr('기준','基準'),[['date',tr('최근 등록일','登録日順')],['changed',tr('이전 방문 이후 변경','前回閲覧以降の変更')]],f.recentMode||'date')+'</div><p class="lab-muted lab-recent-note">'+esc(tr('변경 목록은 이 브라우저에서 확인한 이전 데이터와 비교합니다.','変更一覧はこのブラウザの前回データとの比較です。'))+'</p></div><div id="lab-results"></div>';
 if(k==='history')return h(tr('최근 열람','閲覧履歴'))+labHistory();
 if(k==='report')return h(tr('오류·누락 제보','誤り・不足報告'))+'<div class="lab-panel"><div class="lab-fields">'+labSelect('type',tr('제보 유형','報告種類'),[['translation',tr('번역·오탈자','翻訳・誤字')],['missing',tr('누락 기록','不足記録')],['link',tr('링크 오류','リンクエラー')],['other',tr('기타','その他')]],f.type)+labInput('url',tr('관련 페이지 주소','対象ページURL'),'url',f.url||'')+'<label class="lab-field lab-message-field"><span>'+esc(tr('내용','内容'))+'</span><textarea data-lab-field="message" rows="5">'+esc(f.message||'')+'</textarea></label></div><div class="lab-actions">'+labBtn('submit',tr('GitHub 제보 열기','GitHub報告を開く'))+labBtn('copy',tr('내용 복사','内容をコピー'))+'</div></div>';
 if(k==='status')return h(tr('사이트 상태','サイト状態'))+'<div class="lab-panel"><div class="lab-status-stamp"><small>'+esc(tr('마지막 새로고침','最終更新'))+'</small><strong>'+esc(syncTimestamp(updated)||'—')+'</strong></div><p>'+esc(tr('전체 원본 행','全データ行'))+' '+records.length+' · '+esc(tr('링크·유닛 정보 있음','リンク・キャラ記録あり'))+' '+records.filter(labProven).length+'</p><p>'+esc(tr('링크 없음·미확인','リンクなし・未確認'))+' '+records.filter(r=>!/^https?:\/\//i.test(String(r.url))).length+'</p><p class="lab-muted">'+esc(tr('외부 링크의 유효성을 보장하지 않습니다.','外部リンクの有効性は保証しません。'))+'</p>'+((bootCacheFallbacks.size>0)?'<p class="lab-muted" role="status">'+esc(tr('일부 자료를 저장된 이전 버전에서 불러왔습니다.','一部の資料は保存済みの旧バージョンから読み込まれています。'))+'</p>':'')+'<p class="lab-muted" role="status">'+esc(refreshNotice==='loading'?tr('최신 데이터 확인 중…','最新データを確認中…'):refreshNotice==='success'?tr('최신 공략 데이터 확인 완료','最新の攻略データを確認しました'):refreshNotice==='error'?tr('갱신 실패 · 기존 데이터 유지','更新失敗・現在のデータを保持'):'')+'</p>'+labBtn('retry',tr('데이터 다시 불러오기','データ再読み込み')).replace('type="button"',refreshNotice==='loading'?'type="button" disabled aria-busy="true"':'type="button"')+'</div>';
 if(k==='about'){
  const section=(title,body)=>'<section class="lab-panel lab-standard"><h2>'+esc(title)+'</h2>'+body+'</section>';
  const para=s=>'<p>'+esc(s)+'</p>';
  const link=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
  return h(tr('사이트 정보','サイトについて'))+
   section(tr('사이트 소개','サイト概要'),para(tr('냥코대전쟁의 기캐플 공략 기록을 검색하고 비교하기 위한 비공식 팬 사이트입니다. PONOS와 제휴하거나 공식적으로 운영되는 사이트가 아닙니다.','にゃんこ大戦争の無課金攻略記録を検索・比較するための非公式ファンサイトです。ポノスとの提携・公式運営はありません。'))+para(tr('제작: 싱싱한뉴비','制作：싱싱한뉴비')))+
   section(tr('자료 출처 및 권리','出典と権利'),'<p>'+link('https://docs.google.com/spreadsheets/d/12bhVk1tfC9N-U2eU9xie-XoW2gw85acQAukR-W2k3KY/edit',tr('공략 기록 원본 스프레드시트','攻略記録の元スプレッドシート'))+' · '+link('https://github.com/JarJarBlink/JDB','JDB')+' · '+link('https://battlecats.anypupil.com/',tr('냥코대전쟁 DB','にゃんこ大戦争DB'))+' · '+link('https://unavatar.io','Unavatar')+'</p>'+para(tr('게임 이미지와 명칭, 공략 게시물 및 프로필 이미지의 권리는 각 권리자에게 있습니다. 출처 표시는 자료의 재사용 허락을 의미하지 않습니다.','ゲーム画像・名称、攻略投稿、プロフィール画像の権利は各権利者に帰属します。出典表記は再利用許諾を意味しません。'))+'<p>'+link('https://github.com/noobechan/nogacha/tree/main/fonts',tr('폰트 라이선스','フォントライセンス'))+'</p>')+
   section(tr('집계 기준','集計基準'),para(tr('스테이지 랭킹은 원본 기록의 최대 덱 수를 기준으로 내림차순 정렬하며, 동률일 때 날짜가 빠른 기록을 우선 표시합니다. 미출현 표시는 집계 대상에서 제외합니다.','ステージランキングは元記録の最大枠数の降順で、同枠数の場合は日付の早い記録を優先表示します。未出の表示は集計から除外します。'))+para(tr('유닛 순위는 유효 기록별 등장 횟수로 계산하며 동일 유닛의 진화·별칭은 확인된 범위에서 통합합니다. 플레이어 순위는 원본 시트의 플레이어명 기록 수를 기준으로 집계합니다.','キャラ順位は有効記録ごとの登場回数を集計し、確認済みの進化形態・別名を統合します。プレイヤー順位は元シートのプレイヤー名の記録数を集計します。'))+para(tr('링크가 없거나 미확인인 기록도 원본에 따라 표시될 수 있으며, 외부 게시물의 유효성과 기록의 정확성을 보장하지 않습니다.','リンクなし・未確認の記録も元データに従い表示される場合があります。外部投稿の有効性や記録の正確性を保証するものではありません。')))+
   section(tr('데이터 및 브라우저 저장','データとブラウザ保存'),para(tr('공략 데이터는 공개 원본 시트의 스냅샷을 통해 갱신됩니다. 최근 열람 기록, 이전 방문과의 변경 비교 및 오프라인용 자료는 브라우저 저장소에 저장됩니다. 외부 이미지 서비스 및 게시물 접속 시 해당 서비스에 요청이 전송될 수 있습니다.','攻略データは公開元シートのスナップショットを通じて更新されます。閲覧履歴、前回との差分比較、オフライン用資料はブラウザに保存されます。外部画像サービスや投稿へのアクセス時は各サービスに通信が発生する場合があります。'))+para(tr('최근 열람 페이지에서 열람 기록을 삭제할 수 있으며, 전체 사이트 저장 데이터는 브라우저 설정에서 삭제할 수 있습니다.','閲覧履歴ページから履歴を削除できます。サイトの保存データ全体はブラウザ設定から削除できます。')))+
   section(tr('문의 및 정정 요청','お問い合わせ・訂正依頼'),para(tr('오류·누락, 출처, 프로필 이미지의 수정·삭제 요청은 제보 페이지에서 접수할 수 있습니다. GitHub 제보는 공개될 수 있으므로 개인정보를 적지 마세요.','誤り・不足、出典、プロフィール画像の修正・削除依頼は報告ページから受け付けます。GitHubの報告は公開される場合があるため、個人情報は記載しないでください。'))+'<div class="lab-actions">'+labNav('report',tr('오류·누락 제보','誤り・不足報告'))+'</div>');
 }
 return h(tr('도구','ツール'))}
const labResultLists=new WeakMap();
function labResultCard(r){
 return '<article class="lab-panel lab-standard lab-result" data-lab-motion-key="'+esc(labRecordId(r))+'">'+stageMapLink(r,r)+'<div class="lab-muted">'+esc(r.slots)+tr('덱','枠')+' · '+esc(valueLabel(r.player))+' · '+esc(valueLabel(r.date))+' '+postLink(r.url)+'</div><div class="lab-result-units">'+recordUnitKeys(r.units).map(u=>isUnit(u)?anchor('unit',u,unitLabel(u)):esc(unitLabel(u))).join(' · ')+'</div>'+(!labProven(r)?'<small class="lab-muted">'+esc(tr('미확인 기록','未確認記録'))+'</small>':'')+'</article>';
}
function labResults(animate=false){
 const box=$('lab-results');if(!box)return;
 const before=animate?labListSnapshot():null,f=labState(),recent=locationRoute().key==='recent';
 const changed=recent&&f.recentMode==='changed';
 if(changed&&!labHasPrevious){
  labResultLists.delete(box);
  box.innerHTML='<div class="lab-panel lab-standard lab-history-empty"><span class="lab-tool-icon">'+labIcon('history')+'</span><strong>'+esc(tr('비교할 이전 데이터가 없습니다.','比較できる前回データがありません。'))+'</strong><small>'+esc(tr('다음 데이터 갱신 이후부터 변경된 기록을 확인할 수 있습니다.','次回のデータ更新以降、変更された記録を確認できます。'))+'</small></div>';labListAnimate(before);return
 }
 const matches=labPredicate(f);
 const matched=records.filter(r=>validRecord(r)&&matches(r)&&
  (!recent||(labProven(r)&&(changed?labChanged.has(labRecordId(r)):labDate(r)))));
 const rs=labSort(matched,recent?'recent':(f.sort??'')),lim=f.limit||40;
 labResultLists.set(box,rs);
 box.innerHTML='<p class="lab-muted" aria-live="polite">'+esc(tr('검색 결과 ','検索結果 '))+rs.length+'</p>'+
  rs.slice(0,lim).map(labResultCard).join('')+
  (rs.length>lim?labBtn('more',tr('더 보기','もっと見る')):'')+
  (!rs.length?'<div class="lab-panel lab-standard lab-empty">'+esc(none())+'</div>':'');
 labListAnimate(before);
}
function labAppendResults(button,f){
 const box=button.closest('#lab-results'),rs=labResultLists.get(box),start=f.limit||40;
 f.limit=start+40;
 if(!rs){labResults(true);return}
 button.insertAdjacentHTML('beforebegin',rs.slice(start,f.limit).map(labResultCard).join(''));
 animateFreshItems(Array.from(box.querySelectorAll('.lab-result')).slice(start,f.limit));
 if(f.limit>=rs.length)button.remove();
}
async function labCopy(s){try{await navigator.clipboard.writeText(s);return true}catch(_){const t=document.createElement('textarea');t.value=s;document.body.append(t);t.select();let ok=false;try{ok=document.execCommand('copy')}catch(_){}t.remove();return ok}}
function labToast(s){let el=document.getElementById('lab-toast');if(!el){el=document.createElement('div');el.id='lab-toast';el.setAttribute('role','status');document.body.append(el)}el.textContent=s;el.hidden=false;clearTimeout(el.timer);el.timer=setTimeout(()=>el.hidden=true,2500)}
let labInstall=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();labInstall=e});
document.addEventListener('change',e=>{const el=e.target.closest('[data-lab-field]');if(!el)return;const r=locationRoute(),f=labState(r),k=el.dataset.labField;f[k]=el.type==='checkbox'?el.checked:el.value;f.limit=40;f.open=true;if(['player','unit'].includes(r.view))labDetail(r,true);else if(r.view==='tools'&&['recent','combo'].includes(r.key))labResults(true)});
document.addEventListener('input',e=>{const el=e.target.closest('textarea[data-lab-field],input[type="url"][data-lab-field]');if(el)labState()[el.dataset.labField]=el.value});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-lab-action]');if(!b)return;const a=b.dataset.labAction,r=locationRoute(),f=labState(r);
 if(a==='retry'){refreshData();return}if(a==='reset'){labFilters.delete(labKey(r));labRefreshSelection();return}if(a==='search'){f.limit=40;labResults(true);document.getElementById('lab-results')?.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'start'});return}if(a==='more'){labAppendResults(b,f);return}if(a==='clear'){labWrite('recent',[]);render();return}
 if(a==='submit'||a==='copy'){if(!String(f.message||'').trim()){labToast(tr('제보 내용을 입력하세요.','報告内容を入力してください。'));return}const title='[Nogacha] '+(f.type||'translation'),body='Page: '+(f.url||'')+'\n\n'+f.message;if(a==='copy'){labToast(await labCopy(title+'\n'+body)?tr('복사 완료','コピーしました'):tr('복사 실패','コピー失敗'));return}window.open('https://github.com/noobechan/nogacha/issues/new?title='+encodeURIComponent(title)+'&body='+encodeURIComponent(body),'_blank','noopener');return}
 if(a==='install'){e.preventDefault();if(labInstall){labInstall.prompt();await labInstall.userChoice;labInstall=null}else labToast(tr('Safari: 공유 → 홈 화면에 추가 / Chrome: 메뉴 → 앱 설치','Safari: 共有 → ホーム画面に追加 / Chrome: メニュー → インストール'))}
});
// The footer install control has button semantics but the same anchor layout as its siblings.
document.addEventListener('keydown',e=>{if(e.key===' '&&e.target.matches?.('a.lab-footer-control[data-lab-action="install"]')){e.preventDefault();if(!e.repeat)e.target.click()}});
if('serviceWorker' in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));

// The visual viewport can change while the mobile keyboard retracts.
function labPositionMenu(box,anchor){
 if(!box||!anchor?.isConnected)return;
 const r=anchor.getBoundingClientRect(),v=window.visualViewport,gap=5;
 const left=v?.offsetLeft||0,top=v?.offsetTop||0;
 const vw=Math.min(document.documentElement.clientWidth,v?.width||innerWidth),vh=v?.height||innerHeight;
 const above=r.top-top-8,below=top+vh-r.bottom-8,useAbove=below<Math.min(160,above)&&above>below;
 const width=Math.min(r.width,vw-16),height=Math.min(340,Math.max(48,useAbove?above:below));
 box.style.left=Math.max(left+8,Math.min(r.left,left+vw-8-width))+'px';
 box.style.width=width+'px';
 box.style.setProperty('--lab-menu-room',height+'px');
 box.style.top=useAbove?'auto':(r.bottom+gap)+'px';
 box.style.bottom=useAbove?(document.documentElement.clientHeight-r.top+gap)+'px':'auto';
}
let labMenuFrame=0;
function labRepositionMenu(){
 if(!labInline||labMenuFrame)return;
 labMenuFrame=requestAnimationFrame(()=>{
  labMenuFrame=0;
  if(!labInline)return;
  const {box,trigger}=labInline;
  if(!trigger.isConnected||!trigger.getClientRects().length){labInlineClose();return}
  labPositionMenu(box,trigger);
 });
}

// Only condition menus float; the original search results remain in document flow.
window.addEventListener('scroll',e=>{
 if(labInline&&(e.target===document||e.target===window||e.target.contains?.(labInline.trigger)))labInlineClose();
},{passive:true,capture:true});
window.addEventListener('resize',labRepositionMenu);
window.visualViewport?.addEventListener('resize',labRepositionMenu);
window.addEventListener('hashchange',labInlineClose);
document.addEventListener('pointerdown',e=>{if(labInline&&!labInline.box.contains(e.target)&&!labInline.trigger.contains(e.target))labInlineClose()},{capture:true,passive:true});
document.addEventListener('wheel',e=>{if(labInline&&!labInline.box.contains(e.target))labInlineClose()},{capture:true,passive:true});
document.addEventListener('touchstart',e=>{if(labInline&&!labInline.box.contains(e.target)&&!labInline.trigger.contains(e.target))labInlineClose()},{capture:true,passive:true});

'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const html=read('index.html');
const pages=Array.from(html.matchAll(/data-page="(\w+)" href="([^"]+)"/g));
assert.deepEqual(pages.map(m=>m[1]),['decks','units','players']);
for(const [,key,href] of pages)assert(html.includes('data-view="'+key+'" href="'+href+'"'));
const node=()=>{
 const classes=new Set(),events={};
 return {dataset:{},classList:{contains:x=>classes.has(x),toggle(x,b){if(b)classes.add(x);else classes.delete(x)},add:x=>classes.add(x),remove:x=>classes.delete(x)},
  style:{setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},
  attributes:{},removeAttribute(k){delete this.attributes[k]},setAttribute(k,v){this.attributes[k]=v},getAttribute(k){return this.attributes[k]},
  addEventListener(k,f){(events[k]??=[]).push(f)},fire(k,e){e.type=k;for(const f of events[k]||[])f(e)},
  contains(x){return x===this},focus(){this.focused=true},setPointerCapture(){}
 };
};
const [document,window,body,nav,opener,home,back,restore,menu,bar]=Array.from({length:10},node);
const shortcut=pages.map(([,key,href])=>{const link=node(),span=node();link.dataset.page=key;link.setAttribute('href',href);link.querySelector=()=>span;return link});
const hint=node();
document.body=body;document.getElementById=id=>id==='quick-nav'?nav:id==='quick-hint'?hint:restore;
const tabs=pages.map(([,key,href])=>{const a=node();a.dataset.view=key;a.setAttribute('href',href);return a});
document.querySelector=s=>tabs.find(x=>s.includes('"'+x.dataset.view+'"'));
nav.querySelector=s=>s==='.quick-bar'?bar:menu;
bar.querySelector=s=>s==='a'?home:s==='[data-back]'?back:opener;
menu.querySelectorAll=()=>shortcut;
let visits=0;
vm.runInNewContext(read('quick-nav.js'),{document,window,loaded:false,reducedMotion:{matches:false},setTimeout(){},clearTimeout(){},labInlineClose(){},goPrevious(){visits++}});
tabs[2].textContent='プレイヤー順位';
tabs[2].setAttribute('aria-label','プレイヤーランキング');
window.quickNavigation.sync('players','jp');
assert.equal(shortcut[2].querySelector('span').textContent,'プレイヤー順位');
assert.equal(shortcut[2].getAttribute('aria-label'),'プレイヤーランキング');
tabs.forEach((a,i)=>{a.textContent=['스테이지 랭킹','유닛 순위','플레이어 순위'][i];a.setAttribute('aria-label',a.textContent)});
window.quickNavigation.sync('units','kr');
assert.equal(shortcut[2].querySelector('span').textContent,'플레이어 순위');
assert.equal(shortcut[2].getAttribute('aria-label'),'플레이어 순위');
console.log('PASS: KR and JP shortcuts match compact tab text and retain full accessible titles');
assert.equal(shortcut[1].getAttribute('aria-current'),'page');
opener.fire('click',{detail:1});
assert.equal(menu.inert,false);assert.equal(opener.getAttribute('aria-expanded'),'true');
document.fire('keydown',{key:'Escape',preventDefault(){}});assert(menu.inert&&opener.focused);
back.fire('click',{});assert.equal(visits,1);
const at=(y,time,interactive=false)=>({target:{closest:()=>interactive?home:null},pointerId:1,button:0,isPrimary:true,clientX:60,clientY:y,timeStamp:time});
bar.fire('pointerdown',at(10,0,true));bar.fire('pointermove',at(55,100,true));bar.fire('pointerup',at(58,150,true));
assert(nav.inert&&body.classList.contains('quick-tucked'));
assert(!hint.classList.contains('is-visible'));
nav.fire('transitionend',{target:nav,propertyName:'transform'});
assert.equal(hint.textContent,'빈 공간을 두 번 클릭하면 바를 불러올 수 있습니다.');
assert(hint.classList.contains('is-visible'));
hint.fire('click',{});assert(!hint.classList.contains('is-visible'));
let suppressed=false;
bar.fire('click',{detail:1,preventDefault(){suppressed=true},stopImmediatePropagation(){}});assert(suppressed);
const tap=(t,interactive=false)=>{document.fire('pointerdown',at(44,t,interactive));document.fire('pointerup',at(44,t+25,interactive))};
tap(200,true);tap(320,true);assert(nav.inert);
tap(520);tap(1020);assert(nav.inert);
tap(1130);assert(!nav.inert&&restore.hidden);
bar.fire('pointerdown',at(10,1200,true));bar.fire('pointerup',at(60,1300,true));
nav.fire('transitionend',{target:nav,propertyName:'transform'});
assert(nav.inert&&!hint.classList.contains('is-visible'));
tap(1400);tap(1500);assert(!nav.inert);
bar.fire('pointerdown',at(10,1300,true));bar.fire('pointermove',at(23,1420,true));bar.fire('pointerup',at(23,1490,true));assert(!nav.inert);
bar.fire('pointerdown',at(10,1510,true));bar.fire('pointercancel',at(60,1570,true));assert(!nav.inert);
console.log('PASS: shortcut order, route targets, keyboard dismissal, drag, cancellation and empty-space double tap');

 // Both visibility states must retain their motion; the shared color-only rule
 // must not replace the closed menu's transition shorthand.
 const css=read('style-upgrade.css');
 for(const selector of ['.quick-menu{','#quick-nav.is-open .quick-menu{']){
  const rules=css.split(selector).slice(1).map(rule=>rule.split('}')[0]);
  assert(rules.some(rule=>/transition:transform [^;\n]+opacity [^;\n]+visibility 0s/.test(rule)),selector+' retains transform, opacity and visibility transitions');
 }
 assert(!/:is\([^)]*\.quick-menu[^)]*\)\{transition:background-color/.test(css),'generic color-only transition must not override quick menu motion');
 assert(css.includes('@media(prefers-reduced-motion:reduce)'));
 console.log('PASS: quick menu opening/closing transitions and reduced-motion guard');

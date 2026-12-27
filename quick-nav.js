'use strict';
// Fixed outside the zoomed page. The three shortcuts share the top links' hash
// handler, history snapshots and filters. Nothing here creates a second router.
(() => {
 const nav=document.getElementById('quick-nav');
 const bar=nav.querySelector('.quick-bar'),menu=nav.querySelector('.quick-menu');
 const opener=bar.querySelector('[aria-controls]'),home=bar.querySelector('a'),back=bar.querySelector('[data-back]');
 const shortcuts=Array.from(menu.querySelectorAll('a')),restore=document.getElementById('quick-restore');
 const body=document.body;
 let tucked=false,drag=null,ignoreClick=false,tap=null,firstTap=null;
 function close(refocus=false){
  if(!nav.classList.contains('is-open'))return;
  nav.classList.remove('is-open');
  opener.setAttribute('aria-expanded','false');
  menu.inert=true;
  if(refocus)opener.focus({preventScroll:true});
 }
 function open(keyboard=false){
  if(tucked)return;
  labInlineClose();
  menu.inert=false;
  opener.setAttribute('aria-expanded','true');
  nav.classList.add('is-open');
  if(keyboard)shortcuts[0].focus({preventScroll:true});
 }
 const hint=document.getElementById('quick-hint');
 let hintShown=false,hintTimer;
 function hideHint(){
  clearTimeout(hintTimer);
  hint.classList.remove('is-visible');
 }
 function showHint(){
  if(!tucked||hintShown)return;
  hintShown=true;
  clearTimeout(hintTimer);
  hint.classList.add('is-visible');
  hintTimer=setTimeout(hideHint,5000);
 }
 hint.addEventListener('click',hideHint);
 nav.addEventListener('transitionend',event=>{
  if(event.target===nav&&event.propertyName==='transform')showHint();
 });
 function setTucked(next){
  close();
  tucked=next;
  firstTap=null;
  nav.inert=next;
  restore.hidden=!next;
  nav.classList.toggle('is-tucked',next);
  body.classList.toggle('quick-tucked',next);
  hideHint();
  // A drag can finish at the final transform without a transition event.
  if(next&&!hintShown)hintTimer=setTimeout(showHint,reducedMotion.matches?0:320);
 }
 function sync(view,locale){
  const ja=locale==='jp',en=locale==='en';
  nav.setAttribute('aria-label',en?'Quick navigation':ja?'クイックナビ':'빠른 이동');
  opener.setAttribute('aria-label',en?'Rankings':ja?'ランキング一覧':'순위 메뉴');
  home.setAttribute('aria-label',en?'Home':ja?'ホーム':'홈으로 이동');
  back.setAttribute('aria-label',en?'Back':ja?'戻る':'뒤로 가기');
  bar.title=en?'Drag down to hide · Double-tap empty space to show':ja?'下にドラッグして隠す · 余白をダブルタップして表示':'아래로 당겨 숨기기 · 빈 곳을 두 번 눌러 표시';
  restore.textContent=en?'Show bottom bar':ja?'ナビを表示':'하단 바 다시 표시';
  hint.textContent=en?'Double-tap empty space to bring the bar back.':ja?'余白をダブルタップするとバーを再表示できます。':'빈 공간을 두 번 클릭하면 바를 불러올 수 있습니다.';
  for(const link of shortcuts){
   const source=document.querySelector('#nav a[data-view="'+link.dataset.page+'"]');
   // Match the compact tab text on screen and the full title for screen readers.
   const label=source.textContent||source.getAttribute('aria-label');
   link.setAttribute('aria-label',source.getAttribute('aria-label')||label);
   link.setAttribute('href',source.getAttribute('href'));
   const span=link.querySelector('span');
   if(span.textContent!==label)span.textContent=label;
   if(view===link.dataset.page)link.setAttribute('aria-current','page');
   else link.removeAttribute('aria-current');
  }
  close();
 }
 window.quickNavigation={sync};
 if(loaded)sync(locationRoute().view,lang);
 opener.addEventListener('click',e=>nav.classList.contains('is-open')?close():open(e.detail===0));
 back.addEventListener('click',()=>{close();goPrevious()});
 home.addEventListener('click',e=>{
  close();
  if(!locationRoute().view&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
   e.preventDefault();window.scrollTo({top:0,behavior:reducedMotion.matches?'instant':'smooth'});
  }
 });
 menu.addEventListener('click',e=>{if(e.target.closest('a'))close(true)});
 document.addEventListener('pointerdown',e=>{if(!nav.contains(e.target))close()},{passive:true,capture:true});
 document.addEventListener('focusin',e=>{if(!nav.contains(e.target))close()});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&nav.classList.contains('is-open')){close(true);e.preventDefault();return}
  if(!nav.contains(e.target))return;
  if(e.target===opener&&e.key==='ArrowUp'){open(true);e.preventDefault();return}
  const i=shortcuts.indexOf(e.target);
  if(i>=0&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   const pos=e.key==='Home'?0:e.key==='End'?shortcuts.length-1:(i+(e.key==='ArrowDown'?1:-1)+shortcuts.length)%shortcuts.length;
   shortcuts[pos].focus({preventScroll:true});e.preventDefault();
  }
 });
 window.addEventListener('scroll',()=>close(),{passive:true});
 window.addEventListener('pagehide',()=>close());
 restore.addEventListener('click',()=>{setTucked(false);opener.focus({preventScroll:true})});
 // Capture on the original button so a stationary tap retains its native target.
 bar.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||drag||tucked)return;
  ignoreClick=false;
  const owner=e.target.closest('a,button')||bar;
  owner.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,moved:false};
 });
 bar.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const y=e.clientY-drag.y;
  if(!drag.moved&&y<=0)return;
  if(!drag.moved&&Math.abs(y)<6&&Math.abs(e.clientX-drag.x)<8)return;
  if(!drag.moved){close();drag.moved=true;ignoreClick=true;nav.classList.add('is-dragging')}
  nav.style.setProperty('--pull',Math.max(0,Math.min(110,y))+'px');
 });
 function endDrag(e){
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag,dy=e.clientY-d.y,dx=e.clientX-d.x;
  drag=null;
  nav.classList.remove('is-dragging');
  nav.style.removeProperty('--pull');
  if(e.type==='pointerup'&&dy>Math.abs(dx)&&(dy>=32||(dy>16&&e.timeStamp-d.time<180))){
   ignoreClick=true;setTucked(true);
  }
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])bar.addEventListener(name,endDrag);
 bar.addEventListener('click',e=>{
  if(ignoreClick&&e.detail){ignoreClick=false;e.preventDefault();e.stopImmediatePropagation()}
 },true);
 bar.addEventListener('dragstart',e=>e.preventDefault());
 // Only a stationary pair on non-interactive space may restore the bar.
 const blank=e=>!e.target.closest('a,button,input,textarea,select,summary,label,video,audio,iframe,[contenteditable],[role="button"],[role="slider"],.lab-dual-track,.lab-inline-menu,#quick-nav');
 document.addEventListener('pointerdown',e=>{
  if(!tucked)return;
  if(!e.isPrimary||e.button!==0||!blank(e)){tap=firstTap=null;return}
  tap={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
 },{passive:true,capture:true});
 document.addEventListener('pointercancel',()=>{tap=firstTap=null},{passive:true,capture:true});
 document.addEventListener('pointerup',e=>{
  const t=tap;tap=null;
  if(!tucked||!t||t.id!==e.pointerId||!blank(e)||e.timeStamp-t.time>350||Math.hypot(t.x-e.clientX,t.y-e.clientY)>12){firstTap=null;return}
  if(firstTap&&t.time-firstTap.time<335&&Math.hypot(t.x-firstTap.x,t.y-firstTap.y)<30)setTucked(false);
  else firstTap=t;
 },{passive:true,capture:true});
 document.addEventListener('dblclick',e=>{if(tucked&&blank(e)){e.preventDefault();setTucked(false)}});
 const viewport=window.visualViewport;
 function keyboard(){
  const typing=document.activeElement?.matches('input,textarea,[contenteditable="true"]');
  nav.classList.toggle('keyboard-open',!!(typing&&viewport&&viewport.height<innerHeight*.8));
 }
 // Safari can keep the pre-resize fixed layer after collapsing the toolbar.
 // Recheck both controls together after scrolling or keyboard changes have settled.
 const topButton=document.getElementById('to-top');
 let dockTimer;
 function settle(){
  clearTimeout(dockTimer);
  dockTimer=setTimeout(()=>{
   keyboard();
   if(!viewport||viewport.scale!==1||drag||tucked||nav.classList.contains('keyboard-open'))return;
   const bottom=viewport.offsetTop+viewport.height;
   if(bottom<innerHeight*.75)return;
   const edge=parseFloat(getComputedStyle(nav).bottom);
   const previous=parseFloat(nav.style.getPropertyValue('--dock-offset'))||0;
   const dy=bottom-edge-nav.getBoundingClientRect().bottom+previous;
   if(!Number.isFinite(dy)||Math.abs(dy)>innerHeight*.35)return;
   const amount=Math.abs(dy)>1?Math.round(dy)+'px':'0px';
   for(const node of [nav,topButton,hint,document.documentElement])node?.style.setProperty('--dock-offset',amount);
  },160);
 }
 viewport?.addEventListener('resize',keyboard);
 viewport?.addEventListener('resize',settle);
 viewport?.addEventListener('scroll',settle);
 for(const event of ['pageshow','orientationchange','scrollend','resize','scroll'])window.addEventListener(event,settle,{passive:true});
 document.addEventListener('focusin',keyboard);
 document.addEventListener('focusout',keyboard);
})();

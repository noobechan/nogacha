const CACHE='nogacha-v117';
const CORE=["./","index.html","icon-book-256.png?v=1","icon-book.png?v=9","manifest.webmanifest?v=9","fonts/NanumSquareRoundR.woff2","fonts/NanumSquareRoundB.woff2","style-upgrade.css?v=0.24.1","lab.css?v=77","config.js","manual-review.js?v=0.11","unit-catalog.js?v=2","site-upgrade.js?v=0.20","lab.js?v=59","sheet-source.js?v=1","reference.js?v=3","directory.js?v=6","calendar.js?v=3","stage-db.js?v=4","app.js?v=0.26.0","quick-nav.js?v=5","assets/categories/legend.svg?v=2","assets/categories/true-legend.svg?v=2","assets/categories/zero-legend.svg?v=2","assets/categories/other.svg?v=2","assets/categories/behemoth.svg?v=2","assets/categories/gauntlet.svg?v=2","assets/categories/collab.svg?v=2","assets/categories/tower.svg?v=2","assets/categories/crazed.svg?v=2","assets/categories/advent.svg?v=2","assets/unknown-unit.png?v=7"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('nogacha-v')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin||!r.url.startsWith(self.registration.scope))return;
 // Explicitly fresh data requests must never be silently served by the service worker.
 if(r.cache==='no-store'||u.searchParams.has('fresh'))return;
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const immutable=/\.(?:woff2|png|webp|svg)$/.test(u.pathname)||(/\.(?:js|css)$/.test(u.pathname)&&u.searchParams.has('v'));
  if(immutable){const saved=await cache.match(r);if(saved)return saved;}
  try{const res=await fetch(r);if(res.ok)e.waitUntil(cache.put(r,res.clone()).catch(()=>{}));return res;}
  catch(_){return await cache.match(r)||(r.mode==='navigate'?await cache.match('index.html'):undefined)||Response.error();}
 })());
});

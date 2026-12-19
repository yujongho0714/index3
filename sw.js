/* 주소 이동: 옛 서비스워커는 스스로 지우고 새 주소로 보낸다 */
const VERSION = 'moved-arcade';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  try{ const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }catch(err){}
  try{ await self.registration.unregister(); }catch(err){}
  try{ const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach(c => { try{ c.navigate('https://yujongho0714.github.io/arcade/'); }catch(err){} }); }catch(err){}
})()); });
self.addEventListener('fetch', e => { if(e.request.mode === 'navigate'){ e.respondWith(Response.redirect('https://yujongho0714.github.io/arcade/', 302)); } });

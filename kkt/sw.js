/* 쿵쿵따 (오락실 안) : 예전 서버 주소(/qp/..., /api/...)를 Firebase 저장소의 잠긴 파일로 바꿔 준다.
   파일은 도장 코드를 넣은 기기만 받을 수 있다 (저장소 규칙). 받은 파일은 이 기기에 보관해 다시 안 받는다. */
const BUCKET = 'taekwondo-wordgame.firebasestorage.app';
const CACHE = 'kkt-qp-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

/* ---- 로그인 열쇠(토큰): 페이지가 보내준다 ---- */
let TOKEN = null, TOKEN_AT = 0, waiters = [];
self.addEventListener('message', e => {
  if (e.data && e.data.kktToken) { TOKEN = e.data.kktToken; TOKEN_AT = Date.now(); waiters.splice(0).forEach(f => f(TOKEN)); }
});
async function token() {
  if (TOKEN && Date.now() - TOKEN_AT < 40 * 60e3) return TOKEN;
  const cs = await self.clients.matchAll({ type: 'window' });
  cs.forEach(c => c.postMessage({ kktNeedToken: 1 }));
  return new Promise((ok, no) => { waiters.push(ok); setTimeout(() => no(new Error('no token')), 15000); });
}
async function getQP(path) {                         // path: 'av/F/CModelF.png' 같은 저장소 안 경로
  const url = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent('qp/' + path)}?alt=media`;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url); if (hit) return hit;
  const t = await token();
  const r = await fetch(url, { headers: { Authorization: 'Firebase ' + t } });
  if (r.ok) cache.put(url, r.clone());
  return r;
}
const getJSON = p => getQP(p).then(r => r.json());

let MAN = null;
const man = () => MAN || (MAN = getJSON('data/manifest.json').then(m => {
  m.sprLow = {}; for (const k in m.sprites) m.sprLow[k.toLowerCase()] = k;
  m.sndLow = {}; for (const k of m.snd) m.sndLow[k.toLowerCase()] = k;
  m.avLow = { F: {}, M: {} }; for (const g of 'FM') for (const k in m.av[g]) m.avLow[g][k.toLowerCase()] = k;
  return m;
}).catch(e => { MAN = null; throw e; }));
let CAT = null;
const cat = () => CAT || (CAT = getJSON('data/catalog.json').catch(e => { CAT = null; throw e; }));

const nf = () => new Response('not found', { status: 404 });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  const p = u.pathname;
  if (p.startsWith('/qp/') || p.startsWith('/api/')) e.respondWith(route(p, u.searchParams).catch(() => nf()));
});

async function route(p, q) {
  switch (p) {
    case '/qp/catalog': return getQP('data/catalog.json');
    case '/qp/saved': return new Response('null', { headers: { 'Content-Type': 'application/json' } });
    case '/api/words': return getQP('data/words.json');
    case '/api/dict': return getQP('data/dict.txt');
    case '/api/config': return getQP('data/config.json');
    case '/qp/ui': { const m = await man(); const n = q.get('name'); return m.ui[n] ? getQP(`ui/${n}.${m.ui[n]}`) : nf(); }
    case '/qp/icon': { const g = q.get('g'), id = q.get('id') || ''; return /^[FM]$/.test(g) && /^\d{6}$/.test(id) ? getQP(`ic/${g}/${id}.png`) : nf(); }
    case '/qp/ggt': { const f = q.get('f') || ''; const m = f.match(/^(level|place|sound)\/([A-Za-z0-9]+)$/); return m ? getQP(`ggt/${f}.${m[1] === 'sound' ? 'wav' : 'png'}`) : nf(); }
    case '/qp/sound': { const m = await man(); const k = m.sndLow[(q.get('f') || '').toLowerCase()]; return k ? getQP(`snd/${k}.mp3`) : nf(); }
    case '/qp/sprite': {
      const m = await man(); const k = m.sprLow[(q.get('f') || '').toLowerCase()]; if (!k) return nf();
      const [ext, n] = m.sprites[k];
      return ext === 'jpg' ? getQP(`s/${k}.jpg`) : getQP(`s/${k}_${Math.min(+q.get('n') || 0, n - 1)}.png`);
    }
    case '/qp/avatar': return avatar(q);
    case '/qp/emb': { const h = q.get('h') || ''; return /^[0-9a-f]{16}$/.test(h) ? getQP(`emb/${h}.png`) : nf(); }
  }
  return nf();
}

/* ---------------- 아바타 합성 (qplay_core.Library.layers 순서) ---------------- */
const SLOTS = ['hair', 'cloth', 'eye', 'chin', 'ear', 'bg', 'set'];
const bmp = new Map(), done = new Map();
async function sheet(g, name) {
  const m = await man(); const k = m.avLow[g][name.toLowerCase()]; if (!k) return null;
  if (!bmp.has(k)) bmp.set(k, getQP(`av/${g}/${k}.png`).then(r => r.blob()).then(b => createImageBitmap(b)).then(img => ({ img, fr: m.av[g][k] })));
  return bmp.get(k);
}
async function avatar(q) {
  const g = q.get('g'); if (g !== 'F' && g !== 'M') return nf();
  const mi = +q.get('m'); const model = mi >= 1 && mi <= 18 ? mi : 1;
  const c = await cat(); const eq = {};
  for (const s of SLOTS) { const v = q.get(s); if (v && c[g][s].includes(v)) eq[s] = v; }
  const full = q.get('full') === '1';
  const key = JSON.stringify([g, model, eq, full]);
  if (!done.has(key)) done.set(key, draw(g, model, eq, full));
  return new Response(await done.get(key), { headers: { 'Content-Type': 'image/png' } });
}
async function draw(g, model, eq, full) {
  const L = [];
  if (eq.bg) for (const k of ['_00', '_01']) L.push([`CITEM${g}${eq.bg}${k}`, 0]);
  L.push([`CModel${g}`, model]);
  for (const s of ['cloth', 'set', 'chin', 'eye', 'ear']) if (eq[s]) L.push([`CITEM${g}${eq[s]}`, model, true]);
  if (!eq.set) L.push(eq.hair ? [`CITEM${g}${eq.hair}`, model, true] : [`CModel${g}_Head`, model]);
  if (eq.bg) L.push([`CITEM${g}${eq.bg}_02`, 0]);
  const sheets = await Promise.all(L.map(([n]) => sheet(g, n)));
  const cv = new OffscreenCanvas(154, 200), x = cv.getContext('2d');
  L.forEach(([, f, worn], i) => {
    const s = sheets[i]; if (!s) return;
    if (worn && f >= s.fr.length) return;
    const [sx, w, h, px, py] = s.fr[Math.min(f, s.fr.length - 1)];
    x.drawImage(s.img, sx, 0, w, h, 77 - px, 134 - py, w, h);
  });
  if (eq.bg || full) return cv.convertToBlob({ type: 'image/png' });
  const out = new OffscreenCanvas(88, 103);
  out.getContext('2d').drawImage(cv, 33, 32, 88, 103, 0, 0, 88, 103);
  return out.convertToBlob({ type: 'image/png' });
}

/* 큐플레이 열쇠: 익명 로그인 + 도장 코드 회원 확인 + 서비스워커에 로그인 토큰 전달.
   쓰는 곳: 쿵쿵따(kkt/) 와 오락실 종이인형 아바타. */
(function () {
  const CFG = { apiKey: 'AIzaSyBhQaR8YuG4CovQgFBaPKd2nZSO7ZjP0PY', authDomain: 'taekwondo-wordgame.firebaseapp.com',
    projectId: 'taekwondo-wordgame', storageBucket: 'taekwondo-wordgame.firebasestorage.app',
    messagingSenderId: '376591184218', appId: '1:376591184218:web:d4a4ee50773e787e300363' };
  const V = '10.12.2', BASE = `https://www.gstatic.com/firebasejs/${V}/`;
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  let ready = null;
  function boot() {
    return ready || (ready = (async () => {
      if (!window.firebase || !firebase.app) await load(BASE + 'firebase-app-compat.js');
      if (!firebase.auth) await load(BASE + 'firebase-auth-compat.js');
      if (!firebase.firestore) await load(BASE + 'firebase-firestore-compat.js');
      const app = firebase.apps.find(a => a.name === 'qp') || firebase.initializeApp(CFG, 'qp');
      const auth = app.auth(), db = app.firestore();
      const user = await new Promise(ok => { const off = auth.onAuthStateChanged(u => { off(); ok(u); }); });
      if (!user) await auth.signInAnonymously();
      return { app, auth, db };
    })().catch(e => { ready = null; throw e; }));
  }
  async function isMember() {
    const { auth, db } = await boot();
    try { return (await db.collection('qpmembers').doc(auth.currentUser.uid).get()).exists; } catch (e) { return false; }
  }
  async function unlock(code) {
    const { auth, db } = await boot();
    try {
      await db.collection('qpmembers').doc(auth.currentUser.uid).set({ code: String(code).trim(), at: Date.now() });
      return true;
    } catch (e) { return false; }     // 코드가 틀리면 규칙이 거부한다
  }
  /* 서비스워커가 토큰을 달라고 하면 준다 */
  async function feed(sw) {
    const { auth } = await boot();
    const send = async force => { const t = await auth.currentUser.getIdToken(!!force); (sw || navigator.serviceWorker.controller)?.postMessage({ kktToken: t }); };
    navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.kktNeedToken) send(false); });
    await send(false);
    setInterval(() => send(true), 30 * 60e3);
  }
  window.QPKey = { boot, isMember, unlock, feed };
})();

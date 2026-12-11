// 원본 800x600 화면들: 로비 → 대기실 → 상점·분장실. 좌표는 원본 배경 그림의 칸에 맞춘 것.
// game.html 의 config, players, itemMode, start() 를 같이 쓴다.
const scene = { name: '', sel: 0, from: 'lobby', message: '', tab: 1, slot: 'hair', page: 0, bagPage: 0, trying: {} };
let teamMode = localStorage.getItem('kk_teams') === '1';

const SHOP_TABS = [['t0', ['cloth']], ['t1', ['hair']], ['t2', ['eye', 'ear', 'chin']], ['t3', ['set', 'bg']]];
// 분장실의 장비 칸 6개
const EQUIP_BOXES = { hair: [229, 147], cloth: [353, 147], eye: [229, 273], chin: [353, 273], ear: [229, 399], bg: [353, 399] };
const BACKGROUNDS = { lobby: 'Lobby/QBase', room: 'MonLobby/qbase', shop: 'Shp/Qbase', inv: 'Inv/Qbase', lotto: 'chatlottery/qbase' };
const slotName = slot => QP_SLOTS.find(s => s[0] === slot)[1];
const slotOf = (gender, id) => QP_SLOTS.map(s => s[0]).find(s => qpCatalog[gender][s].includes(id));
const me = () => players[scene.sel];

// ---------- 화면에 올리는 도구 ----------
const screen800 = () => document.getElementById('screen800');

function at(el, x, y, w, h) {
  el.classList.add('abs');
  Object.assign(el.style, { left: x + 'px', top: y + 'px' });
  if (w) el.style.width = w + 'px';
  if (h) el.style.height = h + 'px';
  screen800().appendChild(el);
  return el;
}

function pic(src, x, y, w, h) {
  return at(uiImg(src), x, y, w, h);
}

function label(text, x, y, w, className = '') {
  return at(node('div', 'label ' + className, text), x, y, w);
}

// 원본 버튼. 프레임: 0 보통, 2 흐림, 3 밝음
function btn(file, x, y, name, onclick, frame = 0, over = 3) {
  const b = node('button', 'spr');
  b.type = 'button';
  b.setAttribute('aria-label', name);
  b.title = name;
  const img = uiImg(spr(file, frame));
  b.appendChild(img);
  b.onpointerenter = () => img.src = spr(file, over);
  b.onpointerleave = () => img.src = spr(file, frame);
  b.onclick = onclick;
  return at(b, x, y);
}

// 그림 위에 덮는 클릭 영역 (또는 글자 버튼)
function hot(x, y, w, h, name, onclick, className = '', text = '') {
  const b = node('button', 'hot ' + className, text);
  b.type = 'button';
  b.setAttribute('aria-label', name);
  b.onclick = onclick;
  return at(b, x, y, w, h);
}

function nameInput(x, y, w, h) {
  const input = node('input');
  input.value = me().name;
  input.maxLength = 8;
  input.setAttribute('aria-label', '이름');
  input.onchange = () => {
    const old = me().name, name = input.value.trim() || '이름없음';
    // 처음 쓰는 이름이면 모은 돈과 경험치를 가져간다
    if (!records[name] && records[old]) { records[name] = records[old]; delete records[old]; saveRecords(); }
    me().name = name;
    render();
  };
  return at(input, x, y, w, h);
}

function genderTabs(x, y) {
  [['F', 'tfemale', '여자'], ['M', 'tmale', '남자']].forEach(([g, file, name], i) => {
    btn('Shp/' + file, x + i * 40, y, name, () => {
      if (me().gender === g) return;
      // 성별마다 입던 모습을 기억해 두고, 처음이면 기본 아바타
      (me().looks ||= {})[me().gender] = me().qp;
      me().gender = g;
      me().qp = me().looks[g] || defaultLook(g);
      scene.trying = {};
      scene.page = scene.bagPage = 0;
      render();
    }, me().gender === g ? 1 : 0, 1);
  });
}

function fullAvatar(x, y, look = me().qp) {
  pic(qpAvatarUrl(me().gender, look) + '&full=1', x, y, 154, 200);
}

// ---------- G(게임 재화)·경험치·계급 (과금 없음. 게임해서 번 G로만 산다) ----------
// 이름마다 따로 쌓인다
let records = {};
try { records = JSON.parse(localStorage.getItem('kk_records')) || {}; } catch {}
// 훈련봇: [생각하는 시간(초) 최소, 최대, 못 대고 시간 넘길 확률, 계급 그림용 경험치]
const BOTS = { 하수: [3.5, 7, 0.22, 0], 중수: [2, 4.5, 0.08, 5000], 고수: [0.9, 2.2, 0.02, 100000] };
const botRecords = Object.fromEntries(Object.entries(BOTS).map(([level, v]) => [level, { money: 0, xp: v[3], bag: { F: [], M: [] } }]));
const botLevel = name => /^(하수|중수|고수)봇\d?$/.test(name) ? name.slice(0, 2) : '';
// 봇은 전적을 저장하지 않는다
const record = name => botRecords[botLevel(name)] || (records[name] ||= { money: 1000, xp: 0, bag: { F: [], M: [] } });
const saveRecords = () => localStorage.setItem('kk_records', JSON.stringify(records));

const PRICES = { hair: 3000, cloth: 5000, eye: 2000, chin: 2000, ear: 2000, set: 12000, bg: 8000 };
// 원작 쿵쿵따 레벨표: 1~50레벨에서 다음으로 가는 데 필요한 경험치
const LEVEL_NEED = [
  500, 500, 1000, 1000, 1500, 1500, 2000, 2000, 3000, 3000,
  5000, 5000, 7000, 7000, 7000, 9000, 9000, 10000, 10000, 10000,
  15000, 15000, 20000, 20000, 20000, 25000, 25000, 30000, 30000, 30000,
  50000, 60000, 70000, 80000, 90000, 100000, 110000, 120000, 130000, 140000,
  150000, 160000, 170000, 180000, 190000, 200000, 250000, 300000, 500000, 700000,
];
const LEVEL_EASE = 2;      // 원작보다 몇 배 쉽게 할지. 1 이면 원작 그대로
// LEVEL_START[0] = 1레벨이 시작하는 경험치(0), [1] = 2레벨 ...
const LEVEL_START = LEVEL_NEED.reduce((list, need) => [...list, list.at(-1) + need], [0]).map(xp => Math.round(xp / LEVEL_EASE));
const levelOf = xp => Math.min(50, LEVEL_START.findLastIndex(start => xp >= start) + 1);
// 그 레벨의 [시작 경험치, 다음 레벨 경험치]
const levelSpan = level => [LEVEL_START[level - 1], LEVEL_START[level]];
// 계급 아이콘 (넷마블 쿵쿵따). 레벨마다 하나씩, 50레벨부터는 마지막 것
const badgeUrl = level => `/qp/ggt?f=level/${Math.min(level, 50)}`;
// 계급장은 어디서나 닉네임 바로 앞에 한 덩어리로 붙인다
function withBadge(el, name) {
  el.prepend(uiImg(badgeUrl(levelOf(record(name).xp)), 'badge'));
  return el;
}

// 한 판이 끝나면: 참가 10G + 단어마다 3G + 이기면 30G (경험치는 20 + 10 + 100)
// 돈은 일부러 짜게 준다. 옷 하나가 몇 주, 성형은 몇 달 모아야 하는 것
// 사람마다 받은 것을 돌려준다 (리설트창에서 보여준다)
function giveRewards(isWinner) {
  const results = players.map(p => {
    // 연습방은 결과만 보여주고 전적·G·경험치는 안 남긴다
    const r = practice ? { ...record(p.name) } : record(p.name), win = isWinner(p), oldXp = r.xp;
    const money = practice ? 0 : 10 + p.score * 3 + (win ? 30 : 0);
    const xp = practice ? 0 : 20 + p.score * 10 + (win ? 100 : 0);
    r.money += money;
    r.xp += xp;
    if (win) r.win = (r.win || 0) + 1;
    else r.lose = (r.lose || 0) + 1;
    r.words = (r.words || 0) + p.score;
    return { p, win, money, xp, oldXp, newXp: r.xp };
  });
  saveRecords();
  return results;
}

// 상점·분장실의 '캐릭터 정보' 칸 (원본 그림의 줄: 아이디, 캐시, 사이버머니, LEVEL, IQ)
function infoRows(x, w) {
  const r = record(me().name), level = levelOf(r.xp);
  box('승률', x - 61, 396, 57, 18, 'infocover');           // 그림에 박힌 '캐시', '사이버머니'를 덮는다
  box('G', x - 61, 418, 57, 18, 'infocover');
  [me().name, `${winRate(r)}%`, `${r.money} G`, `Lv.${level}`, `EXP ${r.xp}`]
    .forEach((text, i) => {
      const row = label(text, x, 374 + i * 22, w, 'infoval');     // 그림의 라벨 줄은 22 간격, 첫 줄 가운데가 383
      if (i === 0) withBadge(row, text);
    });
}

// ---------- 전적창 (원본 '사용자 정보' 창) ----------
const TICKETS = [
  { id: 'name', title: '닉네임 변경권', price: 20000, help: '닉네임을 한 번 바꿔' },
  { id: 'reset', title: '전적 초기화권', price: 30000, help: '승·무·패를 0으로' },
];
const ticketsOf = name => record(name).tickets ||= { name: 0, reset: 0 };
const isDefaultName = name => /^\d+번$/.test(name);       // 아직 이름을 안 지은 자리는 공짜로 짓는다

// 중간에 그만둔 판은 무승부
function giveDraw() {
  for (const p of players) record(p.name).draw = (record(p.name).draw || 0) + 1;
  saveRecords();
}

function openProfile(index) {
  Object.assign(scene, { sel: index, profile: true, renaming: false, confirming: false, note: '' });
  render();
}

function box(text, x, y, w, h, className) {
  return at(node('div', 'plain ' + className, text), x, y, w, h);
}

// 전적창 왼쪽 아래 라벨. 세 개를 같은 글꼴(Noto Sans KR)로 그려둔 그림
const STAT_LABELS = {
  '경험치': '/qp/emb?h=ee1b9b26a050dffe',
  '단어': '/qp/emb?h=30c15025d8536d4b',
  '정답률': '/qp/emb?h=391b11f0d283b364',
};

function drawProfile() {
  const p = me(), r = record(p.name), tickets = ticketsOf(p.name), level = levelOf(r.xp);
  const ox = 194, oy = 20;                                  // 창의 왼쪽 위
  const close = () => { scene.profile = false; render(); };
  hot(0, 0, 800, 600, '전적창 닫기', close, 'dim');
  pic(spr('Dialogs/userinfo'), ox, oy, 412, 557);

  // 왼쪽 초상화, 오른쪽 이름과 정보
  fullAvatar(ox + 28, oy + 55);
  if (scene.renaming) {
    const input = node('input');
    input.maxLength = 8;
    input.placeholder = '새 닉네임';
    input.setAttribute('aria-label', '새 닉네임');
    at(input, ox + 192, oy + 53, 142, 20);
    hot(ox + 337, oy + 53, 46, 20, '닉네임 확인', () => {
      const name = input.value.trim();
      if (!name || isDefaultName(name)) scene.note = '새 닉네임을 적어줘.';
      else if (records[name]) scene.note = '이미 있는 닉네임이야.';
      else {
        tickets.name--;
        records[name] = r;
        delete records[p.name];
        p.name = name;
        saveRecords();
        scene.renaming = false;
        scene.note = '닉네임을 바꿨어.';
      }
      render();
    }, 'toggle on', '확인');
    input.focus();
  } else withBadge(box(p.name, ox + 190, oy + 53, 193, 20, 'pname'), p.name);
  const win = r.win || 0, draw = r.draw || 0, lose = r.lose || 0, games = win + draw + lose;
  [p.name, p.gender === 'F' ? '여자' : '남자', scene.name === 'room' ? '대기실' : '로비']
    .forEach((text, i) => box(text, ox + 234, oy + 78 + i * 22, 140, 19, 'pvalue'));

  const intro = node('textarea');
  intro.value = r.intro || '';
  intro.maxLength = 60;
  intro.placeholder = '자기소개를 적어줘';
  intro.setAttribute('aria-label', '자기소개');
  intro.oninput = () => { r.intro = intro.value; saveRecords(); };
  at(intro, ox + 193, oy + 198, 187, 64);

  // 색깔 칸 네 개: 승, 무, 패, 판수
  [['승', win], ['무', draw], ['패', lose], ['판수', games]].forEach(([name, value], i) => {
    box(name, ox + 137 + i * 63, oy + 283, 54, 20, 'stathead');
    box(String(value), ox + 137 + i * 63, oy + 306, 54, 30, 'statnum');
  });
  // 원본의 'GEM STAGE' 자리에는 계급 그림
  box('', ox + 28, oy + 273, 66, 43, 'dialogcover');
  pic(badgeUrl(level), ox + 88.5, oy + 282, 30, 30);       // 아래 레벨 숫자 칸(80~127)의 한가운데
  box(String(level), ox + 80, oy + 318, 47, 28, 'plv');
  const rate = games ? Math.round(win / games * 100) : 0;
  box(`승률 ${rate}%  ·  ${r.money} G`, ox + 31, oy + 355, 352, 30, 'strip');

  // 아래 세 줄: 경험치, 맞힌 단어 수, 정답률
  const [base, next] = levelSpan(level), gauge = (y, percent, text) => {
    const bar = box('', ox + 145, oy + y, 229, 19, 'gauge');
    const fill = node('i');
    fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
    bar.append(fill, node('span', '', text));
    fill.animate({ width: ['0%', fill.style.width] }, { duration: 600, easing: 'ease-out' });
  };
  const words = r.words || 0, tries = words + (r.wrong || 0), right = tries ? Math.round(words / tries * 100) : 0;
  gauge(402.5, (r.xp - base) / (next - base) * 100, `${r.xp} / ${next}`);
  // 원본 라벨(경험치·IQ·정답률) 글자를 지우고 같은 글꼴로 다시 쓴다
  ['경험치', '단어', '정답률'].forEach((name, i) => {
    const y = [402, 433.5, 465][i];
    box('', ox + 46, oy + y, 66, 19, 'dialogcover');
    pic(STAT_LABELS[name], ox + 39, oy + y - 1.5, 80, 22).alt = name;
  });
  gauge(434, words / 3, `${words}개`);
  gauge(465, right, `${right}%`);

  // 이용권 쓰기
  hot(ox + 28, oy + 508, 128, 30, '닉네임 변경', () => {
    if (!tickets.name) scene.note = '닉네임 변경권이 없어. 상점의 이용권에서 살 수 있어.';
    else { scene.renaming = !scene.renaming; scene.note = ''; }
    render();
  }, 'toggle', `닉네임 변경 (${tickets.name})`);
  hot(ox + 162, oy + 508, 128, 30, '전적 초기화', () => {
    if (!tickets.reset) scene.note = '전적 초기화권이 없어. 상점의 이용권에서 살 수 있어.';
    else if (!scene.confirming) { scene.confirming = true; scene.note = '한 번 더 누르면 승·무·패가 0이 돼. 되돌릴 수 없어.'; }
    else {
      tickets.reset--;
      Object.assign(r, { win: 0, draw: 0, lose: 0 });          // 판수만. 단어·정답률·경험치·G는 그대로
      saveRecords();
      scene.confirming = false;
      scene.note = '승·무·패를 초기화했어.';
    }
    render();
  }, 'toggle' + (scene.confirming ? ' on' : ''), scene.confirming ? '정말 초기화?' : `전적 초기화 (${tickets.reset})`);
  btn('Dialogs/bt_close', ox + 296, oy + 507, '닫기', close);
  label(scene.note, ox + 20, oy + 540, 372, 'center');
}

// ---------- 서버 랭킹: 1~3등은 단상에, 4등부터는 목록 ----------
const winRate = r => {
  const games = (r.win || 0) + (r.draw || 0) + (r.lose || 0);
  return games ? Math.round((r.win || 0) / games * 100) : 0;
};
// 닉네임을 지었고 한 판이라도 한 사람만, 승점(경험치) 높은 순
const standings = () => Object.entries(records)
  .filter(([name, r]) => !isDefaultName(name) && r.xp > 0)
  .sort((a, b) => b[1].xp - a[1].xp);

function drawRanking() {
  const list = standings(), mine = players[0].name;
  const close = () => { scene.ranking = false; render(); };
  hot(0, 0, 800, 600, '랭킹 닫기', close, 'dim');
  box('', 60, 12, 680, 576, 'rankpanel');
  box('서버 랭킹', 60, 22, 680, 30, 'ranktitle');

  // 단상: 가운데 1등, 왼쪽 2등, 오른쪽 3등
  [[400, 0], [216, 26], [584, 26]].forEach(([cx, down], i) => {
    const entry = list[i];
    pic(DESKS.solo, cx - 50, 172 + down, 100, 74);
    if (!entry) { box('비어 있음', cx - 70, 250 + down, 140, 20, 'rankempty'); return; }
    const [name, r] = entry;
    if (r.look) pic(qpFaceUrl(r.look.gender, r.look.qp), cx - 48, 74 + down, 96, 100).classList.add('contain');     // 아래 끝 = 단상 윗선
    pic(`/qp/ggt?f=place/${i + 1}`, cx - 78, 70 + down, 40, 38);
    withBadge(box(name, cx - 80, 248 + down, 160, 22, 'strip' + (name === mine ? ' mine' : '')), name);
    box(`${r.xp.toLocaleString()}점 · 승률 ${winRate(r)}%`, cx - 85, 272 + down, 170, 18, 'rankstat');
  });

  const cols = [[84, 60], [148, 270], [420, 130], [552, 76], [630, 84]];
  const row = (y, cells, className) => {
    box('', 80, y, 640, 26, className);
    return cells.map((text, i) => box(text, cols[i][0], y + 3, cols[i][1], 20, 'cell'));
  };
  row(324, ['순위', '닉네임', '게임승점', '승률', '레벨'], 'rankhead');
  const rest = list.slice(3), pages = Math.max(1, Math.ceil(rest.length / 6));
  scene.rankPage = ((scene.rankPage || 0) + pages) % pages;
  rest.slice(scene.rankPage * 6, scene.rankPage * 6 + 6).forEach(([name, r], i) => {
    const place = scene.rankPage * 6 + i + 4;
    const cells = row(353 + i * 29, [String(place), name, r.xp.toLocaleString(), winRate(r) + '%', 'Lv.' + levelOf(r.xp)],
      'rankrow' + (name === mine ? ' mine' : ''));
    withBadge(cells[1], name);
  });
  if (!list.length) box('닉네임을 짓고 한 판 하면 여기에 올라와.', 80, 400, 640, 26, 'cell');
  if (pages > 1) {
    btn('Shp/btLeft', 90, 535, '랭킹 이전 쪽', () => { scene.rankPage--; render(); });
    btn('Shp/btRight', 650, 535, '랭킹 다음 쪽', () => { scene.rankPage++; render(); });
    box(`${scene.rankPage + 1} / ${pages}`, 180, 545, 80, 22, 'cell');
  }
  btn('Dialogs/bt_close', 355, 542, '닫기', close);
}

// 상점의 이용권 칸
function drawTickets() {
  const r = record(me().name), have = ticketsOf(me().name);
  TICKETS.forEach((t, i) => {
    const y = 135 + i * 89;
    pic(spr('Shp/itemslot'), 23, y);
    box(`${t.help}.\n전적창에서 써.`, 211, y + 4, 182, 80, 'strip');
    box(t.title.replace(' ', '\n'), 32, y + 9, 68, 68, 'ticket ticket-' + t.id);
    label(`${t.price} G`, 109, y + 12, 90, 'center');
    label(`가진 것 ${have[t.id]}장`, 109, y + 34, 90, 'center dark');
    btn('Shp/btBuy', 161, y + 60, `${t.title} 사기`, () => askBuy({ name: t.title, kind: '이용권', price: t.price }, () => {
      have[t.id]++;
      scene.message = `${t.title}을 샀어. 내 캐릭터를 누르면 쓸 수 있어.`;
    }));
  });
}

// 이름 칸: 처음 한 번은 직접 짓고, 그다음부터는 변경권이 있어야 바꾼다
function nameField(x, y, w, h) {
  if (isDefaultName(me().name)) {                       // 입력칸이면 칸 안 왼쪽에 계급장
    nameInput(x + 19, y, w - 19, h);
    withBadge(at(node('div', 'badgeslot'), x, y, 19, h), me().name);
  } else withBadge(hot(x, y, w, h, '내 전적 보기', () => openProfile(scene.sel), 'namebox', me().name), me().name);
}

// ---------- 사람 ----------
function prepare(p, i) {
  // 예전에 아무거나 입혀주던 때의 저장분은 한 번만 기본 아바타로 되돌린다. 산 것은 이름에 남아 있어 그대로다
  if (!p.basic && !p.bot) Object.assign(p, { qp: defaultLook(p.gender), bag: null, looks: {}, basic: true });
  p.qp ||= defaultLook(p.gender);
  p.outfit ||= {};
  if (!TEAMS.includes(p.team)) p.team = i % 2 ? 'B' : 'A';   // 예전에 저장된 D팀도 여기서 옮긴다
  if (!p.bag || Array.isArray(p.bag)) p.bag = { F: [], M: [] };
  // 전에 산 것은 이름을 따라온다
  for (const g of ['F', 'M']) p.bag[g] = [...new Set([...p.bag[g], ...record(p.name).bag[g]])];
  for (const id of Object.values(p.qp.equip)) {
    if (!p.bag[p.gender].includes(id)) p.bag[p.gender].push(id);
  }
}

function ensurePlayers() {
  players = players.slice(0, config.settings.maxPlayers);
  if (!players.length) players.push(newPlayer(1));
  players.forEach(prepare);
  if (scene.sel >= players.length) scene.sel = 0;
}

function savePlayers() {
  localStorage.setItem('kk_players', JSON.stringify(practice ? roster : players));   // 연습방의 봇은 저장하지 않는다
  localStorage.setItem('kk_teams', teamMode ? '1' : '0');
  localStorage.setItem('kk_mode', itemMode ? 'item' : 'noitem');
  localStorage.setItem('kk_wide', wideWords ? '1' : '0');
  localStorage.setItem('kk_32', rule32 ? '1' : '0');
  localStorage.setItem('kk_hanbang', hanbangOk ? '1' : '0');
  localStorage.setItem('kk_expert', expert ? '1' : '0');
  // 랭킹 단상에 세울 수 있게 지금 모습을 이름에 적어둔다
  for (const p of players) record(p.name).look = { gender: p.gender, qp: p.qp };
  saveRecords();
}

function wear(equip, gender, id) {
  const slot = slotOf(gender, id);
  equip[slot] = id;
  if (slot === 'set') delete equip.hair;
  if (slot === 'hair') delete equip.set;
}

// ---------- 화면 전환 ----------
function showScene(name) {
  if (seatOrder && (name === 'room' || name === 'lobby')) { players = seatOrder; seatOrder = null; }
  if (name === 'lobby' && practice) { players = roster; practice = false; }     // 연습방을 나가면 원래 사람들로
  if ((name === 'shop' || name === 'inv') && (scene.name === 'lobby' || scene.name === 'room')) scene.from = scene.name;
  Object.assign(scene, { name, message: '', trying: {}, page: 0, bagPage: 0, profile: false, ranking: false, making: null, pop: null });
  if (name === 'lobby') scene.sel = 0;
  render();
}

function hideScenes() {
  scene.name = '';
  document.getElementById('scenes').style.display = 'none';
}

function render() {
  ensurePlayers();
  const root = screen800(), scenes = document.getElementById('scenes');
  const waiting = scene.name === 'room';          // 대기는 게임 화면에서 한다. 전적창을 열 때만 위에 덮는다
  scenes.classList.toggle('overlay', waiting);
  scenes.style.display = waiting && !scene.profile ? 'none' : 'block';
  root.textContent = '';
  root.style.backgroundImage = waiting ? 'none' : `url('${spr(BACKGROUNDS[scene.name])}')`;
  if (!waiting) ({ lobby: drawLobby, shop: drawShop, inv: drawInv, lotto: drawLotto })[scene.name]();
  if (scene.ranking) drawRanking();
  if (scene.profile) drawProfile();
  if (scene.making) drawMakeRoom();
  savePlayers();
  if (waiting) draw();
}

function fitScenes() {
  const k = Math.min(innerWidth / 800, innerHeight / 600);
  Object.assign(screen800().style, {
    transform: `scale(${k})`, left: (innerWidth - 800 * k) / 2 + 'px', top: (innerHeight - 600 * k) / 2 + 'px',
  });
}

// ---------- 연습방: 일반 방과 똑같은데 상대가 훈련봇 ----------
function botName(level, except) {
  const taken = new Set(players.filter(p => p !== except).map(p => p.name));
  let name = `${level}봇`;
  for (let n = 2; taken.has(name); n++) name = `${level}봇${n}`;
  return name;
}
function newBot(level = '중수') {
  const gender = Math.random() < 0.5 ? 'F' : 'M';
  return { name: botName(level), bot: level, gender, outfit: {}, qp: randomLook(gender), lives: 0, ready: true };
}
function setBotLevel(p) {
  const levels = Object.keys(BOTS);
  p.bot = levels[(levels.indexOf(p.bot) + 1) % levels.length];
  p.name = botName(p.bot, p);
}

// ---------- 로비 ----------
function enterRoom() {
  if (players.length < 2) players.push(practice ? newBot() : newPlayer(2));
  players.forEach(p => p.ready = Boolean(p.bot));
  showScene('room');
}

// 만들어 둔 방. 한 기기에서 하는 게임이라 한 번에 하나
let myRoom = null;
try { myRoom = JSON.parse(localStorage.getItem('kk_room')); } catch {}

function openMakeRoom() {
  scene.making = { practice: false, title: '', map: myRoom?.map || 'sea' };
  render();
}
// 방이 있으면 들어가고, 없으면 만들기 창부터
const joinRoom = () => myRoom ? enterRoom() : openMakeRoom();

// 방 카드 한 장: 위는 방 제목 줄, 아래는 자리 여섯 칸
function roomCard(y, number, open) {
  const bar = pic(spr('Lobby/lt_room_back', open ? 2 : 0), 24, y);
  if (open) {
    pic(spr('Lobby/lt_room_img'), 40, y + 7);
    label(number, 103, y + 3, 66, 'center');
    label(myRoom.title, 172, y + 3, 236, 'center');
    label(`${players.length} / ${config.settings.maxPlayers}`, 414, y + 3, 78, 'center dark');
  } else {
    bar.classList.add('vacant');
    label(number, 103, y + 3, 66, 'center');
    label('빈 방', 172, y + 3, 236, 'center');
  }
  for (let i = 0; i < SEATS; i++) {
    const x = 36 + i * 77, p = open ? players[i] : null;
    const cell = pic(spr('MonLobby/MonBagBack', p ? 0 : 2), x, y + 28, 62, 48);
    if (!open) cell.classList.add('vacant');
    if (p) pic(qpFaceUrl(p.gender, p.qp), x + 8, y + 30, 46, 43).classList.add('contain');
  }
  if (open) hot(24, y, 472, 78, `${number}번 방 들어가기`, enterRoom, 'card');
  else {
    pic(spr('Lobby/bt_makeroom'), 206, y + 37);
    hot(24, y, 472, 78, `${number}번 방 만들기`, openMakeRoom, 'card');
  }
}

// 내 정보칸의 틀. 전적창(원본 '사용자 정보' 창)에서 오려낸 것
const MYCARD = {
  card: '/qp/emb?h=7c85988f24cea6ab',
  well: '/qp/emb?h=851085f495479a65',
  bar: '/qp/emb?h=d9871d7c39a22f7d',
  line: '/qp/emb?h=59569cda3a66c08a',
};

// 로비 오른쪽 목록: 닉네임 · 성별 · 위치. 온라인이 아니라서 이 기기에서 해본 사람들이다
const USER_ROWS = 7;
function userList() {
  const inRoom = new Map((myRoom ? players : [players[0]]).map((p, i) => [p.name, { gender: p.gender, index: i }]));
  const others = Object.entries(records).filter(([name]) => !inRoom.has(name) && !isDefaultName(name) && !botLevel(name))
    .map(([name, r]) => [name, { gender: r.look?.gender }]);
  const all = [...inRoom, ...others], tab = scene.userTab || 'all';
  // 로비에서 보는 동안엔 이 기기에서 게임 중인 사람이 없다 (진행중은 온라인이 생기면 찬다)
  const list = tab === 'all' ? all : tab === 'wait' ? [...inRoom] : [];
  const pages = Math.max(1, Math.ceil(list.length / USER_ROWS));
  const page = ((scene.userPage || 0) + pages) % pages;
  scene.userPage = page;

  box('', 536, 92, 249, 224, 'ulist');
  [['all', '전체'], ['wait', '대기실'], ['play', '진행중']].forEach(([id, name], i) => {
    hot(541 + i * 66, 96, 63, 21, `목록 ${name}`, () => { scene.userTab = id; scene.userPage = 0; render(); },
      'utab' + (tab === id ? ' on' : ''), name);
  });
  [['닉네임', 541, 139], ['성별', 683, 36], ['위치', 722, 59]].forEach(([name, x, w]) => box(name, x, 120, w, 20, 'uhead'));
  for (let i = 0; i < USER_ROWS; i++) {
    const y = 142 + i * 21, entry = list[page * USER_ROWS + i];
    box('', 541, y, 240, 20, 'urow' + (entry && entry[0] === players[0].name ? ' mine' : ''));
    if (!entry) continue;
    const [name, { gender, index }] = entry;
    withBadge(box(name, 543, y, 137, 20, 'uname'), name);
    if (gender) pic(spr(gender === 'F' ? 'Shp/tfemale' : 'Shp/tmale', 1), 693, y + 2, 16, 16);
    box(index !== undefined ? '대기실' : '-', 722, y, 59, 20, 'uplace');
    if (index !== undefined) hot(541, y, 240, 20, `${name} 전적 보기`, () => openProfile(index));
  }
  if (!list.length) box(tab === 'play' ? '게임 중인 사람이 없어' : '대기 중인 사람이 없어', 541, 200, 240, 20, 'uplace');
  hot(716, 292, 26, 19, '목록 이전 쪽', () => { scene.userPage--; render(); }, 'utab', '▲');
  hot(755, 292, 26, 19, '목록 다음 쪽', () => { scene.userPage++; render(); }, 'utab', '▼');
  box(`${list.length}명 · ${page + 1}/${pages}`, 541, 292, 160, 19, 'ucount');
}

function drawLobby() {
  box('', 258, 76, 52, 18, 'lobbycover');          // 배경에 박힌 Title · User 글자는 가린다
  box('', 446, 76, 48, 18, 'lobbycover');
  [0, 1, 2].forEach(i => roomCard(77 + i * 82, `00${i + 1}`, i === 0 && Boolean(myRoom)));

  btn('Lobby/bt_makeroom', 140, 328, '방만들기', openMakeRoom);
  btn('Lobby/bt_quickjoin', 276, 328, '방 바로가기', joinRoom);

  hot(564, 28, 104, 26, '복권방', () => showScene('lotto'), 'toggle on small', '복권방');
  hot(676, 28, 104, 26, '서버 랭킹', () => { scene.ranking = true; scene.rankPage = 0; render(); }, 'toggle on small', '서버 랭킹');

  userList();
  // 목록 밑: 카드 안에 증명사진, 닉네임, 레벨·G·승률. 그 밑에 분장실·상점
  // 배경 패널의 안쪽은 x 539~779. 카드는 아래 홈과 같은 폭(543~775)
  const mine = record(me().name);
  at(node('div', 'mycard'), 543, 312, 232, 113).style.borderImageSource = `url(${MYCARD.card})`;
  at(node('div', 'mywell'), 553, 321, 76, 95).style.borderImageSource = `url(${MYCARD.well})`;
  const photo = at(node('div', 'myphoto'), 556, 324, 70, 89);
  photo.appendChild(uiImg(qpFaceUrl(me().gender, me().qp)));
  hot(553, 321, 76, 95, '내 전적 보기', () => openProfile(0));
  at(node('div', 'mybar'), 635, 321, 131, 23).style.borderImageSource = `url(${MYCARD.bar})`;
  nameField(636, 321, 129, 23);
  [['레벨', levelOf(mine.xp)], ['G', mine.money], ['승률', `${winRate(mine)}%`]].forEach(([name, value], i) => {
    const y = 347 + i * 23;
    box(name, 639, y, 40, 20, 'mykey');
    box(String(value), 681, y, 82, 20, 'myvalue');
    pic(MYCARD.line, 637, y + 20, 128, 3);
  });
  btn('Shp/btCharInv', 599, 428, '캐릭터 분장실', () => showScene('inv'));
  btn('Inv/btBuyChar', 537, 461, '아이템 쇼핑', () => showScene('shop'));
  label('방을 만들거나 방 카드를 누르면 대기실로 들어가.\n상점에서 아이템을 사고, 분장실에서 입어.\n지금은 이 기기 한 대에서 돌아가며 하는 방이야.', 36, 384, 440, 'chat');
}

// ---------- 복권방 (원본 '큐플 복권방') ----------
// 동그라미 셋이 같으면 그 돈, 아래 보너스 막대 셋이 같으면 500 G 더.
// 평균으로는 산 값의 70~75% 만 돌려받는다 (돈이 풀리지 않게)
const LOTTO_AMOUNTS = [500, 1000, 5000, 10000, 50000, 100000];       // money 그림 0~5번의 글자
const LOTTO_ODDS = {                                                  // 값: [당첨금, 확률]
  100: [[500, .07], [1000, .02], [5000, .002]],
  500: [[1000, .12], [5000, .025], [10000, .007], [50000, .0006]],
  1000: [[5000, .08], [10000, .018], [50000, .0016], [100000, .0004]],
};
// 긁는 칸의 가운데 (복권 그림 안 좌표)와 벗겨지는 그림 10장의 기준점
const LOTTO_SPOTS = [[146, 65], [227, 65], [307, 65], [146, 102], [227, 102], [307, 102]];
const LOTTO_ANCHOR = [
  [[37, 21], [36, 21], [34, 21], [27, 21], [27, 21], [16, 20], [7, 20], [2, 14], [-8, 11]],
  [[36, 9], [34, 9], [32, 9], [27, 9], [21, 9], [11, 9], [5, 9], [-12, 9], [-19, 8]],
];
const LOTTO_DONE = 9;

function newTicket(price) {
  let roll = Math.random(), prize = 0;
  for (const [amount, chance] of LOTTO_ODDS[price]) {
    if (roll < chance) { prize = amount; break; }
    roll -= chance;
  }
  const bonus = Math.random() < price / 10000 ? 500 : 0;
  // 당첨이면 같은 것 셋, 아니면 셋이 다 같지는 않게
  const three = (win, pool) => {
    if (win) return [win, win, win];
    let line;
    do line = [0, 1, 2].map(() => pool[Math.floor(Math.random() * pool.length)]);
    while (line[0] === line[1] && line[1] === line[2]);
    return line;
  };
  return {
    price, prize: prize + bonus, done: false, cells: [0, 0, 0, 0, 0, 0],
    amounts: [...three(prize, LOTTO_ODDS[price].map(o => o[0])), ...three(bonus, [500, 1000, 5000])],
  };
}

function buyTicket(price) {
  const r = record(me().name), tickets = (r.lotto ||= [null, null, null, null, null, null]);
  let i = tickets.findIndex(t => !t);
  if (i < 0) i = tickets.findIndex(t => t.done);
  if (i < 0) scene.message = '자리가 없어. 먼저 긁어.';
  else if (r.money < price) scene.message = `${price - r.money} G 모자라.`;
  else {
    r.money -= price;
    tickets[i] = newTicket(price);
    scene.message = `${price} G 복권을 샀어. 은색 칸을 문질러서 긁어.`;
    saveRecords();
  }
  render();
}

function scratch(ticket, cell, cover, steps) {
  if (ticket.cells[cell] >= LOTTO_DONE) return;
  ticket.cells[cell] = Math.min(LOTTO_DONE, ticket.cells[cell] + steps);
  placeCover(cover, cell, ticket.cells[cell]);
  if (Date.now() - (scene.scratched || 0) > 220) { scene.scratched = Date.now(); sound('scratch'); }
  if (ticket.cells[cell] < LOTTO_DONE) return;
  if (!ticket.done && ticket.cells.every(n => n >= LOTTO_DONE)) {
    const r = record(me().name);
    ticket.done = true;
    r.money += ticket.prize;
    scene.pop = { prize: ticket.prize, at: r.lotto.indexOf(ticket) };
    scene.message = ticket.prize ? `당첨! ${ticket.prize} G 받았어.` : '꽝이야.';
    saveRecords();
    sound(ticket.prize ? 'win' : 'wrong');
    render();
  } else saveRecords();
}

// 칸마다 벗겨진 정도(0~9)에 맞는 그림을 원래 자리에 놓는다
function placeCover(cover, cell, step) {
  const kind = cell < 3 ? 0 : 1;
  if (step >= LOTTO_DONE) { cover.style.display = 'none'; return; }
  const [ax, ay] = LOTTO_ANCHOR[kind][step];
  cover.src = spr('chatlottery/cover' + kind, step);
  cover.style.left = +cover.dataset.cx - ax + 'px';
  cover.style.top = +cover.dataset.cy - ay + 'px';
}

const lottoSlot = i => [i % 2 ? 407 : 38, 89 + Math.floor(i / 2) * 121];

function drawLotto() {
  const r = record(me().name), tickets = r.lotto || [null, null, null, null, null, null];
  const nextEmpty = tickets.findIndex(t => !t);
  tickets.forEach((ticket, i) => {
    const [x, y] = lottoSlot(i);
    if (!ticket) {
      if (i === nextEmpty) pic(spr('chatlottery/lottery', 0), x, y, 355, 120);
      return;
    }
    pic(spr('chatlottery/lottery', 1), x, y, 355, 120);
    LOTTO_SPOTS.forEach(([sx, sy], cell) => {
      const cx = x + sx, cy = y + sy, round = cell < 3;
      const [w, h] = round ? [67, 36] : [69, 15];
      box('', cx - w / 2, cy - h / 2, w, h, 'foil' + (round ? ' round' : ''));
      const amount = LOTTO_AMOUNTS.indexOf(ticket.amounts[cell]);
      const text = pic(spr('chatlottery/money', amount), cx - (amount > 3 ? 24 : 18), cy - 6);
      text.classList.add('prize');
      const cover = pic(spr('chatlottery/cover' + (round ? 0 : 1), 0), 0, 0);
      cover.classList.add('foilcover');
      Object.assign(cover.dataset, { cx, cy });
      placeCover(cover, cell, ticket.cells[cell]);
      if (ticket.done) return;
      const pad = hot(cx - 37, cy - (round ? 21 : 10), 74, round ? 42 : 20, '복권 긁기', null, 'scratch');
      let last = null, moved = 0;
      pad.onpointerdown = e => {
        pad.releasePointerCapture?.(e.pointerId);       // 누른 채로 옆 칸까지 문지를 수 있게
        last = [e.clientX, e.clientY];
        scratch(ticket, cell, cover, 2);
      };
      pad.onpointermove = e => {
        if (!e.buttons) { last = null; return; }
        if (last) moved += Math.hypot(e.clientX - last[0], e.clientY - last[1]);
        last = [e.clientX, e.clientY];
        const steps = Math.floor(moved / 18);
        if (steps) { moved %= 18; scratch(ticket, cell, cover, steps); }
      };
      pad.onkeydown = e => { if (e.key === 'Enter') scratch(ticket, cell, cover, 3); };
    });
    if (ticket.done) box(ticket.prize ? `${ticket.prize} G 당첨` : '꽝', x + 8, y + 62, 90, 22, 'stamp' + (ticket.prize ? ' won' : ''));
  });
  // 가진 돈 전광판 (아홉 자리)
  [...String(Math.min(r.money, 999999999))].reverse().forEach((digit, i) => pic(spr('chatlottery/lcd', +digit), 745 - i * 16, 454));
  label(scene.message || '복권을 사고 은색 칸 여섯 개를 다 긁어.\n위 동그라미 셋이 같으면 그 돈, 아래 막대 셋이 같으면 500 G 더.', 22, 500, 490, 'chat');
  [100, 500, 1000].forEach((price, i) => btn('chatlottery/' + price, 527, 496 + i * 27, `${price} G 복권 사기`, () => buyTicket(price), 0, 1));
  btn('Launcher/btExit', 677, 522, '나가기', () => showScene('lobby'));
  if (scene.pop) showLottoResult(scene.pop);
}

// 당첨이면 박이 터지고, 아니면 그 복권 위에 '꽝'
function showLottoResult({ prize, at: slot }) {
  const close = () => { scene.pop = null; render(); };
  const [x, y] = lottoSlot(slot);
  if (prize) hot(0, 0, 800, 600, '당첨 창 닫기', close, 'shade');
  const art = prize ? 'chatlottery/yes' : 'chatlottery/no';
  // [왼쪽 기준점, 위 기준점]
  const anchors = prize ? [[70, 0], [113, 0], [119, 0], [119, 0], [119, 0]] : [[67, 28], [86, 52], [114, 60], [146, 54], [158, 60]];
  const img = pic(spr(art, 0), 0, 0);
  img.style.pointerEvents = 'none';
  const win = prize ? box(`${prize.toLocaleString()} G 당첨!`, 250, 512, 300, 34, 'jackpot') : null;
  let step = 0;
  const next = () => {
    if (!img.isConnected) return;
    const [ax, ay] = anchors[step];
    img.src = spr(art, step);
    img.style.left = (prize ? 400 : x + 178) - ax + 'px';
    img.style.top = (prize ? 70 : y + 60) - ay + 'px';
    if (++step < anchors.length) setTimeout(next, prize ? 170 : 90);
    else if (!prize) setTimeout(() => { img.remove(); scene.pop = null; }, 900);
  };
  next();
  win?.setAttribute('role', 'status');
}

// 맵: [id, 이름, 원본 그림, 그림 크기, 쓸 부분(x, y, 너비, 높이), 열리는 레벨(없으면 처음부터)]
const MAPS = [
  ['sea', '바다섬', 'QASCommon/qbase', [1602, 902]],
  ['deep', '바닷속', 'SBrain/6_base', [520, 320]],
  ['field', '들판', 'SBrain/5_L00_base', [520, 320]],
  ['sky', '맑은 하늘', 'SBrain/3-base', [520, 320]],
  ['palace', '기와집', 'SBrain/7_base', [520, 320]],
  ['road', '시냇가 길', 'QMonOx/qbase', [800, 600], [8, 8, 784, 497]],
  ['ball', '구슬 나라', 'SBrain/2-base', [520, 320]],
  ['number', '숫자 나라', 'SBrain/10_base', [520, 320]],
  ['xmas', '눈 오는 날', 'SBrain/3_base(x_mas)', [520, 320], null, 3],
  ['math', '수학 시간', 'SBrain/1-base', [520, 320], null, 5],
  ['abyss', '깊은 바다', 'Sgg/qbase', [800, 600], [8, 8, 784, 470], 7],
  ['matrix', '매트릭스', 'SBrain/8_base', [520, 320], null, 10],
  ['space', '우주', 'SBrain/priv_space', [782, 454], null, 15],
];
const MAP_ROWS = 8;
// 방장의 레벨로 맵이 열린다
const mapLocked = m => (m[5] || 1) > levelOf(record(players[0].name).xp);
const mapOf = id => MAPS.find(m => m[0] === id) || MAPS[0];

// 그림의 쓸 부분이 w x h 칸을 꽉 채우게
function paintMap(el, id, w, h) {
  const [, , file, [iw, ih], crop] = mapOf(id), [cx, cy, cw, ch] = crop || [0, 0, iw, ih];
  const k = Math.max(w / cw, h / ch);
  Object.assign(el.style, {
    backgroundImage: `url('${spr(file)}')`, backgroundSize: `${iw * k}px ${ih * k}px`,
    backgroundPosition: `${-(cx * k + (cw * k - w) / 2)}px ${-(cy * k + (ch * k - h) / 2)}px`,
  });
}

// 원본 '방만들기' 창. 왼쪽에서 맵을 고르고, 오른쪽에서 미리 보고 종류를 정한다
function drawMakeRoom() {
  const m = scene.making, x = 194, y = 70;
  hot(0, 0, 800, 600, '', () => {}, 'dim');
  pic(spr('Dialogs/makeroom'), x, y);
  const pages = Math.ceil(MAPS.length / MAP_ROWS);
  m.page ??= Math.floor(MAPS.indexOf(mapOf(m.map)) / MAP_ROWS);
  m.page = (m.page + pages) % pages;
  MAPS.slice(m.page * MAP_ROWS, (m.page + 1) * MAP_ROWS).forEach((map, i) => {
    const [id, name, , , , need] = map, locked = mapLocked(map);
    const row = hot(x + 40, y + 57 + i * 28, 106, 19, `맵 ${name}`, () => {
      if (locked) m.note = `${name}: 레벨 ${need}부터`;
      else Object.assign(m, { map: id, note: '' });
      render();
    }, 'pick' + (m.map === id ? ' on' : '') + (locked ? ' locked' : ''), locked ? `Lv.${need}` : name);
    if (locked) row.prepend(uiImg(badgeUrl(need), 'badge'));
  });
  hot(x + 213, y + 262, 34, 20, '맵 이전 쪽', () => { m.page--; render(); }, 'toggle small', '◀');
  box(`맵 ${m.page + 1} / ${pages}`, x + 250, y + 262, 82, 20, 'mapname');
  hot(x + 335, y + 262, 34, 20, '맵 다음 쪽', () => { m.page++; render(); }, 'toggle small', '▶');
  paintMap(box('', x + 207, y + 63, 167, 93, 'mapview'), m.map, 167, 93);
  box(mapOf(m.map)[1], x + 207, y + 169, 167, 20, 'mapname');
  [['일반 게임', false], ['연습 모드', true]].forEach(([name, practiceMode], i) => {
    hot(x + 213 + i * 80, y + 195, 75, 26, name, () => { m.practice = practiceMode; render(); },
      'toggle small' + (m.practice === practiceMode ? ' on' : ''), name);
  });
  box(m.note || (m.practice ? '하수·중수·고수 봇이랑\n전적에는 안 남아' : '2~6명 개인전·팀전\n전적과 G가 쌓여'), x + 207, y + 226, 167, 34, 'mapnote');

  const input = node('input');
  input.value = m.title;
  input.maxLength = 16;
  input.placeholder = m.practice ? '연습 모드' : `${players[0].name}의 방`;
  input.setAttribute('aria-label', '방제목');
  input.oninput = () => m.title = input.value;
  input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) makeRoom(); };
  Object.assign(at(input, x + 108, y + 296, 251, 19).style, { padding: '0 6px', boxSizing: 'border-box', borderRadius: '2px', background: '#fff' });
  box('', x + 26, y + 323, 360, 34, 'dialogcover');     // 비밀번호 줄은 안 쓴다

  btn('Dialogs/bt_confirm', x + 108, y + 381, '확인', makeRoom);
  btn('Dialogs/bt_cancel', x + 214, y + 381, '취소', () => { scene.making = null; render(); });
}

function makeRoom() {
  const m = scene.making, title = m.title.trim();
  scene.making = null;
  if (m.practice) {
    trainingRoom = { title: title || '연습 모드', map: m.map };
    savePlayers();
    roster = players;                       // 대기실 사람들은 따로 두고, 나와 봇만 앉힌다
    players = [roster[0]];
    practice = true;
    enterRoom();
    return;
  }
  myRoom = { title: title || `${players[0].name}의 방`, map: m.map };
  localStorage.setItem('kk_room', JSON.stringify(myRoom));
  players = [players[0]];
  enterRoom();
}
let trainingRoom = { title: '연습 모드', map: 'sea' };

// ---------- 대기실 ----------
function roomProblem() {
  if (players.length < 2) return '두 명 이상이어야 해. 빈자리를 눌러서 사람을 넣어.';
  const waiting = players.slice(1).filter(p => !p.ready && !p.bot);
  if (waiting.length) return `아직 READY 안 한 사람: ${waiting.map(p => p.name).join(', ')}`;
  if (teamMode && new Set(players.map(p => p.team)).size < 2) return '팀전은 팀이 두 개 이상이어야 해.';
  return '';
}

function begin() {
  const why = roomProblem();
  if (why) { scene.message = why; render(); return; }
  savePlayers();
  hideScenes();
  start();
}

// ---------- 대기: 게임 화면 그대로. 자리 밑에 READY/OPEN/CLOSE, 맨 아래에 안내창·팀·START·EXIT ----------
// game.html 의 draw() 가 끝에서 부른다
function drawWait() {
  document.getElementById('wait')?.remove();
  const stage = document.getElementById('stage');
  const waiting = scene.name === 'room';
  stage.classList.toggle('waiting', waiting);
  if (!waiting) return;

  const max = Math.min(config.settings.maxPlayers, SEATS), host = scene.sel === 0, p = me();
  const panel = node('div');
  panel.id = 'wait';
  const set = change => () => { change(); scene.message = ''; render(); };
  const press = (el, name, onclick) => {
    el.setAttribute('aria-label', name);
    el.onclick = e => { e.stopPropagation(); onclick(); };
    return el;
  };
  const button = (className, name, onclick, text = '') => {
    const b = press(node('button', className, text), name, onclick);
    b.type = 'button';
    return b;
  };
  // 원본 버튼 그림. 올려놓으면 밝은 프레임
  const sprite = (file, name, onclick, className = '', frame = 0) => {
    const b = button('wsprite ' + className, name, onclick);
    const img = uiImg(spr(file, frame));
    b.appendChild(img);
    if (frame === 0) {
      b.onpointerenter = () => img.src = spr(file, 3);
      b.onpointerleave = () => img.src = spr(file);
    }
    return b;
  };
  const box = className => panel.appendChild(node('div', className));
  const addPerson = set(() => { players.push(practice ? newBot() : newPlayer(players.length + 1)); scene.sel = players.length - 1; });
  const toggleReady = i => set(() => { players[i].ready = !players[i].ready; scene.sel = i; });

  // 위 가운데: 방 설정
  const top = box('wtop');
  top.appendChild(node('div', 'wtitle', 'ROOM SETTING'));
  const grid = top.appendChild(node('div', 'wgrid'));
  const group = (title, ...children) => {
    const g = grid.appendChild(node('div', 'wgroup'));
    g.append(node('span', '', title), ...children);
  };
  const choice = (name, on, change) => button('wbtn' + (on ? ' on' : ''), name, set(change), name);
  group('게임', sprite('MonLobby/Bt_Item_1', '아이템', set(() => itemMode = true), itemMode ? 'on' : 'off', itemMode ? 3 : 2),
    sprite('MonLobby/Bt_Ntem_1', '노템', set(() => itemMode = false), itemMode ? 'off' : 'on', itemMode ? 2 : 3));
  group('글자', choice('33', !rule32, () => rule32 = false), choice('32', rule32, () => rule32 = true));
  group('단어', choice('일반', !wideWords, () => wideWords = false), choice('잡학', wideWords, () => wideWords = true));
  group('한방', choice('금지', !hanbangOk, () => hanbangOk = false), choice('허용', hanbangOk, () => hanbangOk = true));
  group('고수', choice('OFF', !expert, () => expert = false), choice('ON', expert, () => expert = true));
  if (expert) {
    const input = node('input');
    input.value = bannedText;
    input.placeholder = '예: 기, 이, 꾼';
    input.setAttribute('aria-label', '금칙 글자');
    input.oninput = () => { bannedText = input.value; localStorage.setItem('kk_banned', bannedText); };
    group('금칙', input, button('wbtn small', '쓴 단어 기록 지우기', () => {
      usedWords = [];
      saveUsed();
      scene.message = '지난 판에 쓴 단어 기록을 지웠어.';
      render();
    }, `기록 ${usedWords.length} ✕`));
  }

  // 자리와, 자리마다 밑에 붙는 상태 칸
  const cardTop = ui.players.offsetTop + ui.players.offsetHeight + 2;
  [...ui.players.children].forEach((seat, i) => {
    const q = players[i], card = box('wcard');
    Object.assign(card.style, { left: ui.players.offsetLeft + seat.offsetLeft + 'px', top: cardTop + 'px', width: seat.offsetWidth + 'px' });
    if (!q) {
      seat.querySelector('.tag b').textContent = '';
      if (i >= max) {
        card.append(node('div', 'wslot closed', '✕ CLOSE'));
        return;
      }
      card.append(button('wslot open', practice ? '봇 추가' : '사람 추가', addPerson, practice ? '+ 봇' : 'OPEN'));
      return;
    }
    seat.classList.add('seatable');
    if (i === scene.sel) seat.classList.add('turn');              // 고른 사람에게 스포트라이트
    press(seat, `${q.name} 선택`, set(() => scene.sel = i));
    press(seat.querySelector('.dollbox'), `${q.name} 전적 보기`, () => openProfile(i));
    if (i === 0) {
      seat.appendChild(node('div', 'hostbubble', '나 방장'));
      card.append(node('div', 'wslot host', '방장'));
    } else if (q.bot) {
      card.append(button(`wslot bot bot-${Object.keys(BOTS).indexOf(q.bot)}`, `${q.name} 난이도 바꾸기`, set(() => { setBotLevel(q); scene.sel = i; }), `${q.bot} ⇄`));
    } else {
      card.append(sprite(q.ready ? 'MonLobby/btReady' : 'MonLobby/btWait', `${q.name} ${q.ready ? 'READY 취소' : 'READY'}`,
        toggleReady(i), 'wstate' + (q.ready ? '' : ' notyet')));
    }
  });

  // 아래 왼쪽: 안내창 + 고른 사람의 이름
  const chat = box('wchat');
  const lines = chat.appendChild(node('div', 'wlines'));
  lines.append(
    node('div', 'wnotice', `[안내] ${scene.message || roomProblem() || '전원 READY! START를 눌러.'}`),
    node('div', '', `[규칙] ${rule32 ? '32' : '33'} · ${itemMode ? '아이템' : '노템'} · ${wideWords ? '잡학' : '일반'} 단어 · 한방 ${hanbangOk ? '허용' : '금지'}${expert ? ' · 고수' : ''}`),
    node('div', '', practice ? '[도움] 봇 밑 버튼을 누르면 하수 → 중수 → 고수' : '[도움] 자리 밑 버튼으로 READY, 캐릭터를 누르면 전적창'));
  const who = chat.appendChild(node('div', 'wwho'));
  let name;
  if (isDefaultName(p.name)) {
    name = nameInput(0, 0, 0, 0);
    name.className = 'wname';
    name.removeAttribute('style');
  } else name = withBadge(button('wname', '내 전적 보기', () => openProfile(scene.sel), p.name), p.name);
  who.append(name, node('span', 'wmoney', `${record(p.name).money.toLocaleString()} G`));
  if (!host) who.appendChild(button('wbtn', '내보내기', set(() => { players.splice(scene.sel, 1); scene.sel = 0; }), '내보내기'));

  // 아래 가운데: 고른 사람의 팀
  const teams = box('wteams');
  teams.appendChild(button('wsolo' + (teamMode ? '' : ' on'), '개인전', set(() => teamMode = false), '개인'));
  TEAMS.forEach((team, k) => {
    const mine = teamMode && p.team === team;
    teams.appendChild(sprite('MonLobby/btTeamSel' + k, `${team}팀`, set(() => { teamMode = true; p.team = team; }),
      'wteam' + (mine ? ' on' : ''), mine ? 1 : 0));
  });

  // START (원본 버튼)
  const blocked = Boolean(roomProblem());
  box('wgo').appendChild(sprite('MonLobby/btGo', 'START', begin, blocked ? 'blocked' : '', blocked ? 2 : 0));

  // EXIT 만 (분장실·상점은 로비에 있다)
  box('wside').append(sprite('Launcher/btExit', '로비로', () => showScene('lobby'), 'wexit'));

  stage.appendChild(panel);
}

// ---------- 상점 / 분장실 공통: 아이템 가방 ----------
function bagGrid(left, top, onclick) {
  const p = me(), items = p.bag[p.gender];
  const pages = Math.max(1, Math.ceil(items.length / 8));
  scene.bagPage = (scene.bagPage + pages) % pages;
  const worn = Object.values(p.qp.equip);
  for (let i = 0; i < 8; i++) {
    const x = left + (i % 2) * 87, y = top + Math.floor(i / 2) * 103;
    const id = items[scene.bagPage * 8 + i];
    pic(spr('Inv/btItemslot', !id ? 2 : worn.includes(id) ? 1 : 0), x, y);
    if (!id) continue;
    pic(qpIcon(p.gender, id), x + 11, y + 9);
    hot(x, y, 83, 99, `가방 아이템 ${id}`, () => onclick(id));
  }
  return pages;
}

// ---------- 상점 ----------
function drawShop() {
  const p = me(), gender = p.gender;
  SHOP_TABS.forEach(([file, slots], i) => {
    btn('Shp/' + file, 16 + i * 67, 65, ['패션샵', '헤어샵', '소품샵', '테마샵'][i], () => {
      Object.assign(scene, { tab: i, slot: slots[0], page: 0 });
      render();
    }, scene.tab === i ? 1 : 0, 1);
  });
  hot(292, 67, 84, 26, '이용권', () => { scene.tab = 4; render(); }, 'toggle' + (scene.tab === 4 ? ' on' : ''), '이용권');
  const slots = SHOP_TABS[scene.tab]?.[1] || [];
  if (slots.length > 1) {
    slots.forEach((slot, i) => hot(28 + i * 62, 106, 56, 24, slotName(slot), () => { scene.slot = slot; scene.page = 0; render(); },
      'toggle' + (scene.slot === slot ? ' on' : ''), slotName(slot)));
  }
  if (scene.tab === 4) drawTickets();
  else drawGoods();

  const look = { model: p.qp.model, equip: { ...p.qp.equip } };
  Object.values(scene.trying).forEach(id => wear(look.equip, gender, id));
  fullAvatar(423, 104, look);
  label('눌러서 입어보기', 423, 308, 154, 'center');
  // 벗기: 입어보는 중이면 그것만 벗고, 아니면 입은 걸 다 벗는다. 산 건 가방에 그대로 있다
  const trying = Object.keys(scene.trying).length > 0;
  hot(455, 324, 90, 20, trying ? '입어본 것 벗기' : '전부 벗기', () => {
    if (trying) scene.trying = {};
    else p.qp.equip = {};
    scene.message = trying ? '입어본 건 벗었어.' : '다 벗었어. 산 옷은 가방에 있어.';
    savePlayers();
    render();
  }, 'toggle', trying ? '입어본 것 벗기' : '전부 벗기');
  infoRows(488, 90);

  const bagPages = bagGrid(605, 106, id => { scene.trying = { [slotOf(gender, id)]: id }; render(); });
  btn('Shp/btUp', 650, 522, '가방 이전', () => { scene.bagPage--; render(); });
  btn('Shp/btDown', 720, 522, '가방 다음', () => { scene.bagPage++; render(); });
  label(`${scene.bagPage + 1}/${bagPages}`, 676, 88, 50, 'center');
  btn('Shp/btCharInv', 439, 517, '캐릭터 분장실', () => showScene('inv'));
  label(scene.message, 20, 574, 600, 'chat');
  btn('Launcher/btExit', 656, 567, '나가기', () => showScene(scene.from));
  if (scene.buy) drawBuy();
}

// 옷·머리·소품 목록
function drawGoods() {
  const p = me(), gender = p.gender;
  genderTabs(325, 101);

  const ids = qpCatalog[gender][scene.slot];
  const pages = Math.max(1, Math.ceil(ids.length / 8));
  scene.page = (scene.page + pages) % pages;
  ids.slice(scene.page * 8, scene.page * 8 + 8).forEach((id, i) => {
    const x = 23 + (i % 2) * 188, y = 135 + Math.floor(i / 2) * 89;
    const tried = scene.trying[scene.slot] === id;
    const owned = p.bag[gender].includes(id);
    pic(spr('Shp/itemslot', tried ? 1 : 0), x, y);
    pic(qpIcon(gender, id), x + 9, y + 9);
    label(`No.${id}`, x + 86, y + 12, 90, 'center');
    const price = PRICES[scene.slot];
    label(owned ? '보유중' : `${price} G`, x + 86, y + 34, 90, 'center dark');
    hot(x, y, 186, 88, `No.${id} 입어보기`, () => { scene.trying = { [scene.slot]: id }; render(); });
    btn('Shp/btBuy', x + 138, y + 60, `No.${id} 사기`, () => {
      if (owned) { scene.message = '이미 가방에 있어.'; render(); return; }
      askBuy({ name: `No.${id}`, kind: slotName(scene.slot), price, icon: qpIcon(gender, id) }, () => {
        const r = record(p.name);
        r.bag[gender].push(id);
        p.bag[gender].push(id);
        scene.message = `${price} G에 샀어. 분장실에서 입어.`;
      });
    });
  });
  btn('Shp/btLeft', 27, 500, '이전 쪽', () => { scene.page--; render(); });
  btn('Shp/btRight', 340, 500, '다음 쪽', () => { scene.page++; render(); });
  label(`${scene.page + 1} / ${pages}  (${ids.length}개)`, 111, 516, 200, 'center big');
}

// ---------- 분장실 ----------
function drawInv() {
  const p = me(), gender = p.gender, equip = p.qp.equip;
  btn('Inv/tab0', 16, 68, '캐릭터 분장실', () => {}, 1, 1);
  fullAvatar(31, 110);
  infoRows(94, 90);
  for (const [slot, [x, y]] of Object.entries(EQUIP_BOXES)) {
    const worn = slot === 'hair' && equip.set ? 'set' : slot;
    const id = equip[worn];
    if (!id) continue;
    pic(qpIcon(gender, id), x, y);
    hot(x - 5, y - 5, 75, 80, `${slotName(worn)} 벗기`, () => { delete equip[worn]; render(); });
  }
  const pages = bagGrid(477, 106, id => {
    const slot = slotOf(gender, id);
    if (equip[slot] === id) delete equip[slot];
    else wear(equip, gender, id);
    render();
  });
  btn('Inv/btUp', 478, 514, '가방 이전', () => { scene.bagPage--; render(); });
  btn('Inv/btDown', 565, 514, '가방 다음', () => { scene.bagPage++; render(); });
  label(`${scene.bagPage + 1}/${pages}`, 576, 80, 50, 'center dark');
  btn('Inv/btChgChar', 663, 90, '성형수술', () => { scene.surgery = p.qp.model % FACES + 1; scene.surgeryNote = ''; render(); });
  label(`얼굴 ${p.qp.model} / ${FACES}`, 663, 126, 120, 'center');
  genderTabs(688, 160);
  btn('Inv/btBuyChar', 114, 507, '아이템 쇼핑', () => showScene('shop'));
  label('가방의 아이템을 누르면 입어. 입은 칸을 누르면 벗어.', 20, 574, 600, 'chat');
  btn('Launcher/btExit', 656, 567, '나가기', () => { scene.surgery = 0; showScene(scene.from); });
  if (scene.surgery) drawSurgery();
  if (scene.buy) drawBuy();
}

// ---------- 사기 전에 한 번 더 묻기 (원본 '아이템 구매하기' 창) ----------
// item = { name, kind, price, icon }. '예'를 눌러야 돈이 빠지고 done() 을 부른다
function askBuy(item, done) {
  scene.buy = { ...item, done };
  render();
}

function drawBuy() {
  const { name, kind, price, icon, done } = scene.buy;
  const r = record(me().name), short = price - r.money;
  const x = 252, y = 128;
  const close = () => { scene.buy = null; render(); };
  hot(0, 0, 800, 600, '구매 창 닫기', close, 'shade');
  pic(spr('Dialogs/itembuy'), x, y, 297, 327);
  if (icon) pic(icon, x + 23, y + 45, 63, 70).classList.add('contain');
  box(name, x + 106, y + 38, 174, 18, 'buyname');
  [[kind, 140, 72], [`${price} G`, 140, 95], ['제한 없음', 214, 119], ['필요 없음', 190, 143], [`${r.money} G`, 202, 167]]
    .forEach(([text, left, middle]) => box(text, x + left, y + middle - 9, 80, 18, 'buyvalue'));
  box(short > 0 ? `${short} G 모자라.\n게임을 하면 벌 수 있어.` : `사면 ${r.money - price} G 남아.\n환불은 안 돼.`,
    x + 34, y + 194, 244, 56, 'buynote');
  if (short <= 0) btn('Dialogs/bt_yes', x + 49, y + 286, '예', () => {
    r.money -= price;
    scene.buy = null;
    done();
    saveRecords();
    render();
  });
  btn('Dialogs/bt_no', x + (short > 0 ? 104 : 159), y + 286, '아니오', close);
}

// ---------- 성형수술 (원본 수술창) ----------
const FACES = 18, FACE_PRICE = 30000;

function drawSurgery() {
  const p = me(), gender = p.gender, r = record(p.name), next = scene.surgery;
  const mine = r.faces?.[gender] || [];
  // 기본 얼굴, 지금 얼굴, 한 번 산 얼굴은 공짜로 바꾼다
  const owned = next === 1 || next === p.qp.model || mine.includes(next);
  const x = 212, y = 130;
  const close = () => { scene.surgery = 0; render(); };
  hot(0, 0, 800, 600, '성형수술 창 닫기', close, 'shade');
  pic(spr('Dialogs/changeface'), x, y, 376, 305);
  // 원본 안내문(아이큐·사이버머니)은 우리 규칙으로 덮는다
  box(`성형수술비는 ${FACE_PRICE} G 야.\n한 번 산 얼굴과 기본 얼굴은 다시 바꿀 때 공짜.\n환불은 안 돼.\n지금 가진 돈: ${r.money} G`,
    x + 18, y + 41, 340, 87, 'surgnote');
  const face = model => qpFaceUrl(gender, { model, equip: p.qp.equip });
  pic(face(p.qp.model), x + 18, y + 170, 97, 115).classList.add('contain');
  pic(face(next), x + 159, y + 170, 97, 115).classList.add('contain');
  const turn = step => { scene.surgery = (next - 1 + step + FACES) % FACES + 1; scene.surgeryNote = ''; render(); };
  hot(x + 272, y + 166, 42, 24, '이전 얼굴', () => turn(-1), 'toggle', '◀');
  hot(x + 320, y + 166, 42, 24, '다음 얼굴', () => turn(1), 'toggle', '▶');
  box(`${next} / ${FACES}`, x + 272, y + 194, 90, 18, 'surgtext');
  box(next === p.qp.model ? '지금 얼굴' : owned ? '보유중' : `${FACE_PRICE} G`, x + 272, y + 214, 90, 18, 'surgtext price');
  hot(x + 272, y + 238, 90, 24, owned ? '이 얼굴로 바꾸기' : '수술하기', () => {
    if (next === p.qp.model) { scene.surgeryNote = '지금 그 얼굴이야.'; render(); return; }
    const operate = () => {
      const faces = ((r.faces ||= {})[gender] ||= []);
      for (const model of [p.qp.model, next]) if (!faces.includes(model)) faces.push(model);
      p.qp.model = next;
      scene.surgery = 0;
      saveRecords();
      savePlayers();
    };
    if (owned) { operate(); render(); }
    else askBuy({ name: `${next}번 얼굴`, kind: '성형수술', price: FACE_PRICE, icon: face(next) }, operate);
  }, 'toggle on', owned ? '바꾸기' : '수술하기');
  hot(x + 272, y + 266, 90, 22, '취소', close, 'toggle', '취소');
  if (scene.surgeryNote) box(scene.surgeryNote, x, y + 310, 376, 24, 'surgtext warn');
}

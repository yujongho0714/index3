// 게임과 편집기가 같이 쓰는 부분: 기본값, 화면 배치 그리기, 종이인형 그리기
const CANVAS = { w: 768, h: 1024 };
const DESIGN = { pc: { w: 1280, h: 720 }, mobile: { w: 390, h: 844 } };

// 슬롯은 적힌 순서대로 아래에서 위로 겹친다
const SLOTS = [
  ['backhair', '뒷머리'], ['body', '몸'], ['cloth', '옷'], ['mouth', '입'],
  ['eye', '눈·안경'], ['ear', '귀걸이'], ['hair', '머리'], ['acc', '소품'],
];

// 큐플레이 에셋에서 잰 위치 [x, y, 가로, 세로]. align = 상자에 맞출 때 기준
const BOXES = {
  F: { body: [184, 364, 410, 630], hair: [134, 314, 510, 490], backhair: [134, 314, 510, 560],
       cloth: [184, 774, 430, 220], eye: [234, 574, 310, 120], mouth: [339, 704, 145, 75],
       ear: [184, 654, 410, 100], acc: [234, 314, 300, 300] },
  M: { body: [174, 384, 420, 610], hair: [154, 304, 460, 360], backhair: [154, 304, 460, 460],
       cloth: [154, 774, 470, 220], eye: [234, 574, 300, 100], mouth: [274, 694, 220, 100],
       ear: [184, 629, 405, 110], acc: [234, 304, 300, 300] },
};
const ALIGN = { body: 'bottom', cloth: 'bottom', hair: 'top', backhair: 'top' };

function autoPlace(slot, gender, w, h) {
  const [bx, by, bw, bh] = BOXES[gender === 'M' ? 'M' : 'F'][slot];
  const k = slot === 'hair' || slot === 'cloth' || slot === 'backhair' ? bw / w : Math.min(bw / w, bh / h);
  const nw = w * k, nh = h * k;
  const align = ALIGN[slot];
  const y = align === 'top' ? by : align === 'bottom' ? by + bh - nh : by + (bh - nh) / 2;
  return { x: Math.round(bx + (bw - nw) / 2), y: Math.round(y), w: Math.round(nw), h: Math.round(nh) };
}

const ELEMENTS = {
  title: '제목', players: '아바타 자리', word: '지금 단어', keyword: '분야 키워드', banned: '금칙 글자',hint: '다음 글자 안내', timer: '남은 시간',
  slot: '아이템 슬롯', input: '입력창', submit: '입력 버튼', items: '아이템 버튼',log: '지난 단어', start: '시작 버튼', judge: '인정 안 함 버튼',
};

const SEATS = 6;   // 최대 인원 (4명이 제일 재밌고, 팀전도 6명까지)
// [이름, 표시, 설명, 단축키]
const ITEMS = [['backjump', 'BACK JUMP', '방향을 바꾸고 한 명 건너뛰기', 'F5'], ['back', 'BACK', '차례 방향 반대로', 'F6'],
  ['jump', 'JUMP', '한 명 건너뛰기', 'F7'], ['double', 'DOUBLE JUMP', '두 명 건너뛰기', 'F8']];
const noItems = () => Object.fromEntries(ITEMS.map(i => [i[0], 0]));

// 다시 그릴 때마다 아바타 그림을 새로 받지 않게 보관한다
const avatarCache = new WeakMap();
function avatarFor(config, p) {
  const key = JSON.stringify([config.settings.avatar, p.gender, p.qp, p.outfit]);
  let saved = avatarCache.get(p);
  if (!saved || saved.key !== key) avatarCache.set(p, saved = { key, el: buildAvatar(config, p) });
  return saved.el;
}

const TEAMS = ['A', 'B', 'C'];
// 원본 그림 한 장
const spr = (file, frame = 0) => `/qp/sprite?f=${file}&n=${frame}`;
function uiImg(src, className) {
  const img = node('img', className);
  img.src = src;
  img.alt = '';
  img.draggable = false;
  return img;
}

// 큐플레이 원본 결과창 그림 (Common/Result*)
const RESULT_ART = {"back": ["/qp/emb?h=88e07f7fd19b4836"], "wld": ["/qp/emb?h=1647827158b31003", "/qp/emb?h=023ff5db15b0b54f", "/qp/emb?h=a582319d2dd5e907"], "self": ["/qp/emb?h=cc016b9750b3da62"], "id": ["/qp/emb?h=eb31709ac457fae1"], "point": ["/qp/emb?h=4175dcffd89385d9"], "exp": ["/qp/emb?h=a7736de7d35c9266"], "lv": ["/qp/emb?h=41036acd18aac59b"], "up": ["/qp/emb?h=cc12ed28b2e62abc", "/qp/emb?h=01522bf7a1751792"], "num": ["/qp/emb?h=56f61ee4d8a68dff", "/qp/emb?h=9af6300499e31409", "/qp/emb?h=c134cede51605f66", "/qp/emb?h=a11c5dae1b7a3060", "/qp/emb?h=73ccdcb2c7625980", "/qp/emb?h=58e9f337a3a61854", "/qp/emb?h=90760f23767b231b", "/qp/emb?h=3f7b2f2df3715979", "/qp/emb?h=f95f6de77783703c", "/qp/emb?h=893c4baee7df74da"], "pos": ["/qp/emb?h=f100290ebe5f2cea", "/qp/emb?h=7d8cf3c90511cc19", "/qp/emb?h=a02a521045f9fa91", "/qp/emb?h=3544eb1de9c4e630", "/qp/emb?h=e1157bfbe44aaf21", "/qp/emb?h=a470b2d86fb20a04", "/qp/emb?h=eb8fbb23c4af56be", "/qp/emb?h=1ed6e17e9d7e7682"]};

// 단상 그림. 큐플레이 원본(PalaPala)에서 오려 팀 색으로 칠한 것 (A 빨강, B 파랑, C 노랑, 개인전은 원래 초록)
const DESKS = {
  solo: '/qp/emb?h=d32292ec4f2a7f8d',
  a: '/qp/emb?h=f8914d1347fdfade',
  b: '/qp/emb?h=936a2e2f6492eba2',
  c: '/qp/emb?h=509b9c58409191fa',
  closed: '/qp/emb?h=41414f373418b414',
};

// 무대: 8자리 단상. 지금 차례인 사람 머리 위에만 초읽기가 뜬다
function renderSeats(box, config, players, { turn = -1, next = -1, teams = false } = {}) {
  box.textContent = '';
  for (let i = 0; i < SEATS; i++) {
    const p = players[i];
    const side = !p ? 'closed' : teams ? p.team.toLowerCase() : 'solo';
    const seat = node('div', `player side-${side}` + (i === turn ? ' turn' : '') + (p && p.lives <= 0 ? ' out' : ''));
    const dollbox = node('div', 'dollbox');
    if (p) dollbox.appendChild(avatarFor(config, p));
    const desk = node('div', 'desk');
    desk.appendChild(uiImg(DESKS[side], 'base'));
    if (p) {
      const screen = node('div', 'screen');
      for (const d of String(p.score || 0).padStart(3, '0')) screen.appendChild(uiImg(spr('SBrain/TeamScoreSumNum', d)));
      desk.append(screen);
    }
    const tag = node('div', 'tag');
    tag.appendChild(node('b', '', !p ? 'CLOSED' : p.lives <= 0 ? `${p.name} 탈락` : p.name));
    if (i === turn) seat.appendChild(uiImg(spr('QMonOx/Clock_num', 20 - Math.min(config.settings.turnSeconds, 20)), 'count'));
    seat.append(dollbox, desk, tag);
    box.appendChild(seat);
  }
}

// 제시어칸: 한 칸에 한 글자씩. fresh = 지금 막 박히는 칸, size = 칸 수 (32 규칙은 2칸도 있다)
function renderWord(box, letters, fresh = -1, size = 3) {
  box.textContent = '';
  for (let i = 0; i < size; i++) box.appendChild(node('span', 'letter' + (i === fresh ? ' pop' : ''), letters[i] || ''));
}

// 지난 단어 창 (캔디바처럼 채팅창에 '닉네임 : 단어' 로 쌓인다). entries = [{ word, name, team }], 최근 것이 아래
function renderHistory(box, entries) {
  box.textContent = '';
  const list = node('div', 'history-list');
  for (const e of entries) {
    const row = node('div', 'history-row' + (e.team ? ` side-${e.team.toLowerCase()}` : ''));
    row.append(node('span', '', e.name), node('i', '', ':'), node('b', '', e.word));
    list.appendChild(row);
  }
  if (!entries.length) list.appendChild(node('div', 'history-empty', '나온 단어가 여기 쌓여'));
  box.appendChild(list);
  list.scrollTop = list.scrollHeight;
}

function renderItems(box, counts, armed, onpick) {
  box.textContent = '';
  for (const [id, label, help, key] of ITEMS) {
    const b = node('button', 'item' + (armed === id ? ' on' : ''));
    b.type = 'button';
    b.title = help;
    b.dataset.item = id;
    b.disabled = !counts[id];
    b.append(node('small', '', key), node('b', '', label), node('span', '', `X${counts[id] || 0}`));
    if (onpick) b.onclick = () => onpick(id);
    box.appendChild(b);
  }
}

// 입력창 옆 슬롯 한 칸: 지금 보이는 아이템
function renderSlot(box, id) {
  box.textContent = '';
  box.appendChild(node('span', `reel reel-${id}`, ITEMS.find(i => i[0] === id)[1]));
}

// 모든 요소가 공통으로 갖는 꾸밈 값. radius = [왼위, 오른위, 오른아래, 왼아래]
const STYLE = {
  z: 1, visible: true, text: '', image: '', radius: [12, 12, 12, 12], rotate: 0, opacity: 100,
  borderWidth: 0, borderColor: '#0a3350', shadow: 0, font: 'Malgun Gothic', bold: true,
  align: 'center', stroke: 0, strokeColor: '#000000',
};
const FONTS = [['Malgun Gothic', '맑은 고딕'], ['Gulim', '굴림'], ['Dotum', '돋움'],
  ['Batang', '바탕'], ['Gungsuh', '궁서'], ['monospace', '고정폭']];

const copy = v => JSON.parse(JSON.stringify(v));

function el_(x, y, w, h, fontSize, color, bg, text) {
  return { ...copy(STYLE), x, y, w, h, fontSize, color, bg, text: text || '' };
}

// 편집기에서 자유롭게 추가하는 글자 상자 / 이미지 (type: 'text' | 'image')
function customElement(type, kind) {
  const d = DESIGN[kind];
  const w = type === 'text' ? 220 : 160, h = type === 'text' ? 60 : 160;
  return { ...el_(Math.round((d.w - w) / 2), Math.round((d.h - h) / 2), w, h, 24, '#ffffff', '',
    type === 'text' ? '글자를 입력해' : ''), type, z: 5 };
}

// 파란 판에 두꺼운 테두리를 두른 상자
const framed = (e, border = '#6fd0ff', width = 4) => ({ ...e, borderWidth: width, borderColor: border, shadow: 10 });

function defaultLayout(kind) {
  if (kind === 'pc') return { background: 'qp:stage', bgColor: '#0a2f6b', elements: {
    title: framed(el_(16, 14, 300, 48, 22, '#ffffff', '#0b6fc2', 'No.1  쿵쿵따 한판!'), '#6fd0ff', 3),
    word: framed(el_(440, 12, 400, 88, 56, '#06315c', '#e4f6ff'), '#1e90e8', 6),
    timer: framed(el_(440, 106, 400, 18, 12, '#ffd54f', '#06315c'), '#ffffff', 2),
    keyword: framed(el_(570, 128, 140, 30, 17, '#5a3000', '#ffd54f'), '#ffffff', 2),
    banned: framed(el_(16, 72, 300, 40, 20, '#ffffff', '#c0201c'), '#ffd0cc', 3),
    hint: { ...el_(290, 160, 700, 30, 21, '#ffffff', ''), stroke: 4, strokeColor: '#06315c' },
    players: el_(24, 192, 1232, 332, 17, '#ffffff', ''),
    log: framed(el_(1048, 12, 216, 166, 15, '#ffffff', '#0b66aaee'), '#bfe9ff', 3),
    slot: framed(el_(848, 12, 112, 88, 18, '#ffffff', '#06315c'), '#8ee000'),
    input: el_(26, 646, 500, 56, 24, '#06315c', '', '세 글자 입력'),
    submit: framed(el_(534, 646, 112, 56, 26, '#ffffff', '#2fbf4a', '쿵!'), '#d6ffd9'),
    items: el_(666, 534, 440, 176, 21, '#ffffff', ''),
    judge: { ...el_(1086, 14, 180, 44, 17, '#ffffff', '#c0392b', '방금 단어 무효'), visible: false },
    start: el_(1116, 534, 148, 176, 22, '#ffffff', '', '대기실'),
  } };
  // 폰 키보드가 아래 절반을 가리므로 중요한 것은 위쪽에 둔다
  return { background: 'qp:stage', bgColor: '#0a2f6b', elements: {
    title: framed(el_(75, 6, 240, 34, 17, '#ffffff', '#0b6fc2', 'No.1  쿵쿵따 한판!'), '#6fd0ff', 2),
    word: framed(el_(45, 48, 300, 66, 40, '#06315c', '#e4f6ff'), '#1e90e8', 5),
    timer: framed(el_(45, 120, 300, 14, 12, '#ffd54f', '#06315c'), '#ffffff', 2),
    keyword: framed(el_(140, 137, 110, 22, 13, '#5a3000', '#ffd54f'), '#ffffff', 2),
    banned: { ...framed(el_(45, 6, 300, 36, 17, '#ffffff', '#c0201c'), '#ffd0cc', 2), z: 3 },   // 폰은 제목 자리에 덮는다
    hint: { ...el_(8, 161, 374, 22, 15, '#ffffff', ''), stroke: 3, strokeColor: '#06315c' },
    players: el_(4, 184, 382, 182, 12, '#ffffff', ''),
    slot: framed(el_(10, 374, 74, 54, 12, '#ffffff', '#06315c'), '#8ee000', 3),
    input: el_(90, 374, 192, 54, 17, '#06315c', '', '세 글자 입력'),
    submit: framed(el_(290, 374, 90, 54, 20, '#ffffff', '#2fbf4a', '쿵!'), '#d6ffd9', 3),
    items: el_(10, 436, 370, 64, 13, '#ffffff', ''),
    log: framed(el_(70, 510, 250, 128, 13, '#ffffff', '#06315cdd'), '#6fd0ff', 3),
    start: el_(95, 656, 200, 52, 22, '#ffffff', '', '대기실'),
    judge: { ...el_(115, 722, 160, 40, 15, '#ffffff', '#c0392b', '방금 단어 무효'), visible: false },
  } };
}

function defaultConfig() {
  return {
    layouts: { pc: defaultLayout('pc'), mobile: defaultLayout('mobile') },
    settings: { turnSeconds: 10, lives: 1, maxPlayers: 6, dueum: true, words: '', avatar: 'qplay' },
    items: [],
  };
}

// 큐플레이 에셋 목록. 뜯어낸 폴더가 없으면 null
let qpCatalog = null;
const QP_SLOTS = [['hair', '머리'], ['cloth', '옷'], ['eye', '눈'], ['chin', '턱'], ['ear', '귀'],
  ['set', '세트'], ['bg', '배경']];

const qpIcon = (gender, id) => `/qp/icon?g=${gender}&id=${id}`;
const qpAvatarUrl = (gender, qp) =>
  '/qp/avatar?' + new URLSearchParams({ g: gender, m: qp.model, ...qp.equip });

// 작은 캐릭터(단상·로비·순위)는 배경 아이템을 뺀다 (네모 카드가 통째로 튀어나와 보여서). 전적창·분장실에서는 보인다
const qpFaceUrl = (gender, { model, equip }) => {
  const { bg, ...rest } = equip;
  return qpAvatarUrl(gender, { model, equip: rest });
};

// 설정에 따라 큐플레이 아바타 또는 내 에셋 종이인형을 만든다
function buildAvatar(config, p) {
  if (config.settings.avatar !== 'qplay' || !qpCatalog) return buildDoll(config.items, p.gender, p.outfit || {});
  const img = node('img', 'qp');
  img.src = qpFaceUrl(p.gender, p.qp || { model: 1, equip: {} });
  img.draggable = false;
  return img;
}

async function loadConfig() {
  qpCatalog = await fetch('/qp/catalog').then(r => r.json()).catch(() => null);
  const saved = await (await fetch('/api/config')).json();
  const base = defaultConfig();
  if (!saved) return base;
  for (const kind of ['pc', 'mobile']) {
    const mine = saved.layouts?.[kind];
    if (mine) base.layouts[kind] = { ...base.layouts[kind], ...mine,
      elements: { ...base.layouts[kind].elements, ...mine.elements } };
  }
  base.settings = { ...base.settings, ...saved.settings };
  base.settings.maxPlayers = Math.min(base.settings.maxPlayers, SEATS);
  base.items = saved.items || [];
  return base;
}

const assetUrl = file => `/assets/${file}`;

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

// 배치 하나를 stage 안에 그린다. 반환값: { 요소이름: DOM }
function buildStage(stage, layout, kind) {
  stage.textContent = '';
  stage.style.width = DESIGN[kind].w + 'px';
  stage.style.height = DESIGN[kind].h + 'px';
  stage.style.backgroundColor = layout.bgColor;
  stage.classList.toggle('stage-mobile', kind === 'mobile');
  // 'qp:이름' 은 원본 게임의 배경
  const back = layout.background;
  stage.style.backgroundImage = !back ? ''
    : back.startsWith('qp:') ? `url(/qp/ui?name=${back.slice(3)})` : `url(${assetUrl(back)})`;
  const out = {};
  for (const [id, e] of Object.entries(layout.elements)) {
    if (!ELEMENTS[id] && !e.type) continue;
    const tag = id === 'input' ? 'input' : ['submit', 'start', 'judge'].includes(id) ? 'button' : 'div';
    const n = node(tag, `el el-${e.type ? 'custom' : id}`);
    styleElement(n, e);
    // 편집기에서 그림이나 바탕색을 따로 정하지 않았으면 원본 부품 모양
    if ((id === 'input' || id === 'start') && !e.image && !e.bg) n.classList.add('qp-skin');
    if (id === 'input') { n.placeholder = e.text; n.maxLength = 10; n.autocomplete = 'off'; }
    else if (e.type || ['title', 'submit', 'start', 'judge'].includes(id)) n.textContent = e.text;
    stage.appendChild(n);
    out[id] = n;
  }
  return out;
}

function styleElement(n, element) {
  const e = { ...STYLE, ...element };
  Object.assign(n.style, {
    left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', zIndex: e.z,
    fontSize: e.fontSize + 'px', color: e.color, fontFamily: `'${e.font}', sans-serif`,
    fontWeight: e.bold ? 'bold' : 'normal', textAlign: e.align,
    backgroundColor: e.bg || 'transparent',
    backgroundImage: e.image ? `url(${assetUrl(e.image)})` : '',
    borderRadius: e.radius.map(r => r + 'px').join(' '),
    border: e.borderWidth ? `${e.borderWidth}px solid ${e.borderColor}` : '0',
    boxShadow: e.shadow ? `0 ${e.shadow / 2}px ${e.shadow}px #0008` : 'none',
    opacity: e.opacity / 100, transform: e.rotate ? `rotate(${e.rotate}deg)` : '',
    webkitTextStroke: e.stroke ? `${e.stroke}px ${e.strokeColor}` : '0',
    paintOrder: 'stroke fill',
    display: e.visible ? '' : 'none',
  });
  if (!n.classList.contains('el-log') && !n.classList.contains('el-players') && n.tagName !== 'INPUT') {
    n.style.justifyContent = { left: 'flex-start', center: 'center', right: 'flex-end' }[e.align];
  }
}

// outfit = { 슬롯: 아이템id }
function buildDoll(items, gender, outfit) {
  const doll = node('div', 'doll');
  const place = (src, p, z) => {
    const img = node('img');
    img.src = src; img.draggable = false;
    Object.assign(img.style, {
      left: p.x / CANVAS.w * 100 + '%', top: p.y / CANVAS.h * 100 + '%',
      width: p.w / CANVAS.w * 100 + '%', height: p.h / CANVAS.h * 100 + '%', zIndex: z,
      transform: `rotate(${p.rotate || 0}deg) scaleX(${p.flip ? -1 : 1})`,
    });
    doll.appendChild(img);
    return img;
  };
  SLOTS.forEach(([slot], z) => {
    let item = items.find(i => i.id === outfit[slot] && i.slot === slot);
    if (slot === 'body' && !item) item = items.find(i => i.slot === 'body' && fits(i, gender));
    if (item) place(assetUrl(item.file), item, z).dataset.item = item.id;
    else if (slot === 'body') place(placeholderBody(gender), { x: 0, y: 0, w: CANVAS.w, h: CANVAS.h }, z);
  });
  return doll;
}

const fits = (item, gender) => item.gender === 'both' || item.gender === gender;

// 몸 에셋이 없을 때 보여줄 임시 실루엣
function placeholderBody(gender) {
  const [x, y, w, h] = BOXES[gender].body;
  const cx = x + w / 2, skin = gender === 'F' ? '#ffd9bf' : '#f2c29c';
  const shirt = gender === 'F' ? '#ff8fb8' : '#6fa8ff';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
<g stroke="#3a2b25" stroke-width="10">
<path d="M${x + 20} 1030 Q${x + 30} 830 ${cx - 60} 800 L${cx + 60} 800 Q${x + w - 30} 830 ${x + w - 20} 1030Z" fill="${skin}"/>
<path d="M${x + 45} 1030 L${x + 70} 900 Q${cx} 940 ${x + w - 70} 900 L${x + w - 45} 1030Z" fill="${shirt}"/>
<ellipse cx="${cx}" cy="${y + 230}" rx="${w * 0.42}" ry="235" fill="${skin}"/></g>
<g fill="#3a2b25"><ellipse cx="${cx - 85}" cy="${y + 270}" rx="24" ry="34"/><ellipse cx="${cx + 85}" cy="${y + 270}" rx="24" ry="34"/></g>
<path d="M${cx - 35} ${y + 370} Q${cx} ${y + 398} ${cx + 35} ${y + 370}" fill="none" stroke="#3a2b25" stroke-width="10"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

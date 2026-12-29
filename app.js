{
const $ = function (id) { return document.getElementById(id); };
const API = 'https://script.google.com/macros/s/AKfycbywkbBf0IPhEpEE7G3XcvaU3-TNVyUKFhxxF07Jl188kJLX3d4kla4c5bGWrPrBrE5GRQ/exec';
const NAMES = { couple: '커플일정', jihyun: '지현', dongwan: '동완' };
const DAYS = '일월화수목금토';
const CATS = ['식비', '데이트비용', '물품 구매'];
const HEART = '<svg viewBox="0 0 20 20"><path fill="#ff6fa5" d="M10 18C2 12 0 8 2 4.500 4 1 8 1.500 10 5c2-3.500 6-4 8-.5 2 3.500 0 7.500-8 13.500Z"/></svg>';
const esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
const pad = function (n) { return String(n).padStart(2, '0'); };
const key = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const date = function (k) { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const plus = function (k, n) { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
const gap = function (a, b) { return Math.round((date(b) - date(a)) / 864e5); };
const won = function (n) { return Number(n).toLocaleString('ko-KR') + '원'; };
const num = function (s) { return Number(String(s).replace(/[^0-9]/g, '')) || 0; };
const human = function (k) { const d = date(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAYS[d.getDay()] + '요일'; };
const now = function () { return key(new Date()); };

let token = null, me = null, events = [], goals = [], sel = now(), first = null, joining = false, seq = 0;
let firstDay = '';
let photoVer = null;
let editing = null, editGoal = null, editSpend = null, spends = [], cat = '';
let trips = [], editTrip = null, editPlan = null, planTrip = null, kind = '';
const KINDS = ['국내여행', '해외여행'];
const off = {};
try { token = localStorage.getItem('duo-token'); } catch (e) {}
const keep = function (t) { token = t; try { t ? localStorage.setItem('duo-token', t) : localStorage.removeItem('duo-token'); } catch (e) {} };

const call = function (name, args) {
  const stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 60000);
  return fetch(API, { method: 'POST', credentials: 'omit', signal: stop.signal, body: JSON.stringify({ name: name, token: token, args: args }) })
    .then(function (r) { return r.json(); })
    .catch(function () { return { ok: false, error: '연결하지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.' }; })
    .finally(function () { clearTimeout(timer); });
};
const range = function () {
  const from = plus(first, -date(first).getDay());
  const last = new Date(date(first).getFullYear(), date(first).getMonth() + 1, 0);
  return { from: from, to: plus(key(last), 6 - last.getDay()) };
};
const setMonth = function (d) { first = key(new Date(d.getFullYear(), d.getMonth(), 1)); };
setMonth(new Date());

const DLGS = ['eventDlg', 'goalDlg', 'spendDlg', 'tripDlg', 'planDlg'];
const show = function (inside) {
  $('wait').hidden = true; $('app').hidden = !inside; $('login').hidden = inside;
  if (!inside) DLGS.forEach(function (i) { if ($(i).open) $(i).close(); });
};
let toastT;
const toast = function (msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { $('toast').hidden = true; }, 4000); };

const run = async function (name, args) {
  const n = ++seq, r = range();
  const res = await call(name, Object.assign({}, r, args));
  if (res.ok) {
    if (n === seq) { me = res.data.who; firstDay = res.data.first || ''; Object.assign(NAMES, res.data.names); drawWho(); events = res.data.events; goals = res.data.goals; spends = res.data.spends || []; trips = res.data.trips || []; show(true); loadPhoto(res.data.photo || ''); draw(); }
  } else if (res.code === 'AUTH') { keep(null); show(false); loginError(res.error); }
  return res;
};
const reload = async function (quiet) {
  $('grid').classList.toggle('busy', !quiet);
  const res = await run('load');
  $('grid').classList.remove('busy');
  if (!res.ok && res.code !== 'AUTH' && !quiet) { show(true); draw(); toast(res.error); }
};

const lastDay = function (e) { return !e.allDay && e.et === '00:00' && e.end > e.start ? plus(e.end, -1) : e.end; };
const seen = function () {
  const going = trips.filter(function (t) { return t.from; }).map(function (t) { return { trip: t.id, title: t.name + ' 여행', who: 'couple', allDay: true, start: t.from, end: t.to, st: '', et: '', place: '', memo: '' }; });
  return events.concat(going).filter(function (e) { return !off[e.who]; });
};
const order = function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : lastDay(b) < lastDay(a) ? -1 : lastDay(b) > lastDay(a) ? 1 : a.st < b.st ? -1 : a.st > b.st ? 1 : 0; };

const drawGrid = function () {
  const r = range(), evs = seen().sort(order), today = now(), m = first.slice(0, 7);
  let html = '';
  for (let w = r.from; w <= r.to; w = plus(w, 7)) {
    const end = plus(w, 6), lanes = [[], [], []], hidden = [0, 0, 0, 0, 0, 0, 0];
    let bars = '';
    evs.filter(function (e) { return e.start <= end && lastDay(e) >= w; }).forEach(function (e) {
      const a = Math.max(0, gap(w, e.start)), b = Math.min(6, gap(w, lastDay(e)));
      const lane = lanes.findIndex(function (l) { for (let i = a; i <= b; i++) if (l[i]) return false; return true; });
      for (let i = a; i <= b; i++) if (lane < 0) hidden[i]++; else lanes[lane][i] = 1;
      if (lane < 0) return;
      bars += '<div aria-hidden="true" class="ev ' + e.who + (e.start < w ? ' l' : '') + (lastDay(e) > end ? ' r' : '') + '" style="grid-row:' + (lane + 2) + ';grid-column:' + (a + 1) + '/' + (b + 2) + '">' + esc(e.title) + '</div>';
    });
    let cells = '';
    for (let i = 0; i < 7; i++) {
      const k = plus(w, i), count = evs.filter(function (e) { return e.start <= k && lastDay(e) >= k; }).length;
      const buy = goals.some(function (g) { return g.date === k; });
      cells += '<button class="day' + (i ? '' : ' sun') + (k.slice(0, 7) === m ? '' : ' out') + (k === today ? ' now' : '') + '" style="grid-column:' + (i + 1) + '" data-day="' + k + '" aria-pressed="' + (k === sel) + '" aria-label="' + human(k) + (count ? ', 일정 ' + count + '개' : '') + (buy ? ', 구매 예정' : '') + '"><span class="num">' + Number(k.slice(8)) + (buy ? '<i>' + HEART + '</i>' : '') + '</span><span class="more">' + (hidden[i] ? '+' + hidden[i] : '') + '</span></button>';
    }
    html += '<div class="week">' + cells + bars + '</div>';
  }
  $('grid').innerHTML = html;
};
const when = function (e) {
  const many = e.end !== e.start;
  if (e.allDay) return many ? human(e.start) + ' ~ ' + human(e.end) : '하루 종일';
  return many ? human(e.start) + ' ' + e.st + ' ~ ' + human(e.end) + ' ' + e.et : e.st + ' ~ ' + e.et;
};
const drawDay = function () {
  $('dayName').textContent = human(sel);
  const evs = seen().filter(function (e) { return e.start <= sel && lastDay(e) >= sel; }).sort(order);
  const buys = goals.filter(function (g) { return g.date === sel; });
  $('list').innerHTML = evs.map(function (e) {
    return '<button class="item ' + e.who + '"' + (e.trip ? ' data-trip="' + esc(e.trip) + '"' : ' data-ev="' + events.indexOf(e) + '"') + '><span class="dot"></span><span><b>' + esc(e.title) + '</b><small>' + esc(NAMES[e.who] + ', ' + when(e) + (e.place ? ', ' + e.place : '')) + '</small>' + (e.memo ? '<small>' + esc(e.memo.replace(/<[^>]*>/g, ' ').slice(0, 120)) + '</small>' : '') + '</span></button>';
  }).join('') + buys.map(function (g) {
    return '<button class="item couple" data-goal="' + esc(g.id) + '"><span class="dot"></span><span><b>' + esc(g.name) + ' 사는 날</b><small>' + won(Math.max(0, g.target - g.saved)) + ' 더 모으면 돼요</small></span></button>';
  }).join('') || '<p class="none">아직 일정이 없어요.</p>';
};
/* 모은 돈 막대와 모으기 칸: 저축 목표와 여행이 같이 쓴다 */
const fund = function (g) {
  const p = g.target ? Math.floor(g.saved / g.target * 100) : 0, rest = g.target - g.saved, w = Math.min(100, p);
  return '<p class="pct" style="margin-top:10px">' + p + '%</p><div class="track" role="progressbar" aria-valuenow="' + w + '" aria-valuemin="0" aria-valuemax="100" aria-label="달성률"><i style="width:' + w + '%"></i></div><div class="cash"><span>' + won(g.saved) + ' / ' + won(g.target) + '</span><b>' + (rest > 0 ? won(rest) + ' 남음' : '목표 달성') + '</b></div>' + (g.memo ? '<small style="margin-top:6px">' + esc(g.memo) + '</small>' : '') + '<form class="add" data-add="' + esc(g.id) + '"><input id="add-' + esc(g.id) + '" inputmode="numeric" autocomplete="off" data-won placeholder="넣을 금액" aria-label="' + esc(g.name) + '에 넣을 금액"><button class="main">모으기</button></form>';
};
/* 다시 그려도 적던 금액과 커서를 지킨다 */
const redraw = function (box, html) {
  const typed = {}, focus = document.activeElement && document.activeElement.id;
  box.querySelectorAll('.add input').forEach(function (i) { typed[i.id] = i.value; });
  box.innerHTML = html;
  Object.keys(typed).forEach(function (i) { if ($(i)) $(i).value = typed[i]; });
  if (focus && focus.indexOf('add-') === 0 && box.contains($(focus))) $(focus).focus();
};
/* 이름과 주소로 지도 검색을 여는 버튼: 국내여행은 카카오맵, 해외여행은 구글맵 */
const mapLinks = function (kind, place, addr) {
  if (!place && !addr) return '';
  const q = [place, addr].filter(Boolean).join(' '), abroad = kind === '해외여행', name = abroad ? '구글맵' : '카카오맵';
  const url = abroad ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : 'https://map.kakao.com/link/search/' + encodeURIComponent(q.replace(/\//g, ' '));
  return '<a class="map" target="_blank" rel="noopener noreferrer" href="' + esc(url) + '" aria-label="' + esc((place || addr) + ' ' + name + '에서 보기') + '">' + name + '에서 보기</a>';
};
const costOf = function (p) { return p.cost * (p.each ? 2 : 1); };
const tripDays = function (t) { return Math.max(t.from ? gap(t.from, t.to) + 1 : 1, t.plans.reduce(function (m, p) { return Math.max(m, p.day); }, 1)); };
const dayLabel = function (t, n) { const inside = t.from && plus(t.from, n - 1) <= t.to; return inside ? human(plus(t.from, n - 1)) : t.from ? '여행 날짜 밖' : ''; };
const drawTrips = function () {
  const today = now(), rank = function (t) { return !t.from ? '1' : t.to < today ? '2' + t.from : '0' + t.from; };
  $('kinds').innerHTML = [''].concat(KINDS).map(function (k) { return '<button data-kind="' + k + '" aria-pressed="' + (kind === k) + '">' + (k || '전체') + ' ' + trips.filter(function (t) { return !k || t.kind === k; }).length + '</button>'; }).join('');
  redraw($('trips'), trips.filter(function (t) { return !kind || t.kind === kind; }).sort(function (a, b) { return rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0; }).map(function (t) {
    const d = t.from ? gap(today, t.from) : 0, nights = t.from ? gap(t.from, t.to) : 0, cost = t.plans.reduce(function (s, p) { return s + costOf(p); }, 0);
    const span = t.from ? human(t.from) + (nights ? ' ~ ' + human(t.to) + ', ' + nights + '박 ' + (nights + 1) + '일' : ', 당일치기') + (d > 0 ? ', ' + d + '일 남음' : t.to >= today ? ', 여행 중' : ', 다녀왔어요') : '날짜 미정';
    let days = '';
    for (let n = 1; n <= tripDays(t); n++) {
      const list = t.plans.filter(function (p) { return p.day === n; }).sort(function (a, b) { const x = a.time || '99', y = b.time || '99'; return x < y ? -1 : x > y ? 1 : 0; });
      days += '<div><div class="head"><h5>' + n + '일차<small>' + dayLabel(t, n) + '</small></h5><button class="soft" data-add-plan="' + n + '" data-of="' + esc(t.id) + '" aria-label="' + n + '일차에 계획 추가">추가</button></div>' + (list.map(function (p) {
        return '<div class="stop"><button class="item" data-plan="' + esc(p.id) + '" data-of="' + esc(t.id) + '"><time>' + (esc(p.time) || '미정') + '</time><span><b>' + esc(p.what) + '</b>' + (p.place && p.place !== p.what ? '<small>' + esc(p.place) + '</small>' : '') + (p.addr ? '<small>' + esc(p.addr) + '</small>' : '') + (p.memo ? '<small>' + esc(p.memo) + '</small>' : '') + '</span>' + (p.cost ? '<span class="cost"><b>' + won(costOf(p)) + '</b>' + (p.each ? '<small>인당 ' + won(p.cost) + '</small>' : '') + '</span>' : '') + '</button>' + (p.place || p.addr ? '<div class="maps">' + mapLinks(t.kind, p.place, p.addr) + '</div>' : '') + '</div>';
      }).join('') || '<p class="none">아직 비어 있어요.</p>') + '</div>';
    }
    return '<article class="goal trip" id="trip-' + esc(t.id) + '"><header><div><h3>' + esc(t.name) + '</h3><small>' + esc(t.kind) + ', ' + span + '</small></div><button class="soft" data-trip="' + esc(t.id) + '" aria-label="' + esc(t.name) + ' 여행 수정">수정</button></header><div class="fund">' + fund(t) + '</div><div class="plan"><h4>계획표</h4>' + (cost ? '<small>예상 비용은 둘이 합쳐 ' + won(cost) + '</small>' : '') + '<div class="days">' + days + '</div></div></article>';
  }).join('') || '<p class="none">' + (kind && trips.length ? '아직 ' + kind + ' 계획이 없어요.</p>' : '가고 싶은 곳을 추가하면 언제 가는지, 얼마나 모았는지 보이고 날짜별 계획표를 짤 수 있어요.</p>'));
};
const drawGoals = function () {
  const saved = goals.reduce(function (s, g) { return s + g.saved; }, 0);
  const left = goals.reduce(function (s, g) { return s + Math.max(0, g.target - g.saved); }, 0);
  redraw($('goals'), goals.length ? '<div class="sum">지금까지 함께 모은 돈<b>' + won(saved) + '</b>목표까지 ' + won(left) + ' 남았어요</div>' + goals.slice().sort(function (a, b) { return (a.date || '9') < (b.date || '9') ? -1 : 1; }).map(function (g) {
    const d = g.date ? gap(now(), g.date) : null;
    return '<article class="goal"><header><div><h3>' + esc(g.name) + '</h3><small>' + (g.date ? esc(human(g.date)) + ' 구매 예정' + (d > 0 ? ', ' + d + '일 남음' : d === 0 ? ', 오늘' : ', 날짜 지남') : '구매일 미정') + '</small></div><button class="soft" data-goal="' + esc(g.id) + '" aria-label="' + esc(g.name) + ' 수정">수정</button></header>' + fund(g) + '</article>';
  }).join('') : '<p class="none">함께 사고 싶은 것을 추가하면 얼마나 모았는지, 얼마가 남았는지 보여 드려요.</p>');
};
const drawSpends = function () {
  const m = first.slice(0, 7), month = spends.filter(function (s) { return s.date.slice(0, 7) === m; });
  const sum = function (list) { return list.reduce(function (t, s) { return t + s.amount; }, 0); };
  const of = function (c) { return month.filter(function (s) { return s.cat === c; }); };
  $('spendMonth').textContent = $('monthName').textContent;
  $('cats').innerHTML = '<div class="sum">' + date(first).getFullYear() + '년 ' + (date(first).getMonth() + 1) + '월에 쓴 돈<b>' + won(sum(month)) + '</b></div><div class="cats">' + CATS.map(function (c, i) {
    return '<button class="c' + i + '" data-cat="' + c + '" aria-pressed="' + (cat === c) + '"><span><i class="dot"></i>' + c + '</span><b>' + won(sum(of(c))) + '</b></button>';
  }).join('') + '</div>';
  const list = (cat ? of(cat) : month).slice().reverse().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  $('spends').innerHTML = list.map(function (s) {
    return '<button class="item pay c' + CATS.indexOf(s.cat) + '" data-spend="' + esc(s.id) + '"><span class="dot"></span><span><b>' + esc(s.name) + '</b><small>' + esc(s.cat + ', ' + human(s.date) + (s.by ? ', ' + s.by : '')) + '</small></span><b>' + won(s.amount) + '</b></button>';
  }).join('') || '<p class="none">' + (cat ? '이번 달 ' + cat + ' 기록이 없어요.' : '아직 기록이 없어요. 지출 추가를 눌러 어디에 썼는지 적어 보세요.') + '</p>';
};
const drawDays = function () {
  if (!firstDay) { $('days').textContent = ''; return; }
  const FIRST_DAY = firstDay, year = Number(firstDay.slice(0, 4));
  const n = gap(FIRST_DAY, now()) + 1, hundred = Math.floor(n / 100) * 100 + 100;
  let y = Number(now().slice(0, 4)) - year;
  if (y < 1 || (year + y) + FIRST_DAY.slice(4) <= now()) y++;
  const a = plus(FIRST_DAY, hundred - 1), b = (year + y) + FIRST_DAY.slice(4);
  const next = a <= b ? [hundred + '일', a] : [y + '주년', b];
  $('days').innerHTML = '우리 만난 지 ' + n + '일<small>' + next[0] + '까지 ' + gap(now(), next[1]) + '일 남았어요</small>';
};
const store = function (k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} };
const showPhoto = function (ver, data) {
  photoVer = ver || null;
  const has = data.indexOf('data:image/jpeg;base64,') === 0;
  $('photo').hidden = !has; $('top').classList.toggle('pic', has);
  $('photo').querySelector('img').src = has ? data : 'data:,';
  $('pickPhoto').textContent = has ? '사진 바꾸기' : '사진 넣기';
  store('duo-photo', has ? ver + '|' + data : '');
};
const loadPhoto = async function (ver) {
  if (!ver || ver === photoVer) return;
  photoVer = ver;
  let saved = '';
  try { saved = localStorage.getItem('duo-photo') || ''; } catch (e) {}
  if (saved.indexOf(ver + '|') === 0) { showPhoto(ver, saved.slice(ver.length + 1)); return; }
  const res = await call('photo');
  if (!token) return;
  if (res.ok) showPhoto(res.data.ver, res.data.data); else photoVer = null;
};
const drawNext = function () {
  const t = now(), hm = pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
  const e = first.slice(0, 7) <= t.slice(0, 7) ? events.filter(function (x) { return x.end > t || (x.end === t && (x.allDay || x.et > hm)); }).sort(order)[0] : null;
  if (first.slice(0, 7) !== t.slice(0, 7)) return;
  const d = e ? gap(t, e.start) : 0;
  $('next').innerHTML = e ? (d > 0 ? d + '일 뒤' : d < 0 ? '지금' : '오늘') + '<b>' + esc(e.title) + '</b>' : esc(NAMES[me] || '') + '님, 반가워요';
};
const draw = function () {
  const d = date(first);
  $('monthName').textContent = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월';
  $('filters').innerHTML = Object.keys(NAMES).map(function (w) { return '<button class="' + w + '" data-who="' + w + '" aria-pressed="' + !off[w] + '"><span class="dot"></span>' + NAMES[w] + '</button>'; }).join('');
  drawGrid(); drawDay(); drawGoals(); drawSpends(); drawTrips(); drawDays(); drawNext();
};
const move = function (n) { const d = date(first); setMonth(new Date(d.getFullYear(), d.getMonth() + n, 1)); sel = first.slice(0, 7) === now().slice(0, 7) ? now() : first; draw(); reload(); };

const loginError = function (m) { $('loginErr').textContent = m || ''; $('loginErr').hidden = !m; };
$('swap').onclick = function () {
  joining = !joining; loginError('');
  $('codeBox').hidden = !joining;
  $('loginBtn').textContent = joining ? '아이디 만들기' : '로그인';
  $('swap').textContent = joining ? '이미 아이디가 있어요' : '처음이에요, 가입 코드가 있어요';
  $('password').autocomplete = joining ? 'new-password' : 'current-password';
};
$('loginForm').onsubmit = async function (ev) {
  ev.preventDefault(); loginError(''); $('loginBtn').disabled = true;
  const res = await call(joining ? 'register' : 'login', { id: $('uid').value, password: $('password').value, code: $('code').value });
  if (res.ok) { keep(res.data.token); $('password').value = ''; $('code').value = ''; if (joining) $('swap').click(); await reload(); }
  else loginError(res.error);
  $('loginBtn').disabled = false;
};
$('logout').onclick = async function () { const t = call('logout'); keep(null); seq++; events = []; goals = []; spends = []; trips = []; showPhoto('', ''); show(false); loginError(''); await t; };
$('pickPhoto').onclick = function () { $('photoFile').click(); };
$('photoFile').onchange = async function () {
  const f = $('photoFile').files[0];
  $('photoFile').value = '';
  if (!f) return;
  const b = $('pickPhoto'), url = URL.createObjectURL(f), img = new Image();
  b.disabled = true; b.textContent = '올리는 중';
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const res = await run('savePhoto', { data: c.toDataURL('image/jpeg', 0.82) });
    toast(res.ok ? '사진을 바꿨어요.' : res.error);
  } catch (e) { toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.'); }
  URL.revokeObjectURL(url); b.disabled = false;
  if (b.textContent === '올리는 중') b.textContent = $('photo').hidden ? '사진 넣기' : '사진 바꾸기';
};
$('prev').onclick = function () { move(-1); };
$('nextM').onclick = function () { move(1); };
$('today').onclick = function () { setMonth(new Date()); sel = now(); draw(); reload(); };
$('filters').onclick = function (e) { const b = e.target.closest('[data-who]'); if (b) { off[b.dataset.who] = !off[b.dataset.who]; draw(); } };
$('grid').onclick = function (e) { const b = e.target.closest('[data-day]'); if (!b) return; sel = b.dataset.day; drawGrid(); drawDay(); const n = $('grid').querySelector('[data-day="' + sel + '"]'); if (n) n.focus({ preventScroll: true }); };
const openGoalFrom = function (e) { const b = e.target.closest('[data-goal]'); if (b) openGoal(goals.find(function (g) { return g.id === b.dataset.goal; })); return b; };
$('list').onclick = function (e) { const b = e.target.closest('[data-ev]'); if (b) openEvent(events[b.dataset.ev]); else if (e.target.closest('[data-trip]')) { tab('trip'); kind = ''; drawTrips(); const a = $('trip-' + e.target.closest('[data-trip]').dataset.trip); if (a) a.scrollIntoView(); } else openGoalFrom(e); };
$('goals').onclick = openGoalFrom;
const collect = function (name) { return async function (e) {
  e.preventDefault();
  const f = e.target, input = f.querySelector('input'), b = f.querySelector('button'), n = num(input.value);
  if (!n) { toast('넣을 금액을 적어 주세요.'); return; }
  b.disabled = true; input.value = '';
  const res = await run(name, { id: f.dataset.add, amount: n });
  b.disabled = false;
  if (res.ok) toast(won(n) + ' 모았어요.'); else { input.value = n.toLocaleString('ko-KR'); toast(res.error); }
}; };
$('goals').onsubmit = collect('addMoney');
$('trips').onsubmit = collect('addTrip');
document.addEventListener('input', function (e) { if ('won' in e.target.dataset) { const n = num(e.target.value); e.target.value = n ? n.toLocaleString('ko-KR') : ''; } });
$('tabs').onclick = function (e) { const b = e.target.closest('[data-tab]'); if (b) tab(b.dataset.tab); };
const tab = function (t) { document.body.dataset.tab = t; $('tabs').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tab === t); }); };
tab('cal');

/* 룰렛: 항목마다 같은 크기, 뽑기는 먼저 고르게 정하고 그 칸에 멈추게 돌린다 */
const PINKS = [['#ff7fb0', '#1c0710'], ['#ffe3ee', '#1c0710'], ['#8a3560', '#fff1f6']];
const PEOPLE = [['#b794ff', '#170a1c'], ['#63b0ff', '#170a1c']];
const lot = function (n) {
  const box = new Uint32Array(1), limit = Math.floor(4294967296 / n) * n;
  do crypto.getRandomValues(box); while (box[0] >= limit);
  return box[0] % n;
};
const wheel = function (home, title, items, colors, say) {
  const n = items.length, step = 360 / n, el = document.createElement('div');
  const at = function (deg, r) { const a = (deg - 90) * Math.PI / 180; return (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2); };
  const slices = items.map(function (name, i) {
    const c = colors[i % colors.length], mid = i * step, p = at(mid, n > 3 ? 98 : 88).split(' ');
    return '<path d="M0 0L' + at(mid - step / 2, 150) + 'A150 150 0 0 1 ' + at(mid + step / 2, 150) + 'Z" fill="' + c[0] + '" stroke="#0d080b" stroke-width="2"/>' +
      '<text x="' + p[0] + '" y="' + p[1] + '" fill="' + c[1] + '" transform="rotate(' + mid + ' ' + p.join(' ') + ')"' + (n > 3 ? ' style="font-size:21px"' : '') + '>' + name + '</text>';
  }).join('');
  const heart = 'M12 21C5 15.5 1 11.5 1 7a5.8 5.8 0 0 1 11-2.6A5.8 5.8 0 0 1 23 7c0 4.5-4 8.500-11 14Z';
  el.className = 'spin';
  el.innerHTML = '<h2>' + title + '</h2><div class="wheel"><svg class="pin" viewBox="0 0 24 22" aria-hidden="true"><path d="' + heart + '" fill="#ff4f90" stroke="#0d080b" stroke-width="1.5"/></svg>' +
    '<svg class="disc" viewBox="-154 -154 308 308" role="img" aria-label="' + items.join(', ') + '"><circle r="153" fill="#0d080b"/>' + slices +
    '<circle r="27" fill="#0d080b"/><path transform="translate(-15 -13) scale(1.25)" d="' + heart + '" fill="#ff7fb0"/></svg></div>' +
    '<p class="out" role="status"></p><button class="main">돌리기</button>';
  const disc = el.querySelector('.disc'), out = el.querySelector('.out'), btn = el.querySelector('button');
  let turn = 0;
  btn.onclick = function () {
    const i = lot(n), rest = ((turn % 360) + 360) % 360;
    const stop = (720 - i * step + (Math.random() - .5) * step * .7) % 360;
    turn += 360 * 6 + (stop - rest + 360) % 360;
    btn.disabled = true; out.className = 'out'; out.textContent = '두구두구…';
    disc.style.setProperty('--turn', turn + 'deg');
    setTimeout(function () { out.textContent = say(items[i]); out.className = 'out hit'; btn.disabled = false; btn.textContent = '다시 돌리기'; },
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 4100);
  };
  $(home).append(el);
};
const turnOf = function (name) { return '오늘은 ' + name + ' 차례!'; };
wheel('eat', '메뉴 고르기', ['한식', '중식', '양식', '일식', '분식', '패스트푸드'], PINKS, function (x) { return '오늘은 ' + x + '!'; });
wheel('eat', '메뉴 고를 사람', ['지현', '동완'], PEOPLE, turnOf);
wheel('date', '데이트 고르기', ['야외 데이트', '실내 데이트', '집 데이트'], PINKS, function (x) { return '오늘은 ' + x + '!'; });
wheel('date', '데이트 고를 사람', ['지현', '동완'], PEOPLE, turnOf);

/* 추천 뽑기: ideas.js 목록에서 고른다. 요즘 철에 맞는 것만, 최근에 나온 열 개는 빼고 */
const lotto = function (home, title, ideas, label) {
  const el = document.createElement('div');
  const N = 15, R = 126, r = 19, tones = PINKS.map(function (c) { return c[0]; }), balls = [];
  for (let i = 0; i < N; i++) balls.push({ x: (i % 5 - 2) * 40, y: Math.floor(i / 5) * 40 - 20, vx: 0, vy: 0, c: tones[i % 3] });
  el.className = 'spin lotto';
  el.innerHTML = '<h2>' + title + '</h2><svg viewBox="-150 -140 300 370" aria-hidden="true">' +
    '<path d="M-74 112H74L96 214H-96Z" fill="#8a3560"/><rect x="-108" y="208" width="216" height="16" rx="8" fill="#5b2240"/>' +
    '<circle r="134" fill="#0d080b"/><circle r="130" fill="#2b1923"/>' +
    '<rect x="-27" y="124" width="54" height="76" rx="27" fill="#0d080b"/>' +
    '<g class="balls">' + balls.map(function (b) { return '<circle r="' + r + '" fill="' + b.c + '"/>'; }).join('') + '</g>' +
    '<path d="M-92-62A112 112 0 0 1-34-106" fill="none" stroke="#fff1f6" stroke-width="9" stroke-linecap="round" opacity=".28"/><circle r="130" fill="none" stroke="#ff7fb0" stroke-width="6"/></svg>' +
    '<div class="res" role="status"></div><button class="main">뽑기</button>';
  $(home).append(el);
  const dots = el.querySelectorAll('.balls circle'), res = el.querySelector('.res'), btn = el.querySelector('.main');
  const paint = function () { balls.forEach(function (b, i) { dots[i].setAttribute('cx', b.x.toFixed(1)); dots[i].setAttribute('cy', b.y.toFixed(1)); }); };
  const step = function (mix) {
    balls.forEach(function (b) {
      if (b.out) return;
      b.vy += .35;
      if (mix) { b.vx += (Math.random() - .5) * 3.4; b.vy += (Math.random() - .5) * 3.4 - (b.y > 30 ? 1.5 : 0); }
      b.vx *= .985; b.vy *= .985;
      const v = Math.hypot(b.vx, b.vy); if (v > 11) { b.vx *= 11 / v; b.vy *= 11 / v; }
      b.x += b.vx; b.y += b.vy;
    });
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = balls[i], b = balls[j];
        if (a.out || b.out) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01;
        if (d >= 2 * r) continue;
        const ux = dx / d, uy = dy / d, push = (2 * r - d) / 2, p = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
        a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
        if (p > 0) { a.vx -= p * .9 * ux; a.vy -= p * .9 * uy; b.vx += p * .9 * ux; b.vy += p * .9 * uy; }
      }
      balls.forEach(function (b) {
        const d = Math.hypot(b.x, b.y);
        if (b.out || d <= R - r) return;
        const ux = b.x / d, uy = b.y / d, p = b.vx * ux + b.vy * uy;
        b.x = ux * (R - r); b.y = uy * (R - r);
        if (p > 0) { b.vx -= 1.6 * p * ux; b.vy -= 1.6 * p * uy; }
      });
    }
  };
  for (let i = 0; i < 240; i++) step(false);
  paint();
  store('duo-drawn-' + home, '');
  const pick = function () {
    const month = new Date().getMonth() + 1, all = [];
    Object.keys(ideas).forEach(function (k) { ideas[k].forEach(function (x) { if (typeof x === 'string') all.push([x, k]); else if (x.indexOf(month) > 0) all.push([x[0], k]); }); });
    let old = [];
    try { old = JSON.parse(localStorage.getItem('duo-drawn2-' + home)) || []; } catch (e) {}
    const fresh = all.filter(function (x) { return old.indexOf(x[0]) < 0; }), got = fresh[lot(fresh.length)];
    store('duo-drawn2-' + home, JSON.stringify([got[0]].concat(old).slice(0, 10)));
    return got;
  };
  btn.onclick = function () {
    const got = pick();
    btn.disabled = true; res.className = 'res'; res.innerHTML = '<small>섞는 중이에요</small>';
    const done = function () { res.innerHTML = '<small>' + label + ', ' + got[1] + '</small><b>' + esc(got[0]) + '</b>'; res.className = 'res pop'; btn.disabled = false; btn.textContent = '다시 뽑기'; };
    balls.forEach(function (b) { if (b.out) { b.out = false; b.x = 0; b.y = -80; b.vx = b.vy = 0; } });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
    let t = 0, last = 0, ball = null, spare = 0;
    const frame = function (now) {
      spare = Math.min(4, spare + (last ? (now - last) / 16.67 : 1)); last = now;
      for (; spare >= 1; spare--) {
        t++; step(t < 150);
        if (t === 175) { ball = balls.reduce(function (a, b) { return Math.hypot(b.x, b.y - R) < Math.hypot(a.x, a.y - R) ? b : a; }); ball.out = true; ball.vx = 0; ball.vy = 0; }
        if (ball) {
          ball.x *= .8;
          ball.vy += .5; ball.y += ball.vy;
          if (ball.y > 174) { ball.y = 174; ball.vy *= -.45; }
        }
      }
      paint();
      if (t === 0 || t < 225) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  };
};
lotto('eat2', '진짜 뭐 먹지?', MENUS, '오늘의 추천 메뉴');
lotto('date2', '진짜 뭐 하지?', DATES, '오늘의 추천 데이트');

/* 청소 당첨: 청소를 하나 고르고 사람 룰렛을 돌리면 걸린 사람이 목록에 적힌다 */
const CHORES = ['설거지', '화장실', '집', '빨래', '분리수거'];
let chore = 0, caught = {};
const spinning = function () { return $('clean').querySelector('.spin:last-child .main').disabled; };
const drawChores = function () {
  $('chores').innerHTML = CHORES.map(function (c, i) {
    const who = caught[c];
    return '<button data-chore="' + i + '" aria-pressed="' + (i === chore) + '">' + c + '<span' + (who ? ' class="' + (who === '지현' ? 'jihyun' : 'dongwan') + '"' : '') + '>' + (who || '아직') + '</span></button>';
  }).join('');
  $('clean').querySelector('.spin:last-child h2').textContent = CHORES[chore] + ' 할 사람';
};
wheel('clean', '', ['지현', '동완'], PEOPLE, function (who) {
  const c = CHORES[chore];
  caught[c] = who;
  const next = CHORES.findIndex(function (x) { return !caught[x]; });
  if (next >= 0) chore = next;
  drawChores();
  return c + ' 당첨은 ' + who + '!';
});
drawChores();
$('chores').onclick = function (e) {
  const b = e.target.closest('[data-chore]');
  if (!b) return;
  if (spinning()) { toast('룰렛이 멈춘 다음에 골라 주세요.'); return; }
  chore = Number(b.dataset.chore); drawChores();
  $('chores').querySelector('[aria-pressed=true]').focus();
};
$('choresReset').onclick = function () { if (spinning()) { toast('룰렛이 멈춘 다음에 눌러 주세요.'); return; } caught = {}; chore = 0; drawChores(); $('clean').querySelector('.out').textContent = ''; };

const drawWho = function () {
  const old = document.querySelector('[name=who]:checked'), keepWho = old ? old.value : 'couple';
  $('eWho').innerHTML = Object.keys(NAMES).map(function (w) { return '<label class="' + w + '"><input type="radio" name="who" id="who-' + w + '" value="' + w + '"><span>' + NAMES[w] + '</span></label>'; }).join('');
  $('who-' + keepWho).checked = true;
};
drawWho();
const allDay = function () { $('stBox').hidden = $('etBox').hidden = $('eAll').checked; };
$('eAll').onchange = allDay;
$('eStart').onchange = function () { if ($('eStart').value && (!$('eEnd').value || $('eEnd').value < $('eStart').value)) $('eEnd').value = $('eStart').value; };
$('eSt').onchange = function () {
  if ($('eEnd').value === $('eStart').value && $('eSt').value && $('eEt').value <= $('eSt').value) {
    const h = Number($('eSt').value.slice(0, 2)) + 1;
    if (h > 23) $('eEnd').value = plus($('eStart').value, 1);
    $('eEt').value = pad(h % 24) + $('eSt').value.slice(2);
  }
};
const prep = function (dlg, isEdit) {
  const err = dlg.querySelector('.err'), del = dlg.querySelector('[data-del]');
  err.hidden = true; del.hidden = !isEdit; del.textContent = '삭제'; delete del.dataset.sure;
  dlg.showModal();
};
const openEvent = function (e) {
  editing = e || null;
  const h = Math.min(22, new Date().getHours() + 1);
  const v = e || { title: '', who: 'couple', allDay: false, start: sel, end: sel, st: pad(h) + ':00', et: pad(h + 1) + ':00', place: '', memo: '' };
  $('eventH').textContent = e ? '일정 수정' : '일정 추가';
  $('eTitle').value = v.title; $('who-' + v.who).checked = true; $('eAll').checked = v.allDay;
  $('eStart').value = v.start; $('eEnd').value = v.end; $('eSt').value = v.st || '10:00'; $('eEt').value = v.et || '11:00';
  $('ePlace').value = v.place; $('eMemo').value = v.memo; $('eRepeat').hidden = !(e && e.repeat);
  allDay(); prep($('eventDlg'), !!e);
};
const left = function () { const t = num($('gTarget').value), s = num($('gSaved').value); $('gLeft').textContent = !t ? '' : t > s ? won(t - s) + ' 남았어요. 달성률 ' + Math.floor(s / t * 100) + '%' : '목표를 달성했어요.'; };
$('gTarget').addEventListener('input', left); $('gSaved').addEventListener('input', left);
const openGoal = function (g) {
  editGoal = g || null;
  $('goalH').textContent = g ? '목표 수정' : '목표 추가';
  $('gName').value = g ? g.name : ''; $('gTarget').value = g ? g.target.toLocaleString('ko-KR') : ''; $('gSaved').value = g && g.saved ? g.saved.toLocaleString('ko-KR') : '';
  $('gDate').value = g ? g.date : ''; $('gMemo').value = g ? g.memo : '';
  left(); prep($('goalDlg'), !!g);
};
$('addEvent').onclick = function () { openEvent(); };
$('addGoal').onclick = function () { openGoal(); };
$('sCat').innerHTML = CATS.map(function (c, i) { return '<label class="c' + i + '"><input type="radio" name="cat" id="cat-' + i + '" value="' + c + '"><span>' + c + '</span></label>'; }).join('');
const openSpend = function (s) {
  editSpend = s || null;
  $('spendH').textContent = s ? '지출 수정' : '지출 추가';
  $('cat-' + Math.max(0, CATS.indexOf(s ? s.cat : cat))).checked = true;
  $('sName').value = s ? s.name : ''; $('sAmount').value = s ? s.amount.toLocaleString('ko-KR') : '';
  $('sDate').value = s ? s.date : first.slice(0, 7) === now().slice(0, 7) ? now() : first;
  prep($('spendDlg'), !!s);
};
$('addSpend').onclick = function () { openSpend(); };
$('cats').onclick = function (e) { const b = e.target.closest('[data-cat]'); if (b) { cat = cat === b.dataset.cat ? '' : b.dataset.cat; drawSpends(); } };
$('spends').onclick = function (e) { const b = e.target.closest('[data-spend]'); if (b) openSpend(spends.find(function (s) { return s.id === b.dataset.spend; })); };
$('bank').addEventListener('click', function (e) { const b = e.target.closest('[data-move]'); if (b) move(Number(b.dataset.move)); });

const wire = function (dlg, read, save, remove) {
  const form = dlg.querySelector('form'), err = dlg.querySelector('.err'), del = dlg.querySelector('[data-del]');
  const fail = function (m) { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); };
  const send = async function (name, args, done) {
    const bs = form.querySelectorAll('button'); bs.forEach(function (b) { b.disabled = true; }); err.hidden = true;
    const res = await run(name, args);
    bs.forEach(function (b) { b.disabled = false; });
    if (res.ok) { dlg.close(); toast(done); } else fail(res.error);
  };
  form.onsubmit = function (e) { e.preventDefault(); const v = read(); if (typeof v === 'string') fail(v); else send(save, v, '저장했어요.'); };
  dlg.querySelector('[data-close]').onclick = function () { dlg.close(); };
  del.onclick = function () {
    if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = '한 번 더 누르면 삭제돼요'; return; }
    send(remove[0], remove[1](), '삭제했어요.');
  };
};
wire($('eventDlg'), function () {
  const v = { title: $('eTitle').value.trim(), who: document.querySelector('[name=who]:checked').value, allDay: $('eAll').checked, start: $('eStart').value, end: $('eEnd').value, st: $('eSt').value, et: $('eEt').value, place: $('ePlace').value.trim(), memo: $('eMemo').value.trim() };
  if (!v.title) return '일정 이름을 적어 주세요.';
  if (!v.start || !v.end || (!v.allDay && (!v.st || !v.et))) return '날짜와 시간을 골라 주세요.';
  if (v.allDay ? v.end < v.start : v.end + v.et <= v.start + v.st) return '끝나는 때가 시작보다 늦어야 해요.';
  if (editing) { v.id = editing.id; v.at = editing.at; }
  sel = v.start;
  return { event: v };
}, 'saveEvent', ['deleteEvent', function () { return { event: { id: editing.id, at: editing.at } }; }]);
wire($('goalDlg'), function () {
  const v = { name: $('gName').value.trim(), target: num($('gTarget').value), saved: num($('gSaved').value), date: $('gDate').value, memo: $('gMemo').value.trim() };
  if (!v.name) return '사고 싶은 것을 적어 주세요.';
  if (!v.target) return '목표 금액을 적어 주세요.';
  if (editGoal) v.id = editGoal.id;
  return { goal: v };
}, 'saveGoal', ['deleteGoal', function () { return { id: editGoal.id }; }]);

wire($('spendDlg'), function () {
  const v = { cat: document.querySelector('[name=cat]:checked').value, name: $('sName').value.trim(), amount: num($('sAmount').value), date: $('sDate').value };
  if (!v.name) return '어디에 썼는지 적어 주세요.';
  if (!v.amount) return '금액을 적어 주세요.';
  if (!v.date) return '날짜를 골라 주세요.';
  if (editSpend) v.id = editSpend.id;
  return { spend: v };
}, 'saveSpend', ['deleteSpend', function () { return { id: editSpend.id }; }]);

const openTrip = function (t) {
  editTrip = t || null;
  $('tripH').textContent = t ? '여행 수정' : '여행 추가';
  document.querySelector('[name=kind][value="' + (t ? t.kind : kind || KINDS[0]) + '"]').checked = true;
  $('tName').value = t ? t.name : ''; $('tFrom').value = t ? t.from : ''; $('tTo').value = t ? t.to : '';
  $('tTarget').value = t ? t.target.toLocaleString('ko-KR') : ''; $('tSaved').value = t && t.saved ? t.saved.toLocaleString('ko-KR') : ''; $('tMemo').value = t ? t.memo : '';
  prep($('tripDlg'), !!t);
};
const planHint = function () {
  const n = num($('pCost').value), place = $('pPlace').value.trim(), addr = $('pAddr').value.trim();
  $('pSum').hidden = !(n && $('pEach').value); $('pSum').textContent = '두 사람이면 ' + won(n * 2);
  $('pMap').innerHTML = mapLinks(planTrip.kind, place, addr);
};
$('planDlg').addEventListener('input', planHint);
const openPlan = function (t, p, day) {
  editPlan = p || null; planTrip = t;
  $('planH').textContent = p ? '계획 수정' : '계획 추가';
  let days = '';
  for (let n = 1; n <= Math.min(60, tripDays(t) + (t.from ? 0 : 1)); n++) { const l = dayLabel(t, n); days += '<option value="' + n + '">' + n + '일차' + (l ? ', ' + l : '') + '</option>'; }
  $('pDay').innerHTML = days; $('pDay').value = p ? p.day : day;
  $('pWhat').value = p ? p.what : ''; $('pTime').value = p ? p.time : ''; $('pCost').value = p && p.cost ? p.cost.toLocaleString('ko-KR') : ''; $('pMemo').value = p ? p.memo : '';
  $('pEach').value = !p || p.each || !p.cost ? '1' : ''; $('pPlace').value = p ? p.place : ''; $('pAddr').value = p ? p.addr : '';
  planHint();
  prep($('planDlg'), !!p);
};
$('addTrip').onclick = function () { openTrip(); };
$('kinds').onclick = function (e) { const b = e.target.closest('[data-kind]'); if (b) { kind = b.dataset.kind; drawTrips(); const n = $('kinds').querySelector('[data-kind="' + kind + '"]'); if (n) n.focus(); } };
$('tFrom').onchange = function () { if ($('tFrom').value && (!$('tTo').value || $('tTo').value < $('tFrom').value)) $('tTo').value = $('tFrom').value; };
$('trips').onclick = function (e) {
  const b = e.target.closest('[data-trip],[data-plan],[data-add-plan]');
  if (!b) return;
  const t = trips.find(function (x) { return x.id === (b.dataset.trip || b.dataset.of); });
  if (b.dataset.trip) openTrip(t);
  else openPlan(t, t.plans.find(function (p) { return p.id === b.dataset.plan; }), b.dataset.addPlan);
};
wire($('tripDlg'), function () {
  const v = { kind: document.querySelector('[name=kind]:checked').value, name: $('tName').value.trim(), from: $('tFrom').value, to: $('tTo').value, target: num($('tTarget').value), saved: num($('tSaved').value), memo: $('tMemo').value.trim() };
  if (!v.name) return '어디로 가는지 적어 주세요.';
  if (!v.from !== !v.to) return '가는 날과 오는 날을 둘 다 골라 주세요. 아직 모르면 둘 다 비워 두세요.';
  if (v.to < v.from) return '오는 날이 가는 날보다 빨라요.';
  if (!v.target) return '모을 금액을 적어 주세요.';
  if (editTrip) v.id = editTrip.id;
  if (kind) kind = v.kind;
  return { trip: v };
}, 'saveTrip', ['deleteTrip', function () { return { id: editTrip.id }; }]);
wire($('planDlg'), function () {
  const v = { trip: planTrip.id, day: Number($('pDay').value), time: $('pTime').value, what: $('pWhat').value.trim(), memo: $('pMemo').value.trim(), cost: num($('pCost').value), each: !!$('pEach').value, place: $('pPlace').value.trim(), addr: $('pAddr').value.trim() };
  if (!v.what) return '할 일을 적어 주세요.';
  if (editPlan) v.id = editPlan.id;
  return { plan: v };
}, 'savePlan', ['deletePlan', function () { return { id: editPlan.id }; }]);

const idle = function () { return token && !document.hidden && !$('app').hidden && !DLGS.some(function (i) { return $(i).open; }); };
document.addEventListener('visibilitychange', function () { if (idle()) reload(true); });
setInterval(function () { if (idle()) reload(true); }, 90000);
const art = function () { $('topArt').setAttribute('viewBox', innerWidth < 700 ? '420 0 600 290' : '0 0 1200 290'); };
addEventListener('resize', art); art();
if (token) reload(); else show(false);
}

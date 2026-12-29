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

const show = function (inside) {
  $('wait').hidden = true; $('app').hidden = !inside; $('login').hidden = inside;
  if (!inside) ['eventDlg', 'goalDlg', 'spendDlg'].forEach(function (i) { if ($(i).open) $(i).close(); });
};
let toastT;
const toast = function (msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { $('toast').hidden = true; }, 4000); };

const run = async function (name, args) {
  const n = ++seq, r = range();
  const res = await call(name, Object.assign({}, r, args));
  if (res.ok) {
    if (n === seq) { me = res.data.who; firstDay = res.data.first || ''; Object.assign(NAMES, res.data.names); drawWho(); events = res.data.events; goals = res.data.goals; spends = res.data.spends || []; show(true); loadPhoto(res.data.photo || ''); draw(); }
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
const seen = function () { return events.filter(function (e) { return !off[e.who]; }); };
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
    return '<button class="item ' + e.who + '" data-ev="' + events.indexOf(e) + '"><span class="dot"></span><span><b>' + esc(e.title) + '</b><small>' + esc(NAMES[e.who] + ', ' + when(e) + (e.place ? ', ' + e.place : '')) + '</small>' + (e.memo ? '<small>' + esc(e.memo.replace(/<[^>]*>/g, ' ').slice(0, 120)) + '</small>' : '') + '</span></button>';
  }).join('') + buys.map(function (g) {
    return '<button class="item couple" data-goal="' + esc(g.id) + '"><span class="dot"></span><span><b>' + esc(g.name) + ' 사는 날</b><small>' + won(Math.max(0, g.target - g.saved)) + ' 더 모으면 돼요</small></span></button>';
  }).join('') || '<p class="none">아직 일정이 없어요.</p>';
};
const drawGoals = function () {
  const saved = goals.reduce(function (s, g) { return s + g.saved; }, 0);
  const left = goals.reduce(function (s, g) { return s + Math.max(0, g.target - g.saved); }, 0);
  const typed = {};
  document.querySelectorAll('.add input').forEach(function (i) { typed[i.id] = i.value; });
  const focus = document.activeElement && document.activeElement.id;
  $('goals').innerHTML = goals.length ? '<div class="sum">지금까지 함께 모은 돈<b>' + won(saved) + '</b>목표까지 ' + won(left) + ' 남았어요</div>' + goals.slice().sort(function (a, b) { return (a.date || '9') < (b.date || '9') ? -1 : 1; }).map(function (g) {
    const p = g.target ? Math.floor(g.saved / g.target * 100) : 0, rest = g.target - g.saved, d = g.date ? gap(now(), g.date) : null;
    return '<article class="goal"><header><div><h3>' + esc(g.name) + '</h3><small>' + (g.date ? esc(human(g.date)) + ' 구매 예정' + (d > 0 ? ', ' + d + '일 남음' : d === 0 ? ', 오늘' : ', 날짜 지남') : '구매일 미정') + '</small></div><button class="soft" data-goal="' + esc(g.id) + '" aria-label="' + esc(g.name) + ' 수정">수정</button></header><p class="pct" style="margin-top:10px">' + p + '%</p><div class="track" role="progressbar" aria-valuenow="' + Math.min(100, p) + '" aria-valuemin="0" aria-valuemax="100" aria-label="달성률"><i style="width:' + Math.min(100, p) + '%"></i></div><div class="cash"><span>' + won(g.saved) + ' / ' + won(g.target) + '</span><b>' + (rest > 0 ? won(rest) + ' 남음' : '목표 달성') + '</b></div>' + (g.memo ? '<small style="margin-top:6px">' + esc(g.memo) + '</small>' : '') + '<form class="add" data-add="' + esc(g.id) + '"><input id="add-' + esc(g.id) + '" inputmode="numeric" autocomplete="off" data-won placeholder="넣을 금액" aria-label="' + esc(g.name) + '에 넣을 금액"><button class="main">모으기</button></form></article>';
  }).join('') : '<p class="none">함께 사고 싶은 것을 추가하면 얼마나 모았는지, 얼마가 남았는지 보여 드려요.</p>';
  Object.keys(typed).forEach(function (i) { if ($(i)) $(i).value = typed[i]; });
  if (focus && focus.indexOf('add-') === 0 && $(focus)) $(focus).focus();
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
  drawGrid(); drawDay(); drawGoals(); drawSpends(); drawDays(); drawNext();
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
$('logout').onclick = async function () { const t = call('logout'); keep(null); seq++; events = []; goals = []; spends = []; showPhoto('', ''); show(false); loginError(''); await t; };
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
$('list').onclick = function (e) { const b = e.target.closest('[data-ev]'); if (b) openEvent(events[b.dataset.ev]); else openGoalFrom(e); };
$('goals').onclick = openGoalFrom;
$('goals').onsubmit = async function (e) {
  e.preventDefault();
  const f = e.target, input = f.querySelector('input'), b = f.querySelector('button'), n = num(input.value);
  if (!n) { toast('넣을 금액을 적어 주세요.'); return; }
  b.disabled = true; input.value = '';
  const res = await run('addMoney', { id: f.dataset.add, amount: n });
  b.disabled = false;
  if (res.ok) toast(won(n) + ' 모았어요.'); else { input.value = n.toLocaleString('ko-KR'); toast(res.error); }
};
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

const idle = function () { return token && !document.hidden && !$('app').hidden && !$('eventDlg').open && !$('goalDlg').open && !$('spendDlg').open; };
document.addEventListener('visibilitychange', function () { if (idle()) reload(true); });
setInterval(function () { if (idle()) reload(true); }, 90000);
const art = function () { $('topArt').setAttribute('viewBox', innerWidth < 700 ? '420 0 600 290' : '0 0 1200 290'); };
addEventListener('resize', art); art();
if (token) reload(); else show(false);
}

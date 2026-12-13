// KHUNG ỨNG DỤNG: điều hướng, ghi nhanh, chỉ báo lưu/mạng, khóa, service worker
import * as store from './store.js';
import * as bk from './backup.js';
import { esc, fmtTime, debounce, dayKey } from './util.js';
import { icon, toast, modal } from './ui.js';
import { homePage } from './views/home.js';
import { projectsPage, projectDetail } from './views/projects.js';
import { meetingsPage, meetingDetail, briefingsPage } from './views/meetings.js';
import { tasksView, taskDetail, directiveDetail, inboxView, noteDetail, docsView, docDetail, insightsView, insightDetail, plogDetail } from './views/records.js';
import { journalPage, reportPage, ensureJournal } from './views/journal.js';
import { searchPage } from './views/search.js';
import { aiPage } from './views/ai.js';
import { settingsPage, conflictsPage } from './views/settings.js';
import { NOTE_CAT } from './schema.js';
import { calendarPage, geventDetail } from './views/calendar.js';
import { googlePage, drivePage, proposalDetail } from './views/google.js';
import * as gauth from './google/auth.js';
import * as gsheets from './google/sheets.js';

const NAV = [
  ['home', 'Trang chủ', 'home'],
  ['calendar', 'Lịch công tác', 'calendar'],
  ['projects', 'Dự án', 'project'],
  ['meetings', 'Cuộc họp – Làm việc', 'meeting'],
  ['briefings', 'Giao ban – Chỉ đạo', 'briefing'],
  ['inbox', 'Ghi nhanh', 'quick'],
  ['docs', 'Kho tra cứu', 'doc'],
  ['insights', 'Nhận xét – Kinh nghiệm', 'insight'],
  ['journal', 'Nhật ký công tác', 'journal'],
  ['-'],
  ['tasks', 'Nhiệm vụ', 'task'],
  ['search', 'Tìm kiếm', 'search'],
  ['drive', 'Tra cứu hồ sơ', 'folder'],
  ['ai', 'Trợ lý AI', 'ai'],
  ['google', 'Kết nối Google', 'google'],
  ['settings', 'Cài đặt – Sao lưu', 'settings'],
];
const MOBILE_NAV = [
  ['home', 'Trang chủ', 'home'],
  ['calendar', 'Lịch', 'calendar'],
  ['tasks', 'Nhiệm vụ', 'task'],
  ['meetings', 'Họp', 'meeting'],
  ['more', 'Thêm', 'menu'],
];

const ROUTES = {
  home: (el) => homePage(el),
  projects: (el) => projectsPage(el),
  project: (el, [id, tab]) => projectDetail(el, { id, tab }),
  meetings: (el) => meetingsPage(el),
  meeting: (el, [id]) => meetingDetail(el, { id }),
  briefings: (el) => briefingsPage(el),
  directive: (el, [id]) => directiveDetail(el, { id }),
  inbox: (el) => inboxView(el),
  note: (el, [id]) => noteDetail(el, { id }),
  docs: (el) => docsView(el),
  doc: (el, [id]) => docDetail(el, { id }),
  insights: (el) => insightsView(el),
  insight: (el, [id]) => insightDetail(el, { id }),
  plog: (el, [id]) => plogDetail(el, { id }),
  journal: (el, [date]) => journalPage(el, { date }),
  report: (el) => reportPage(el),
  tasks: (el) => tasksView(el),
  task: (el, [id]) => taskDetail(el, { id }),
  search: (el, [], qs) => searchPage(el, { q: qs.get('q') }),
  ai: (el) => aiPage(el),
  settings: (el) => settingsPage(el),
  conflicts: (el) => conflictsPage(el),
  calendar: (el) => calendarPage(el),
  gevent: (el, [id]) => geventDetail(el, { id }),
  google: (el, args) => googlePage(el, args),
  drive: (el) => drivePage(el),
  proposal: (el, [id]) => proposalDetail(el, { id }),
};
const LIST_ROUTES = new Set(['home', 'projects', 'meetings', 'briefings', 'inbox', 'docs', 'insights', 'tasks', 'calendar', 'google']);

let current = { name: '', args: [] };

function shell() {
  document.getElementById('app').innerHTML = `
  <aside class="side" id="side">
    <div class="brand"><div class="logo">SCT</div><div><b>Sổ công tác</b><small>Trợ lý quản lý đầu tư công</small></div></div>
    <nav class="nav">${NAV.map((n) => (n[0] === '-' ? '<hr>' : `<a href="#/${n[0]}" data-nav="${n[0]}">${icon(n[2])}<span>${n[1]}</span><em data-badge="${n[0]}"></em></a>`)).join('')}</nav>
    <div class="side-f"><div data-status class="status"></div></div>
  </aside>
  <div class="main-wrap">
    <div class="topbar"><button class="icon-btn" data-search title="Tìm kiếm (Ctrl+K)">${icon('search')}</button><span class="top-title">Sổ công tác</span><div data-status class="status"></div></div>
    <main id="main" tabindex="-1"></main>
  </div>
  <nav class="tabbar">${MOBILE_NAV.map((n) => `<a href="${n[0] === 'more' ? '#' : '#/' + n[0]}" data-nav="${n[0]}" ${n[0] === 'more' ? 'data-more' : ''}>${icon(n[2])}<span>${n[1]}</span></a>`).join('')}</nav>
  <button class="fab" data-fab title="Ghi nhanh (Alt+N)" aria-label="Ghi nhanh">${icon('quick')}<span>Ghi nhanh</span></button>`;
  document.querySelector('[data-fab]').onclick = quickNote;
  document.querySelector('[data-search]').onclick = () => (location.hash = '#/search');
  document.querySelector('[data-more]').onclick = (e) => {
    e.preventDefault();
    const m = modal('Phân hệ', `<nav class="more-nav">${NAV.filter((n) => n[0] !== '-').map((n) => `<a href="#/${n[0]}" data-close>${icon(n[2])}<span>${n[1]}</span></a>`).join('')}</nav>`);
    m.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => m.close()));
  };
}

function route() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, query] = raw.split('?');
  const [name, ...args] = path.split('/');
  const fn = ROUTES[name] || ROUTES.home;
  current = { name, args };
  const el = document.getElementById('main');
  store.flush();
  try {
    fn(el, args, new URLSearchParams(query || ''));
  } catch (e) {
    console.error(e);
    el.innerHTML = `<p class="empty">Lỗi hiển thị: ${esc(e.message)}</p>`;
  }
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const n = a.dataset.nav;
    const map = { project: 'projects', meeting: 'meetings', directive: 'briefings', note: 'inbox', doc: 'docs', insight: 'insights', task: 'tasks', report: 'journal', plog: 'projects', conflicts: 'settings', gevent: 'calendar', proposal: 'google' };
    a.classList.toggle('on', n === name || map[name] === n);
  });
  if (!args.length) window.scrollTo(0, 0);
  badges();
}

const rerender = debounce(() => {
  const a = document.activeElement;
  const editing = a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' || a.tagName === 'SELECT') && document.getElementById('main').contains(a);
  if (LIST_ROUTES.has(current.name) && !editing && !document.querySelector('.modal-wrap')) route();
  badges();
}, 400);

function badges() {
  const inbox = store.all('note').filter((n) => n.inbox).length;
  const today = dayKey();
  const over = store.all('task').filter((t) => !['xong'].includes(t.status) && t.due && t.due < today).length;
  const set = (k, v) => document.querySelectorAll(`[data-badge="${k}"]`).forEach((b) => (b.textContent = v || ''));
  set('inbox', inbox);
  set('tasks', over);
  const c = store.all('conflict').length;
  set('settings', c ? '!' : '');
  const g = store.all('calconflict').length + store.all('meeting').filter((m) => m.gcal?.pending).length;
  set('google', g || '');
}

// ---------- Đồng bộ Google tự động (chỉ khi đang kết nối, có mạng, bật tự đồng bộ) ----------
async function autoGoogle({ dash = false, quiet = true } = {}) {
  if (store.getState() !== 'ready' || !gauth.isConnected() || !navigator.onLine) return;
  const c = gauth.cfg();
  try {
    if (dash && c.sheetUrl && gauth.hasScope(gauth.SCOPES.sheets)) await gsheets.refreshSnapshot();
  } catch (e) {
    await store.syncLog({ src: 'sheets', ok: false, msg: gauth.errMsg(e) });
    if (!quiet) toast(gauth.errMsg(e), 'err');
  }
  if (c.autoSync === false && quiet) return rerender();
  if (!gauth.hasScope(gauth.SCOPES.calendar)) return rerender();
  try {
    const { syncCalendar, summary } = await import('./google/calendar.js');
    const r = await syncCalendar();
    if (!quiet || r.created || r.updated || r.applied || r.conflicts || r.errors.length) toast(summary(r), r.conflicts || r.errors.length ? 'err' : '');
  } catch (e) {
    if (!quiet || e.kind !== 'offline') toast(gauth.errMsg(e), 'err');
  }
  rerender();
}

// ---------- Chỉ báo trạng thái lưu / mạng ----------
function status() {
  const i = store.saveInfo();
  const online = navigator.onLine;
  const txt = i.error
    ? `<span class="dot err"></span>Lỗi lưu – đang thử lại`
    : i.pending
      ? `<span class="dot busy"></span>Đang lưu…`
      : `<span class="dot ok"></span>Đã lưu${i.lastSavedAt ? ' ' + fmtTime(i.lastSavedAt) + ':' + String(i.lastSavedAt.getSeconds()).padStart(2, '0') : ''}`;
  document.querySelectorAll('[data-status]').forEach((s) => (s.innerHTML = `${txt}<span class="net ${online ? '' : 'off'}">${online ? 'Trực tuyến' : 'Ngoại tuyến – vẫn lưu trên máy'}</span>`));
}

// ---------- GHI NHANH ----------
function quickNote() {
  if (document.querySelector('.quick-modal')) return;
  let note = null;
  const m = modal('Ghi nhanh', `<div class="quick-modal"><textarea class="inp area quick-ta" rows="7" placeholder="Ghi ngay… (tự động lưu; ngày giờ được ghi tự động)" data-q></textarea>
    <div class="quick-cats">${Object.entries(NOTE_CAT).map(([k, l]) => `<button type="button" class="chip" data-cat="${k}">${l}</button>`).join('')}</div>
    <div class="quick-f"><span class="muted sm" data-qs>Chưa có nội dung</span><span class="grow"></span><button class="btn" data-more>Ghi tiếp mục mới</button><button class="btn primary" data-close>Xong</button></div></div>`, {
    onClose: () => {
      if (note && !store.get(note.id)?.text?.trim()) store.remove(note.id);
      store.flush();
      rerender();
    },
  });
  m.classList.add('quick');
  const ta = m.querySelector('[data-q]');
  const qs = m.querySelector('[data-qs]');
  ta.focus();
  setTimeout(() => ta.focus(), 50);
  ta.addEventListener('input', () => {
    if (!note) note = store.create('note', { text: ta.value, inbox: true });
    else store.patch(note.id, { text: ta.value }, { quiet: true });
    qs.textContent = 'Đã lưu vào hộp ghi nhanh · ' + fmtTime(new Date());
  });
  m.querySelector('.quick-cats').onclick = (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    m.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b && !b.classList.contains('on')));
    const cat = b.classList.contains('on') ? b.dataset.cat : '';
    if (!note) note = store.create('note', { text: ta.value, inbox: true, cat });
    else store.patch(note.id, { cat }, { quiet: true });
    ta.focus();
  };
  m.querySelector('[data-more]').onclick = () => {
    if (note && !ta.value.trim()) store.remove(note.id);
    note = null;
    ta.value = '';
    m.querySelectorAll('[data-cat]').forEach((x) => x.classList.remove('on'));
    qs.textContent = 'Mục mới';
    ta.focus();
  };
}

// ---------- Khóa ứng dụng ----------
function lockScreen() {
  document.getElementById('app').innerHTML = `<div class="lock"><form class="lock-box">
    <div class="logo big">SCT</div><h1>Sổ công tác điện tử</h1><p class="muted">Dữ liệu đang được mã hóa. Nhập mật khẩu để mở.</p>
    <input class="inp big" type="password" name="pw" autocomplete="current-password" placeholder="Mật khẩu" autofocus>
    <button class="btn primary block">Mở khóa</button><p class="err-t" data-err></p></form></div>`;
  const f = document.querySelector('.lock-box');
  setTimeout(() => f.pw.focus(), 50);
  f.onsubmit = async (e) => {
    e.preventDefault();
    f.querySelector('button').disabled = true;
    const ok = await store.unlock(f.pw.value);
    f.querySelector('button').disabled = false;
    if (!ok) {
      f.querySelector('[data-err]').textContent = 'Mật khẩu không đúng.';
      f.pw.select();
      return;
    }
    start().then(() => autoGoogle({ dash: true }));
  };
}

let idleT;
function armAutoLock() {
  clearTimeout(idleT);
  const min = Number(store.getSettings().autoLockMin ?? 15);
  if (!store.isEncrypted() || !min) return;
  idleT = setTimeout(() => store.lock(), min * 60000);
}
let hiddenAt = 0;

// ---------- Khởi động ----------
let started = false;
async function start() {
  await gsheets.loadSnapshot().catch(() => {});
  shell();
  route();
  status();
  if (!started) {
    started = true;
    window.addEventListener('hashchange', route);
    window.addEventListener('quick-note', quickNote);
    window.addEventListener('online', () => {
      status();
      autoGoogle();
    });
    window.addEventListener('offline', status);
    gauth.onAuth(() => badges());
    setInterval(() => autoGoogle(), 5 * 60000);
    store.on((ev) => {
      if (ev === 'change' || ev === 'synclog') rerender();
      if (ev === 'locked') {
        // Khóa ứng dụng: bỏ khỏi bộ nhớ cả bản chụp Dashboard và mã truy cập Google
        gsheets.forget();
        gauth.forget();
        lockScreen();
      }
      if (['saving', 'saved', 'save-error'].includes(ev)) status();
    });
    document.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        quickNote();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        location.hash = '#/search';
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); // Ctrl+S: ghi ngay (dù luôn tự lưu)
        store.flush().then(() => toast('Đã lưu'));
      }
    });
    ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, armAutoLock, { passive: true }));
    document.addEventListener('visibilitychange', () => {
      const min = Number(store.getSettings().autoLockMin ?? 15);
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (store.isEncrypted() && min && hiddenAt && Date.now() - hiddenAt > min * 60000) store.lock();
    });
    setInterval(() => bk.autoBackupIfDue().catch(console.warn), 30 * 60000);
    setInterval(async () => {
      if (store.getSettings().autoFolderSync && store.getState() === 'ready') {
        try {
          const r = await bk.syncFolder(false);
          if (r.added || r.updated || r.conflicts) toast(`Đồng bộ: +${r.added} mới, ${r.updated} cập nhật${r.conflicts ? ', ' + r.conflicts + ' xung đột' : ''}`);
        } catch {
          /* chưa có quyền – bỏ qua */
        }
      }
    }, 5 * 60000);
  }
  armAutoLock();
  ensureJournal(dayKey());
  setTimeout(() => bk.autoBackupIfDue().catch(console.warn), 3000);
}

async function boot() {
  // Lượt quay về từ trang đăng nhập Google: nhận mã truy cập (bộ nhớ + sessionStorage của tab) và xóa khỏi thanh địa chỉ
  const oauth = gauth.handleRedirect();
  try {
    const r = await store.init();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    if (r.locked) {
      gauth.forget(); // ứng dụng đang khóa: bỏ phiên Google còn lưu trong tab
      return lockScreen();
    }
    await start();
    if (r.recovered) toast(`Đã phục hồi ${r.recovered} nội dung chưa kịp lưu ở lần trước`);
    if (oauth) {
      toast(oauth.ok ? 'Đã kết nối Google – đang tải Dashboard và đồng bộ lịch…' : oauth.error, oauth.ok ? '' : 'err');
      if (oauth.ok) autoGoogle({ dash: true, quiet: false });
    } else if (gauth.isConnected()) autoGoogle(); // tab được tải lại khi phiên Google còn hiệu lực
    if (!store.all().some((r) => r.type !== 'journal') && !localStorage.getItem('sct.welcomed')) welcome();
  } catch (e) {
    console.error(e);
    document.getElementById('app').innerHTML = `<div class="lock"><div class="lock-box"><h1>Không mở được cơ sở dữ liệu</h1><p>${esc(e.message)}</p><p class="muted">Hãy đóng các cửa sổ khác của ứng dụng rồi tải lại. Dữ liệu không bị xóa.</p><button class="btn" onclick="location.reload()">Tải lại</button></div></div>`;
  }
  registerSW();
}

function welcome() {
  localStorage.setItem('sct.welcomed', '1');
  const m = modal('Chào mừng đến với Sổ công tác điện tử', `<p>Sổ đang trống. Bạn có muốn nạp <b>dữ liệu mẫu</b> (hư cấu) để làm quen? Có thể xóa sau trong Cài đặt.</p>
    <div class="actions"><button class="btn" data-close>Bắt đầu sổ trống</button><button class="btn primary" data-s>Nạp dữ liệu mẫu</button></div>`);
  m.querySelector('[data-s]').onclick = async () => {
    const { loadSampleData } = await import('./sample.js');
    loadSampleData();
    await store.flush();
    m.close();
    route();
  };
}

let updating = false;
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const ask = (w) => {
      const t = document.createElement('div');
      t.className = 'update-bar';
      t.innerHTML = 'Có phiên bản mới của Sổ công tác. <button class="btn sm primary">Cập nhật</button>';
      t.querySelector('button').onclick = async () => {
        await store.flush();
        updating = true;
        w.postMessage('skipWaiting');
      };
      document.body.appendChild(t);
    };
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && ask(w));
    });
  });
  // Chỉ tải lại khi CẬP NHẬT phiên bản (đã có service worker cũ), không tải lại ở lần cài đầu
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !hadController || !updating) return;
    reloaded = true;
    location.reload();
  });
}

boot();

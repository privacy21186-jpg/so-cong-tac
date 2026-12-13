// PHÂN HỆ LỊCH CÔNG TÁC CÁ NHÂN – hôm nay / tuần / tháng / sắp tới / theo dự án / theo loại
// Nguồn hiển thị (mỗi mục ghi rõ nguồn):
//   Sổ      – lịch, cuộc họp tạo trong Sổ (có thể đồng bộ Google)
//   Google  – sự kiện có sẵn trên Google Calendar (bản đệm chỉ đọc; "Ghi biên bản" để gắn vào Sổ)
//   Hạn     – thời hạn nhiệm vụ, chỉ đạo trong Sổ
//   Dashboard – hạn báo cáo, mốc tiến độ, thời hạn nhiệm vụ chính thức (bản chụp chỉ đọc)
import * as store from '../store.js';
import { esc, dayKey, addDays, parseDay, fmtTime, fmtDate, fmtDateTime, fmtLongDate, startOfWeek, norm, toLocalInput, fromLocalInput } from '../util.js';
import { CAL_GROUP, groupOfKind, MEETING_KIND, EVENT_STATUS, AGENDA_ONLY_KINDS, titleOf } from '../schema.js';
import { icon, toast, modal } from '../ui.js';
import { header, isOpen } from './common.js';
import * as S from '../google/sheets.js';
import * as auth from '../google/auth.js';
import { notFound } from './records.js';

const GROUP_KEYS = Object.keys(CAL_GROUP);
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const cState = { mode: 'week', offset: 0, project: '' };

/** Đoán nhóm của sự kiện Google theo tiêu đề (chỉ để hiển thị) */
export function inferGroup(title) {
  const t = norm(title);
  if (/giao ban|hoi nghi|so ket|tong ket/.test(t)) return 'giao_ban';
  if (/kiem tra|cong truong|hien truong/.test(t)) return 'kiem_tra';
  if (/ban qlda|chu dau tu|cdt/.test(t)) return 'cdt';
  if (/nha thau|tu van/.test(t)) return 'nha_thau';
  if (/bao cao|han nop|thoi han|truoc \d/.test(t)) return 'han';
  if (/moc|tien do/.test(t)) return 'moc';
  if (/nhac|theo doi/.test(t)) return 'nhac';
  if (/hop|lam viec/.test(t)) return 'hop';
  return 'google';
}

const at9 = (day) => new Date(parseDay(day).setHours(9, 0, 0, 0)).toISOString();

/** Gom mọi mục lịch trong khoảng [from, to) (Date) */
export function collect(from, to, { project = '' } = {}) {
  const a = dayKey(from);
  const b = dayKey(addDays(to, -1));
  const inR = (iso) => iso && dayKey(new Date(iso)) >= a && dayKey(new Date(iso)) <= b;
  const inD = (d) => d && d >= a && d <= b;
  const proj = project ? store.get(project) : null;
  const items = [];
  for (const m of store.all('meeting')) {
    if (!inR(m.start)) continue;
    if (project && !(m.projectIds || []).includes(project)) continue;
    items.push({ start: m.start, end: m.end, title: titleOf(m), group: groupOfKind(m.kind), href: `#/meeting/${m.id}`, status: m.evStatus, src: 'Sổ', g: m.syncGoogle ? (m._calConflict ? 'conflict' : m.gcal?.pending ? 'pending' : m.gcal?.id && m.gcal.hash ? 'ok' : 'wait') : '', location: m.location, projectIds: m.projectIds });
  }
  if (!project) {
    for (const g of store.all('gevent')) {
      if (!inR(g.start) || g.cancelled) continue;
      items.push({ start: g.start, end: g.end, allDay: g.allDay, title: g.title, group: inferGroup(g.title), href: `#/gevent/${encodeURIComponent(g.id)}`, src: 'Google', location: g.location });
    }
  }
  const official = new Set(store.all('task').map((t) => t.officialId).filter(Boolean));
  for (const t of store.all('task')) {
    if (!isOpen(t) || !inD(t.due)) continue;
    if (project && !(t.projectIds || []).includes(project)) continue;
    items.push({ start: at9(t.due), allDay: true, title: 'Hạn: ' + titleOf(t), group: 'han', href: `#/task/${t.id}`, src: 'Hạn', projectIds: t.projectIds });
  }
  for (const d of store.all('directive')) {
    if (!isOpen(d) || !inD(d.deadline)) continue;
    if (project && !(d.projectIds || []).includes(project)) continue;
    items.push({ start: at9(d.deadline), allDay: true, title: 'Hạn chỉ đạo: ' + titleOf(d), group: 'han', href: `#/directive/${d.id}`, src: 'Hạn' });
  }
  // Dashboard (bản chụp chỉ đọc)
  const code = proj?.code;
  for (const r of S.rows('reports')) {
    const d = S.toDay(S.col(r, 'Hạn nộp'));
    if (!inD(d) || S.isOfficialDone(S.col(r, 'Trạng thái')) || project) continue;
    items.push({ start: at9(d), allDay: true, title: `Hạn báo cáo: ${S.col(r, 'Tên báo cáo')} (${S.col(r, 'Mã BC')})`, group: 'han', href: '#/google/dash/reports', src: 'Dashboard' });
  }
  for (const r of S.rows('progress')) {
    const d = S.toDay(S.col(r, 'Hoàn thành theo KH'));
    if (!inD(d) || S.col(r, 'Hoàn thành thực tế') || (code && S.col(r, 'Mã dự án') !== code)) continue;
    items.push({ start: at9(d), allDay: true, title: `Mốc ${S.col(r, 'Mã dự án')}: ${S.col(r, 'Nội dung mốc')}`, group: 'moc', href: '#/google/dash/progress', src: 'Dashboard' });
  }
  for (const r of S.rows('tasks')) {
    const d = S.toDay(S.col(r, 'Thời hạn'));
    const id = S.col(r, 'Mã nhiệm vụ');
    if (!inD(d) || official.has(id) || S.isOfficialDone(S.col(r, 'Trạng thái')) || (code && !S.col(r, 'Mã dự án').includes(code))) continue;
    items.push({ start: at9(d), allDay: true, title: `Hạn ${id}: ${S.col(r, 'Nội dung nhiệm vụ')}`, group: 'han', href: '#/google/dash/tasks', src: 'Dashboard' });
  }
  const hidden = new Set(store.getSettings().calHidden || []);
  return items.filter((i) => !hidden.has(i.group)).sort((x, y) => (x.allDay === y.allDay ? x.start.localeCompare(y.start) : x.allDay ? -1 : 1));
}

function item(i, { compact = false } = {}) {
  const st = i.status === 'huy' ? ' cancelled' : '';
  const gs = { ok: 'Đã đồng bộ Google', wait: 'Chờ đồng bộ Google', pending: 'Chờ xác nhận gửi Google', conflict: 'Xung đột với Google' }[i.g];
  return `<a class="ev g-${i.group}${st}" href="${i.href}" title="${esc(i.title)}">
    <span class="ev-t">${i.allDay ? 'Cả ngày' : fmtTime(i.start)}${!compact && i.end && !i.allDay ? '–' + fmtTime(i.end) : ''}</span>
    <span class="ev-n">${esc(i.title)}</span>${compact ? '' : `<span class="ev-m">${i.location ? esc(i.location) + ' · ' : ''}<span class="src">${esc(i.src)}</span>${i.status && i.status !== 'du_kien' ? ' · ' + esc(EVENT_STATUS[i.status]) : ''}${gs ? ` · <span class="gs gs-${i.g}">${gs}</span>` : ''}</span>`}</a>`;
}

export function dayList(items, empty = 'Không có lịch.') {
  return items.length ? `<div class="evs">${items.map((i) => item(i)).join('')}</div>` : `<p class="empty">${esc(empty)}</p>`;
}

function weekHTML(start) {
  const days = Array.from({ length: 7 }, (_, k) => addDays(start, k));
  const all = collect(start, addDays(start, 7), cState);
  const today = dayKey();
  return `<div class="week">${days
    .map((d) => {
      const k = dayKey(d);
      const its = all.filter((i) => dayKey(new Date(i.start)) === k);
      return `<div class="day ${k === today ? 'today' : ''}"><h3><span>${WD[d.getDay()]}</span> ${fmtDate(d)}<button class="icon-btn sm" data-add-day="${k}" title="Thêm lịch ngày này">${icon('plus')}</button></h3>${its.map((i) => item(i)).join('') || '<p class="muted sm">—</p>'}</div>`;
    })
    .join('')}</div>`;
}

function monthHTML(ref) {
  const first = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const start = startOfWeek(first);
  const end = addDays(start, 42);
  const all = collect(start, end, cState);
  const today = dayKey();
  let cells = '';
  for (let d = new Date(start); d < end; d = addDays(d, 1)) {
    const k = dayKey(d);
    const its = all.filter((i) => dayKey(new Date(i.start)) === k);
    cells += `<div class="mcell ${d.getMonth() !== ref.getMonth() ? 'other' : ''} ${k === today ? 'today' : ''}" data-day="${k}"><b>${d.getDate()}</b>${its
      .slice(0, 3)
      .map((i) => item(i, { compact: true }))
      .join('')}${its.length > 3 ? `<span class="more-n">+${its.length - 3}</span>` : ''}${its.length ? `<i class="dots">${its.length}</i>` : ''}</div>`;
  }
  return `<div class="month"><div class="mhead">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((x) => `<span>${x}</span>`).join('')}</div><div class="mgrid">${cells}</div></div>`;
}

export function calendarPage(el) {
  const s = cState;
  const now = new Date();
  let body = '';
  let title = '';
  if (s.mode === 'today') {
    const d = addDays(now, s.offset);
    title = fmtLongDate(d);
    body = dayList(collect(new Date(d.setHours(0, 0, 0, 0)), addDays(d, 1), s), 'Không có lịch trong ngày.');
  } else if (s.mode === 'week') {
    const st = addDays(startOfWeek(now), 7 * s.offset);
    title = `Tuần ${fmtDate(st)} – ${fmtDate(addDays(st, 6))}`;
    body = weekHTML(st);
  } else if (s.mode === 'month') {
    const ref = new Date(now.getFullYear(), now.getMonth() + s.offset, 1);
    title = `Tháng ${ref.getMonth() + 1}/${ref.getFullYear()}`;
    body = monthHTML(ref);
  } else if (s.mode === 'upcoming') {
    title = '30 ngày tới';
    const all = collect(new Date(new Date().setHours(0, 0, 0, 0)), addDays(now, 30), s);
    const byDay = new Map();
    for (const i of all) (byDay.get(dayKey(new Date(i.start))) || byDay.set(dayKey(new Date(i.start)), []).get(dayKey(new Date(i.start)))).push(i);
    body = [...byDay.entries()].map(([k, its]) => `<section class="card"><div class="card-h"><h2>${WD[parseDay(k).getDay()]} ${fmtDate(k)}</h2></div>${dayList(its)}</section>`).join('') || '<p class="empty">Không có lịch trong 30 ngày tới.</p>';
  } else if (s.mode === 'type') {
    title = 'Theo loại công việc · 60 ngày (từ 7 ngày trước)';
    const all = collect(addDays(now, -7), addDays(now, 53), s);
    body = GROUP_KEYS.map((g) => [g, all.filter((i) => i.group === g)])
      .filter(([, a]) => a.length)
      .map(([g, a]) => `<section class="card"><div class="card-h"><h2><i class="sw g-${g}"></i>${esc(CAL_GROUP[g])} <span class="cnt">${a.length}</span></h2></div>${dayList(a.map((x) => ({ ...x, title: fmtDate(x.start) + ' · ' + x.title })))}</section>`)
      .join('') || '<p class="empty">Không có lịch.</p>';
  } else if (s.mode === 'project') {
    title = 'Theo dự án · 90 ngày (từ 30 ngày trước)';
    const projects = store.all('project').sort((a, b) => (a.code || '').localeCompare(b.code || ''));
    const pick = `<select class="inp sm" data-proj><option value="">— Chọn dự án —</option>${projects.map((p) => `<option value="${p.id}" ${s.project === p.id ? 'selected' : ''}>${esc(p.code || p.name)} ${esc((p.name || '').slice(0, 60))}</option>`).join('')}</select>`;
    body = pick + (s.project ? dayList(collect(addDays(now, -30), addDays(now, 60), s).map((x) => ({ ...x, title: fmtDate(x.start) + ' · ' + x.title })), 'Chưa có lịch gắn với dự án này.') : '<p class="empty">Chọn một dự án để xem lịch làm việc, mốc tiến độ và thời hạn liên quan.</p>');
  }
  const hidden = new Set(store.getSettings().calHidden || []);
  const gst = auth.status();
  el.innerHTML = `${header('Lịch công tác', {
    sub: `${esc(title)} · Google: ${esc(gst.text)}`,
    actions: `${gst.state === 'da_ket_noi' ? `<button class="btn" data-sync>${icon('sync')} Đồng bộ Google</button>` : `<a class="btn" href="#/google">${icon('google')} Kết nối Google</a>`}<button class="btn primary" data-new>${icon('plus')} Thêm lịch</button>`,
  })}
  <div class="toolbar">
    <div class="seg" data-seg>${[['today', 'Hôm nay'], ['week', 'Tuần'], ['month', 'Tháng'], ['upcoming', 'Sắp tới'], ['project', 'Theo dự án'], ['type', 'Theo loại']].map(([k, l]) => `<button class="${s.mode === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
    ${['today', 'week', 'month'].includes(s.mode) ? `<div class="seg"><button data-nav-off="-1" title="Trước">‹</button><button data-nav-off="0">Hiện tại</button><button data-nav-off="1" title="Sau">›</button></div>` : ''}
  </div>
  <details class="groups"><summary>Nhóm lịch hiển thị (${GROUP_KEYS.length - hidden.size}/${GROUP_KEYS.length})</summary><div class="chips">${GROUP_KEYS.map((g) => `<label class="chip g-${g} ${hidden.has(g) ? '' : 'on'}"><input type="checkbox" data-grp="${g}" ${hidden.has(g) ? '' : 'checked'}><i class="sw g-${g}"></i>${esc(CAL_GROUP[g])}</label>`).join('')}</div></details>
  <div class="cal-body">${body}</div>`;
  el.querySelector('[data-seg]').onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    s.mode = b.dataset.v;
    s.offset = 0;
    calendarPage(el);
  };
  el.querySelectorAll('[data-nav-off]').forEach((b) => (b.onclick = () => ((s.offset = Number(b.dataset.navOff) === 0 ? 0 : s.offset + Number(b.dataset.navOff)), calendarPage(el))));
  el.querySelectorAll('[data-grp]').forEach(
    (c) =>
      (c.onchange = async () => {
        const h = new Set(store.getSettings().calHidden || []);
        c.checked ? h.delete(c.dataset.grp) : h.add(c.dataset.grp);
        await store.setSettings({ calHidden: [...h] });
        calendarPage(el);
        el.querySelector('details.groups').open = true;
      })
  );
  el.querySelector('[data-proj]')?.addEventListener('change', (e) => ((s.project = e.target.value), calendarPage(el)));
  el.querySelector('[data-new]').onclick = () => newEventDialog();
  el.querySelectorAll('[data-add-day]').forEach((b) => (b.onclick = () => newEventDialog({ day: b.dataset.addDay })));
  el.querySelectorAll('.mcell[data-day]').forEach((c) =>
    c.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      s.mode = 'today';
      s.offset = Math.round((parseDay(c.dataset.day) - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000);
      calendarPage(el);
    })
  );
  el.querySelector('[data-sync]')?.addEventListener('click', () => runSync(() => calendarPage(el)));
}

export async function runSync(after) {
  const { syncCalendar, summary } = await import('../google/calendar.js');
  toast('Đang đồng bộ lịch Google…');
  try {
    const r = await syncCalendar();
    toast(summary(r) + (r.conflicts ? ' – xem mục Xung đột lịch' : ''), r.errors.length || r.conflicts ? 'err' : '');
  } catch (e) {
    toast(auth.errMsg(e), 'err');
  }
  after && after();
}

/** Hộp thoại tạo lịch nhanh */
export function newEventDialog({ day = '', kind = 'hop', projectId = '' } = {}) {
  const d = day ? parseDay(day) : new Date();
  if (!day) d.setMinutes(0, 0, 0), d.setHours(d.getHours() + 1);
  else d.setHours(8, 0, 0, 0);
  const st = toLocalInput(d.toISOString());
  const en = toLocalInput(new Date(d.getTime() + 3600000).toISOString());
  const google = !!auth.cfg().clientId;
  const defSync = google && auth.cfg().defaultSync !== false;
  const m = modal(
    'Thêm lịch',
    `<form class="stack" data-f>
    <label class="lbl">Tên sự kiện<input class="inp" name="title" required placeholder="VD: Làm việc với Ban QLDA về hồ sơ quyết toán"></label>
    <div class="grid2"><label class="lbl">Loại<select class="inp" name="kind">${Object.entries(MEETING_KIND).map(([k, l]) => `<option value="${k}" ${k === kind ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="lbl">Trạng thái<select class="inp" name="evStatus">${Object.entries(EVENT_STATUS).filter(([k]) => k !== 'huy').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="lbl">Bắt đầu<input class="inp" type="datetime-local" name="start" value="${st}" required></label>
    <label class="lbl">Kết thúc<input class="inp" type="datetime-local" name="end" value="${en}"></label></div>
    <label class="lbl">Địa điểm<input class="inp" name="location"></label>
    <label class="check"><input type="checkbox" name="syncGoogle" ${defSync ? 'checked' : ''} ${google ? '' : 'disabled'}> Đồng bộ sang Google Calendar${google ? '' : ' (chưa cấu hình kết nối Google)'}</label>
    <div class="actions"><button type="button" class="btn" data-close>Hủy</button><button class="btn primary">Tạo và mở chi tiết</button></div></form>`
  );
  const f = m.querySelector('[data-f]');
  setTimeout(() => f.title.focus(), 30);
  f.onsubmit = (e) => {
    e.preventDefault();
    const r = store.create('meeting', {
      title: f.title.value.trim(),
      kind: f.kind.value,
      evStatus: f.evStatus.value,
      start: fromLocalInput(f.start.value),
      end: fromLocalInput(f.end.value),
      location: f.location.value.trim(),
      syncGoogle: f.syncGoogle.checked,
      projectIds: projectId ? [projectId] : [],
    });
    m.close();
    location.hash = `#/meeting/${r.id}`;
  };
}

// ---------- Chi tiết sự kiện Google (chưa gắn vào Sổ) ----------
export function geventDetail(el, { id }) {
  const g = store.get(decodeURIComponent(id || ''));
  if (!g || g.type !== 'gevent') return notFound(el);
  if (g.deleted) {
    const m = store.all('meeting').find((x) => x.gcal?.id === g.eventId);
    if (m) return void (location.hash = `#/meeting/${m.id}`);
  }
  el.innerHTML = `${header(g.title || 'Sự kiện Google', { back: '#/calendar', sub: `Sự kiện trên Google Calendar · ${esc(g.calendarId)}` })}
  <div class="card"><dl class="kv">
    <dt>Thời gian</dt><dd>${g.allDay ? fmtDate(g.start) + ' (cả ngày)' : `${fmtDateTime(g.start)} – ${fmtTime(g.end)}`}</dd>
    ${g.location ? `<dt>Địa điểm</dt><dd>${esc(g.location)}</dd>` : ''}
    ${g.recurring ? '<dt>Lặp lại</dt><dd>Một lần của sự kiện định kỳ</dd>' : ''}
    ${g.fromSo ? '<dt>Nguồn</dt><dd>Tạo từ Sổ công tác trên thiết bị khác</dd>' : ''}
  </dl>${g.description ? `<h3>Mô tả trên Google</h3><div class="pre gdesc">${esc(g.description.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))}</div>` : ''}</div>
  <p class="hint-box">Đây là bản đọc từ Google Calendar. Bấm <b>Ghi biên bản / gắn vào Sổ</b> để ghi chép, gắn dự án, tài liệu, tạo nhiệm vụ sau họp. Sổ chỉ liên kết với sự kiện này – không tạo sự kiện mới trên Google.</p>
  <div class="actions left"><label class="lbl inline">Loại<select class="inp sm" data-kind>${Object.entries(MEETING_KIND).filter(([k]) => !AGENDA_ONLY_KINDS.includes(k)).map(([k, l]) => `<option value="${k}" ${k === (['giao_ban', 'kiem_tra', 'cdt', 'nha_thau'].includes(inferGroup(g.title)) ? { giao_ban: 'giao_ban', kiem_tra: 'kiem_tra', cdt: 'lam_viec_cdt', nha_thau: 'lam_viec_nt' }[inferGroup(g.title)] : 'hop') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <button class="btn primary" data-adopt>${icon('meeting')} Ghi biên bản / gắn vào Sổ</button>
  ${g.htmlLink ? `<a class="btn" href="${esc(g.htmlLink)}" target="_blank" rel="noopener">Mở trên Google Calendar</a>` : ''}</div>`;
  el.querySelector('[data-adopt]').onclick = async () => {
    const { adopt } = await import('../google/calendar.js');
    const m = adopt(g.id, el.querySelector('[data-kind]').value);
    location.hash = `#/meeting/${m.id}`;
  };
}

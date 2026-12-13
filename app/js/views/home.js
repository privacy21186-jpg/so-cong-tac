// Phân hệ 1: TRANG CHỦ – BẢNG ĐIỀU HÀNH CÁ NHÂN
import * as store from '../store.js';
import { esc, dayKey, addDays, fmtLongDate, fmtTime, truncate } from '../util.js';
import { titleOf, PROJECT_ATTN, TYPES } from '../schema.js';
import { icon, hrefOf } from '../ui.js';
import { list, section, isOpen, byDue, byUpdated, linkedTo, dueLabel } from './common.js';
import { newMeeting } from './meetings.js';
import { collect, dayList, newEventDialog } from './calendar.js';
import * as S from '../google/sheets.js';
import * as auth from '../google/auth.js';
import { isSafeUrl, norm } from '../util.js';

/** Thống kê dự án: ưu tiên dữ liệu chính thức (Dashboard), nếu chưa có thì theo danh mục trong Sổ */
function projectStats() {
  const off = S.rows('projects');
  const src = off.length ? 'Dashboard' : 'Sổ';
  const items = off.length
    ? off.map((r) => ({ phase: S.col(r, 'Giai đoạn hiện tại'), risk: norm(S.col(r, 'Mức rủi ro')), warn: norm(S.col(r, 'Cảnh báo tiến độ') + ' ' + S.col(r, 'Cảnh báo giải ngân')), code: S.col(r, 'Mã dự án') }))
    : store.all('project').map((p) => ({ phase: p.phase, risk: '', warn: '', code: p.code, attention: p.attention }));
  const local = new Map(store.all('project').map((p) => [p.code, p]));
  const n = { total: items.length, chuan_bi: 0, thuc_hien: 0, hoan_thanh: 0, khac: 0, issue: 0 };
  for (const i of items) {
    n[S.phaseGroup(i.phase)]++;
    if (/do|vang|cao/.test(i.risk) || /cham|nguy co|qua han/.test(i.warn) || i.attention || local.get(i.code)?.attention) n.issue++;
  }
  return { n, src };
}

/** Thông tin cần chú ý từ Dashboard và Sổ */
function attention(today) {
  const week = dayKey(addDays(new Date(), -7));
  const in14 = dayKey(addDays(new Date(), 14));
  const out = [];
  for (const r of S.rows('docs')) {
    const d = S.toDay(S.col(r, 'Ngày nhận')) || S.toDay(S.col(r, 'Ngày cập nhật'));
    const st = norm(S.col(r, 'Trạng thái xử lý'));
    if ((d && d >= week) || (st && !/da xu ly|luu/.test(st))) out.push({ k: 'Văn bản mới', t: `${S.col(r, 'Số hiệu')} – ${S.col(r, 'Trích yếu')}`, href: '#/google/dash/docs', m: S.col(r, 'Trạng thái xử lý') });
  }
  for (const d of store.all('doc').filter((x) => x.study)) out.push({ k: 'Hồ sơ cần nghiên cứu', t: titleOf(d), href: `#/doc/${d.id}` });
  for (const r of S.rows('tasks')) {
    const d = S.toDay(S.col(r, 'Ngày giao')) || S.toDay(S.col(r, 'Ngày cập nhật'));
    if (d && d >= week && !S.isOfficialDone(S.col(r, 'Trạng thái'))) out.push({ k: 'Nhiệm vụ mới', t: `${S.col(r, 'Mã nhiệm vụ')}: ${S.col(r, 'Nội dung nhiệm vụ')}`, href: '#/google/dash/tasks', m: S.col(r, 'Cảnh báo thời hạn') });
  }
  for (const r of S.rows('progress')) {
    const d = S.toDay(S.col(r, 'Hoàn thành theo KH'));
    if (d && d >= today && d <= in14 && !S.col(r, 'Hoàn thành thực tế')) out.push({ k: 'Mốc tiến độ', t: `${S.col(r, 'Mã dự án')}: ${S.col(r, 'Nội dung mốc')} (${d.split('-').reverse().join('/')})`, href: '#/google/dash/progress', m: S.col(r, 'Cảnh báo tiến độ') });
  }
  for (const r of S.rows('issues')) {
    const st = norm(S.col(r, 'Trạng thái'));
    if (/^co|can/.test(norm(S.col(r, 'Cần xin ý kiến lãnh đạo'))) && !/da xu ly|dong/.test(st)) out.push({ k: 'Cần báo cáo, tham mưu', t: `${S.col(r, 'Mã VM')}: ${S.col(r, 'Nội dung vướng mắc')}`, href: '#/google/dash/issues', m: S.col(r, 'Mức độ') });
  }
  return out;
}

let clockT;
const fmtWd = (iso) => `${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(iso).getDay()]} ${new Date(iso).getDate()}/${new Date(iso).getMonth() + 1}`;
export function homePage(el) {
  const today = dayKey();
  const tasks = store.all('task');
  const dirs = store.all('directive');
  const meetings = store.all('meeting');
  const open = [...tasks.filter(isOpen), ...dirs.filter(isOpen)];
  const d0 = new Date(new Date().setHours(0, 0, 0, 0));
  const calToday = collect(d0, addDays(d0, 1));
  const calNext = collect(addDays(d0, 1), addDays(d0, 8));
  const nowIso = new Date().toISOString();
  const MEET = ['hop', 'giao_ban', 'cdt', 'nha_thau', 'kiem_tra', 'ca_nhan', 'google'];
  const soon = collect(d0, addDays(d0, 8)).filter((i) => !i.allDay && MEET.includes(i.group) && (i.end || i.start) >= nowIso && i.status !== 'huy').slice(0, 5);
  const waiting = open.filter((r) => ['cho_y_kien', 'cho_ho_so'].includes(r.status) || r.followUp);
  const st = projectStats();
  const attn2 = attention(today);
  const g = auth.cfg();
  const quick = [
    [g.sheetUrl, 'Dashboard đầu tư công', true],
    [g.driveRootUrl, 'Google Drive – hồ sơ', true],
    ['https://calendar.google.com/', 'Google Calendar', true],
    ['#/projects', 'Danh mục dự án'],
    ['#/google/dash/docs', 'Sổ văn bản'],
    ['#/journal', 'Sổ công tác (nhật ký)'],
    ['#/meetings', 'Nhật ký họp – làm việc'],
    ['#/drive', 'Tra cứu hồ sơ'],
    ['#/calendar', 'Lịch công tác'],
  ].filter(([u]) => u && (u.startsWith('#') || isSafeUrl(u)));
  const due = (r) => r.due || r.deadline || '';
  const overdue = open.filter((r) => due(r) && due(r) < today).sort(byDue);
  const dueSoon = open.filter((r) => due(r) && due(r) >= today && due(r) <= dayKey(addDays(new Date(), 3))).sort(byDue);
  const tracking = dirs.filter(isOpen).sort(byDue);
  const attn = store.all('project').filter((p) => p.attention);
  const advise = [
    ...store.all('plog').filter((r) => !r.resolved && ['tham_muu', 'vuong_mac'].includes(r.kind)),
    ...tasks.filter((t) => isOpen(t) && t.source === 'nghien_cuu'),
    ...dirs.filter((d) => isOpen(d) && d.kind === 'tham_muu'),
  ].sort(byUpdated);
  const recent = store
    .all()
    .filter((r) => !['project', 'journal', 'conflict', 'aidraft'].includes(r.type))
    .sort(byUpdated)
    .slice(0, 8);
  const inbox = store.all('note').filter((n) => n.inbox).length;
  const conflicts = store.all('conflict').length;

  // Bảng việc 5 cột
  const weekAgo = addDays(new Date(), -7).toISOString();
  const board = [
    ['Cần làm hôm nay', open.filter((r) => due(r) && due(r) <= today)],
    ['Đang xử lý', open.filter((r) => r.status === 'dang')],
    ['Chờ ý kiến / hồ sơ', open.filter((r) => ['cho_y_kien', 'cho_ho_so'].includes(r.status))],
    ['Cần đôn đốc', open.filter((r) => r.followUp)],
    ['Đã hoàn thành (7 ngày)', [...tasks, ...dirs].filter((r) => r.status === 'xong' && (r.completedAt || r.updatedAt) >= weekAgo)],
  ];
  const mini = (r) => `<a class="mini" href="${hrefOf(r)}"><span>${esc(truncate(titleOf(r), 80))}</span>${r.status !== 'xong' ? dueLabel(due(r)) : ''}</a>`;

  el.innerHTML = `<div class="home">
  <header class="home-h"><div><h1 data-clock>${fmtTime(new Date())}</h1><p class="sub">${fmtLongDate()}</p></div>
    <div class="quick-actions">
      <button class="btn primary" data-act="quick">${icon('quick')} Ghi nhanh</button>
      <button class="btn" data-act="meeting">${icon('meeting')} Họp mới</button>
      <button class="btn" data-act="event">${icon('calendar')} Thêm lịch</button>
      <button class="btn" data-act="task">${icon('task')} Nhiệm vụ</button>
      <button class="btn" data-act="directive">${icon('briefing')} Chỉ đạo</button>
      <a class="btn" href="#/journal">${icon('journal')} Nhật ký hôm nay</a>
    </div></header>
  ${conflicts ? `<a class="alert" href="#/conflicts">${icon('alert')} Có ${conflicts} xung đột đồng bộ cần xem xét</a>` : ''}
  ${inbox ? `<a class="alert info" href="#/inbox">${icon('inbox')} ${inbox} ghi nhanh chưa phân loại</a>` : ''}
  <div class="board">${board
    .map(([t, a]) => `<div class="board-col"><h3>${t} <span class="cnt">${a.length}</span></h3>${a.slice(0, 6).map(mini).join('') || '<p class="muted sm">—</p>'}${a.length > 6 ? `<a class="muted sm" href="#/tasks">+ ${a.length - 6} việc khác</a>` : ''}</div>`)
    .join('')}</div>
  <div class="home-grid">
    <div>
      ${section('Lịch làm việc hôm nay', dayList(calToday, 'Không có lịch hôm nay.'), { count: calToday.length, more: '<a class="more" href="#/calendar">Lịch</a>' })}
      ${section('Cuộc họp sắp diễn ra', dayList(soon.map((i) => ({ ...i, title: (dayKey(new Date(i.start)) === today ? '' : fmtWd(i.start) + ' · ') + i.title })), 'Không có cuộc họp sắp tới.'), { count: soon.length })}
      ${overdue.length ? section('Quá hạn', list(overdue), { count: overdue.length, cls: 'warn' }) : ''}
      ${section('Đến hạn trong 3 ngày', list(dueSoon, { empty: 'Không có việc đến hạn.' }), { count: dueSoon.length })}
      ${waiting.length ? section('Đang chờ phối hợp / ý kiến / hồ sơ', list(waiting.sort(byDue).slice(0, 8)), { count: waiting.length }) : ''}
      ${section('Chỉ đạo đang theo dõi', list(tracking.slice(0, 8), { empty: 'Không có nội dung chỉ đạo đang theo dõi.' }), { count: tracking.length, more: '<a class="more" href="#/briefings">Tất cả</a>' })}
    </div>
    <div>
      ${section('Lịch công tác 7 ngày tới', dayList(calNext.map((i) => ({ ...i, title: fmtWd(i.start) + ' · ' + i.title })), 'Chưa có lịch.'), { count: calNext.length, more: '<a class="more" href="#/calendar">Tuần</a>' })}
      ${section(
        'Quản lý dự án',
        `<div class="stats">${[['total', 'Tổng số dự án'], ['chuan_bi', 'Chuẩn bị đầu tư'], ['thuc_hien', 'Đang thực hiện'], ['hoan_thanh', 'Đã hoàn thành'], ['issue', 'Có vấn đề cần theo dõi']].map(([k, l]) => `<a class="stat ${k === 'issue' && st.n.issue ? 'warn' : ''}" href="${st.src === 'Dashboard' ? '#/google/dash/projects' : '#/projects'}"><b>${st.n[k]}</b><span>${l}</span></a>`).join('')}</div><p class="muted sm">Nguồn: ${st.src === 'Dashboard' ? 'Dashboard (bản chụp ' + (S.snapshot()?.fetchedAt ? new Date(S.snapshot().fetchedAt).toLocaleString('vi-VN') : '') + ')' : 'danh mục trong Sổ'}</p>`,
        {}
      )}
      ${attn2.length ? section('Thông tin cần chú ý', `<div class="list">${attn2.slice(0, 10).map((a) => `<a class="row" href="${a.href}"><div class="row-main"><span class="type">${esc(a.k)}</span><span class="row-t">${esc(truncate(a.t, 140))}</span></div><div class="row-m">${a.m ? `<span class="muted">${esc(a.m)}</span>` : ''}</div></a>`).join('')}</div>`, { count: attn2.length }) : ''}
      ${section('Truy cập nhanh', `<div class="quick-links">${quick.map(([u, l, ext]) => `<a class="btn" href="${esc(u)}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${esc(l)}</a>`).join('')}</div>`, {})}
      ${section(
        'Dự án cần chú ý',
        attn.length
          ? `<div class="list">${attn
              .map((p) => {
                const n = linkedTo(p.id, 'projectIds').filter((r) => (r.type === 'task' && isOpen(r)) || (r.type === 'plog' && !r.resolved && r.kind !== 'nhat_ky')).length;
                return `<a class="row" href="#/project/${p.id}"><div class="row-main"><span class="row-t"><b class="code">${esc(p.code)}</b> ${esc(p.name)}</span></div><div class="row-m"><span class="badge ${p.attention === 'khan' ? 'over' : 'follow'}">${PROJECT_ATTN[p.attention]}</span><span class="muted">${n} việc/vấn đề mở</span></div></a>`;
              })
              .join('')}</div>`
          : '<p class="empty">Không có dự án được đánh dấu cần chú ý.</p>',
        { count: attn.length, more: '<a class="more" href="#/projects">Danh mục</a>' }
      )}
      ${section('Vấn đề cần tham mưu', list(advise.slice(0, 8), { showType: true, empty: 'Không có.' }), { count: advise.length })}
      ${section('Ghi chép gần đây', list(recent, { showType: true }), {})}
    </div>
  </div></div>`;
  el.querySelector('[data-act="quick"]').onclick = () => window.dispatchEvent(new CustomEvent('quick-note'));
  el.querySelector('[data-act="meeting"]').onclick = () => newMeeting('hop');
  el.querySelector('[data-act="event"]').onclick = () => newEventDialog();
  el.querySelector('[data-act="task"]').onclick = () => (location.hash = `#/task/${store.create('task').id}`);
  el.querySelector('[data-act="directive"]').onclick = () => (location.hash = `#/directive/${store.create('directive').id}`);
  clearInterval(clockT);
  clockT = setInterval(() => {
    const c = document.querySelector('[data-clock]');
    if (!c) return clearInterval(clockT);
    c.textContent = fmtTime(new Date());
  }, 10000);
}
export { TYPES };

// Phân hệ 1: TRANG CHỦ – BẢNG ĐIỀU HÀNH CÁ NHÂN
import * as store from '../store.js';
import { esc, dayKey, addDays, fmtLongDate, fmtTime, truncate } from '../util.js';
import { titleOf, PROJECT_ATTN, TYPES } from '../schema.js';
import { icon, hrefOf } from '../ui.js';
import { list, section, isOpen, byDue, byUpdated, linkedTo, dueLabel } from './common.js';
import { newMeeting } from './meetings.js';

let clockT;
export function homePage(el) {
  const today = dayKey();
  const tasks = store.all('task');
  const dirs = store.all('directive');
  const meetings = store.all('meeting');
  const open = [...tasks.filter(isOpen), ...dirs.filter(isOpen)];
  const mToday = meetings.filter((m) => m.start && dayKey(new Date(m.start)) === today).sort((a, b) => a.start.localeCompare(b.start));
  const in7 = dayKey(addDays(new Date(), 7));
  const mNext = meetings.filter((m) => m.start && dayKey(new Date(m.start)) > today && dayKey(new Date(m.start)) <= in7).sort((a, b) => a.start.localeCompare(b.start));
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
      ${section('Lịch công tác hôm nay', list(mToday, { empty: 'Không có lịch họp, làm việc hôm nay.' }), { count: mToday.length, more: '<a class="more" href="#/meetings">Tất cả</a>' })}
      ${overdue.length ? section('Quá hạn', list(overdue), { count: overdue.length, cls: 'warn' }) : ''}
      ${section('Đến hạn trong 3 ngày', list(dueSoon, { empty: 'Không có việc đến hạn.' }), { count: dueSoon.length })}
      ${section('Chỉ đạo đang theo dõi', list(tracking.slice(0, 8), { empty: 'Không có nội dung chỉ đạo đang theo dõi.' }), { count: tracking.length, more: '<a class="more" href="#/briefings">Tất cả</a>' })}
    </div>
    <div>
      ${section('Sắp tới (7 ngày)', list(mNext, { empty: 'Chưa có lịch.' }), { count: mNext.length })}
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

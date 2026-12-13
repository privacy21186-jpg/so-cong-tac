// Thành phần trang dùng chung giữa các phân hệ
import * as store from '../store.js';
import { esc, fmtDate, fmtDateTime, relDays, truncate, firstLine } from '../util.js';
import { titleOf, TYPES, STATUS, PRIORITY, OPEN_STATUSES } from '../schema.js';
import { icon, hrefOf, statusBadge, badge, projectCodes, confirmBox, toast } from '../ui.js';

export function header(title, { sub = '', actions = '', back = '' } = {}) {
  return `<header class="page-h">
    ${back ? `<a class="icon-btn back" href="${back}" title="Quay lại">${icon('back')}</a>` : ''}
    <div class="page-t"><h1>${esc(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
    <div class="page-a">${actions}</div></header>`;
}

export function dueLabel(day) {
  if (!day) return '';
  const n = relDays(day);
  const cls = n < 0 ? 'over' : n === 0 ? 'today' : n <= 3 ? 'soon' : '';
  const txt = n < 0 ? `Quá hạn ${-n} ngày` : n === 0 ? 'Hạn hôm nay' : n === 1 ? 'Hạn ngày mai' : 'Hạn ' + fmtDate(day);
  return `<span class="due ${cls}">${txt}</span>`;
}

/** Một dòng trong danh sách */
export function row(r, { showType = false, extra = '' } = {}) {
  let meta = '';
  switch (r.type) {
    case 'task':
      meta = `${statusBadge(r.status)}${r.priority === 'cao' ? badge('Ưu tiên cao', 'hi') : ''}${r.status !== 'xong' ? dueLabel(r.due) : ''}${
        ['lanh_dao', 'ket_luan'].includes(r.source) ? badge('Được giao', 'assigned') : ''
      }${r.followUp ? badge('Cần đôn đốc', 'follow') : ''}`;
      break;
    case 'directive':
      meta = `${badge(kindLabel(r), 'k-' + r.kind)}${statusBadge(r.status)}${r.status !== 'xong' ? dueLabel(r.deadline) : ''}${r.by ? `<span class="muted">${esc(r.by)}</span>` : ''}`;
      break;
    case 'meeting':
      meta = `<span class="muted">${fmtDateTime(r.start)}${r.location ? ' · ' + esc(r.location) : ''}</span>`;
      break;
    case 'doc':
      meta = `<span class="muted">${esc(r.number)}${r.date ? ' · ' + fmtDate(r.date) : ''}${r.issuer ? ' · ' + esc(r.issuer) : ''}</span>${r.study ? badge('Cần nghiên cứu', 'follow') : ''}`;
      break;
    case 'note':
      meta = `<span class="muted">${fmtDateTime(r.createdAt)}</span>${r.inbox ? badge('Chưa phân loại', 'inbox') : ''}`;
      break;
    case 'insight':
      meta = `${r.important ? badge('Quan trọng', 'hi') : ''}<span class="muted">${fmtDate(r.createdAt)}</span>`;
      break;
    case 'plog':
      meta = `<span class="muted">${fmtDate(r.date)}</span>${!r.resolved && ['van_de', 'vuong_mac', 'kiem_tra', 'tham_muu'].includes(r.kind) ? badge('Chưa giải quyết', 'follow') : ''}`;
      break;
    default:
      meta = `<span class="muted">${fmtDate(r.updatedAt)}</span>`;
  }
  return `<a class="row ${r.type === 'task' && r.status === 'xong' ? 'done' : ''}" href="${hrefOf(r)}">
    <div class="row-main">${showType ? `<span class="type">${esc(TYPES[r.type])}</span>` : ''}<span class="row-t">${esc(truncate(titleOf(r), 140))}</span>
    ${r.type === 'note' || r.type === 'insight' || r.type === 'plog' ? `<span class="row-x">${esc(truncate((r.text || r.content || '').split('\n').slice(r.type === 'note' ? 1 : 0).join(' '), 160))}</span>` : ''}</div>
    <div class="row-m">${meta}${projectCodes(r)}${extra}</div></a>`;
}

import { DIRECTIVE_KIND } from '../schema.js';
const kindLabel = (r) => DIRECTIVE_KIND[r.kind] || '';

export function list(items, opts = {}) {
  if (!items.length) return `<p class="empty">${esc(opts.empty || 'Chưa có nội dung.')}</p>`;
  return `<div class="list">${items.map((r) => row(r, opts)).join('')}</div>`;
}

export function section(title, body, { count, more = '', cls = '' } = {}) {
  return `<section class="card ${cls}"><div class="card-h"><h2>${esc(title)}${count != null ? ` <span class="cnt">${count}</span>` : ''}</h2>${more}</div>${body}</section>`;
}

/** Khung trang chi tiết: tiêu đề, trạng thái lưu, nút xóa */
export function detailFooter(r) {
  return `<footer class="detail-f muted">Tạo ${fmtDateTime(r.createdAt)} · Sửa lần cuối ${fmtDateTime(r.updatedAt)}
    ${r.deleted ? ' · <b>Đang trong thùng rác</b>' : ''}</footer>`;
}

export function deleteButton(r) {
  return r.deleted
    ? `<button class="btn" data-restore>${icon('back')} Khôi phục</button>`
    : `<button class="btn ghost danger" data-delete title="Chuyển vào thùng rác">${icon('trash')}</button>`;
}

export function wireDelete(el, r, backHref) {
  const d = el.querySelector('[data-delete]');
  if (d)
    d.onclick = async () => {
      if (await confirmBox(`Chuyển "${firstLine(titleOf(r), 80)}" vào thùng rác?\nCó thể khôi phục lại trong mục Cài đặt › Thùng rác.`, { ok: 'Chuyển vào thùng rác', danger: true })) {
        store.remove(r.id);
        toast('Đã chuyển vào thùng rác');
        location.hash = backHref;
      }
    };
  const rs = el.querySelector('[data-restore]');
  if (rs)
    rs.onclick = () => {
      store.restore(r.id);
      toast('Đã khôi phục');
      location.reload();
    };
}

export const isOpen = (r) => OPEN_STATUSES.includes(r.status);
export const byDue = (a, b) => (a.due || a.deadline || '9999').localeCompare(b.due || b.deadline || '9999');
export const byUpdated = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '');
export const byCreated = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '');

/** Các bản ghi liên kết với một bản ghi khác */
export function linkedTo(id, field) {
  return store.all().filter((r) => (Array.isArray(r[field]) ? r[field].includes(id) : r[field] === id));
}

export { PRIORITY, STATUS };

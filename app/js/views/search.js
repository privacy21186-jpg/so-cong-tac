// TÌM KIẾM TOÀN SỔ – không phân biệt dấu tiếng Việt
import * as store from '../store.js';
import { esc, norm, fmtDate, dayKey } from '../util.js';
import { TYPES, SEARCH_FIELDS, titleOf, dateOf } from '../schema.js';
import { hrefOf, projectCodes, icon } from '../ui.js';
import { header } from './common.js';

export function search(q, { type = '', from = '', to = '', limit = 200 } = {}) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const out = [];
  for (const r of store.all()) {
    if (!SEARCH_FIELDS[r.type]) continue;
    if (type && r.type !== type) continue;
    const d = dateOf(r);
    const dk = d ? (d.length === 10 ? d : dayKey(new Date(d))) : '';
    if (from && dk < from) continue;
    if (to && dk > to) continue;
    const projText = (r.projectIds || []).map((id) => {
      const p = store.get(id);
      return p ? `${p.code} ${p.name}` : '';
    });
    const hay = norm([...SEARCH_FIELDS[r.type].map((f) => r[f]), fmtDate(dk), ...projText].join(' \n '));
    if (!terms.every((t) => hay.includes(t))) continue;
    const t = norm(titleOf(r));
    const score = terms.reduce((s, x) => s + (t.includes(x) ? 3 : 1), 0);
    out.push({ r, score, hay });
  }
  out.sort((a, b) => b.score - a.score || (b.r.updatedAt || '').localeCompare(a.r.updatedAt || ''));
  return out.slice(0, limit);
}

/** Đoạn trích chứa từ khóa, tô sáng */
function snippet(r, terms) {
  const raw = SEARCH_FIELDS[r.type].map((f) => r[f]).filter((v) => typeof v === 'string' && v).join(' · ');
  const n = norm(raw);
  let i = -1;
  for (const t of terms) {
    i = n.indexOf(t);
    if (i >= 0) break;
  }
  const start = Math.max(0, i - 60);
  let s = raw.slice(start, start + 220);
  let html = esc(s);
  // tô sáng không phân biệt dấu: dò theo bản chuẩn hóa
  const ns = norm(s);
  const marks = [];
  for (const t of terms) {
    let k = ns.indexOf(t);
    while (k >= 0) {
      marks.push([k, k + t.length]);
      k = ns.indexOf(t, k + t.length);
    }
  }
  if (marks.length) {
    marks.sort((a, b) => a[0] - b[0]);
    let res = '',
      pos = 0;
    for (const [a, b] of marks) {
      if (a < pos) continue;
      res += esc(s.slice(pos, a)) + '<mark>' + esc(s.slice(a, b)) + '</mark>';
      pos = b;
    }
    html = res + esc(s.slice(pos));
  }
  return (start > 0 ? '…' : '') + html + (start + 220 < raw.length ? '…' : '');
}

const sState = { q: '', type: '', from: '', to: '' };
export function searchPage(el, { q }) {
  if (q != null) sState.q = q;
  const s = sState;
  el.innerHTML = `${header('Tìm kiếm trong sổ')}
  <div class="toolbar"><input class="inp grow big" type="search" data-q placeholder="Từ khóa, mã DA-…, số văn bản, tên đơn vị… (không cần gõ dấu)" value="${esc(s.q)}" autofocus>
  <select class="inp sm" data-type><option value="">Mọi loại</option>${Object.entries(SEARCH_FIELDS)
    .map(([k]) => `<option value="${k}" ${s.type === k ? 'selected' : ''}>${TYPES[k]}</option>`)
    .join('')}</select>
  <label class="lbl inline">Từ <input type="date" class="inp sm" data-from value="${s.from}"></label><label class="lbl inline">đến <input type="date" class="inp sm" data-to value="${s.to}"></label></div>
  <div data-res></div>`;
  const draw = () => {
    const res = search(s.q, s);
    const terms = norm(s.q).split(/\s+/).filter(Boolean);
    el.querySelector('[data-res]').innerHTML = !s.q.trim()
      ? '<p class="empty">Nhập từ khóa để tìm trong toàn bộ sổ: ghi chép, cuộc họp, chỉ đạo, nhiệm vụ, văn bản, nhận xét, nhật ký.</p>'
      : `<p class="muted">${res.length} kết quả</p><div class="list">${res
          .map(
            ({ r }) => `<a class="row" href="${hrefOf(r)}"><div class="row-main"><span class="type">${esc(TYPES[r.type])}</span><span class="row-t">${esc(titleOf(r))}</span>
          <span class="row-x">${snippet(r, terms)}</span></div><div class="row-m"><span class="muted">${fmtDate(dateOf(r))}</span>${projectCodes(r)}</div></a>`
          )
          .join('')}</div>`;
  };
  const qi = el.querySelector('[data-q]');
  qi.oninput = () => {
    s.q = qi.value;
    history.replaceState(null, '', '#/search?q=' + encodeURIComponent(s.q));
    draw();
  };
  el.querySelector('[data-type]').onchange = (e) => {
    s.type = e.target.value;
    draw();
  };
  el.querySelector('[data-from]').onchange = (e) => {
    s.from = e.target.value;
    draw();
  };
  el.querySelector('[data-to]').onchange = (e) => {
    s.to = e.target.value;
    draw();
  };
  draw();
  setTimeout(() => qi.focus(), 30);
}
export { icon };

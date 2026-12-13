// THÀNH PHẦN GIAO DIỆN DÙNG CHUNG: biểu tượng, hộp thoại, thông báo, trường dữ liệu tự lưu, chọn liên kết
import * as store from './store.js';
import { esc, toLocalInput, fromLocalInput, norm, fmtDate, truncate, isSafeUrl } from './util.js';
import { titleOf, TYPES, STATUS, LINK_KIND } from './schema.js';

// ---------- Biểu tượng (SVG nét mảnh) ----------
const P = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  project: 'M4 20V8l8-4 8 4v12M9 20v-6h6v6M4 20h16',
  meeting: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
  briefing: 'M12 3v4M5 8h14l-1 12H6zM9 12h6M9 16h6',
  quick: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  insight: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z',
  journal: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 8h6M9 12h6M5 18a2 2 0 0 1 2-2h12',
  task: 'M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  ai: 'M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 18l-6-6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  inbox: 'M3 13h5l1 3h6l1-3h5M5 5h14l2 8v6H3v-6z',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  export: 'M12 3v12M7 8l5-5 5 5M5 21h14',
  cloud: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  calendar: 'M4 6h16v15H4zM4 10h16M9 3v5M15 3v5',
  google: 'M12 3a9 9 0 1 0 8.5 12H12v-4h9',
  folder: 'M3 6h6l2 2h10v11H3z',
  sync: 'M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a5 5 0 0 0-9 3M20 12a8 8 0 0 1-14 5l-2 2v-6h6l-2 2a5 5 0 0 0 9-3',
};
export const icon = (n, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.plus}"/></svg>`;

// ---------- Thông báo ----------
export function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}

// ---------- Hộp thoại ----------
export function modal(title, bodyHTML, { wide = false, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-h"><h3>${esc(title)}</h3><button class="icon-btn" data-close title="Đóng">${icon('close')}</button></div>
    <div class="modal-b">${bodyHTML}</div></div>`;
  const close = () => {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
    onClose && onClose();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  wrap.close = close;
  return wrap;
}

export function confirmBox(message, { ok = 'Đồng ý', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const m = modal('Xác nhận', `<p class="pre">${esc(message)}</p><div class="actions"><button class="btn" data-close>Hủy</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button></div>`, {
      onClose: () => !answered && resolve(false),
    });
    m.querySelector('[data-ok]').onclick = () => {
      answered = true;
      m.close();
      resolve(true);
    };
  });
}

export function promptBox(title, { label = '', type = 'text', value = '', placeholder = '', ok = 'Đồng ý' } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const m = modal(title, `<form class="stack"><label class="lbl">${esc(label)}<input class="inp" name="v" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="${type === 'password' ? 'new-password' : 'off'}"></label>
      <div class="actions"><button type="button" class="btn" data-close>Hủy</button><button class="btn primary">${esc(ok)}</button></div></form>`, {
      onClose: () => !answered && resolve(null),
    });
    const f = m.querySelector('form');
    setTimeout(() => f.v.focus(), 30);
    f.onsubmit = (e) => {
      e.preventDefault();
      answered = true;
      m.close();
      resolve(f.v.value);
    };
  });
}

// ---------- Trường tự lưu ----------
/**
 * fields: [{f, label, kind, options, rows, placeholder, cls, hint}]
 * kind: text | area | select | check | date | datetime | url | projects | ref:<type>
 */
export function fieldsHTML(r, fields) {
  return fields
    .map((d) => {
      const v = r[d.f];
      const id = `f-${r.id}-${d.f}`;
      const lab = d.label ? `<label class="lbl" for="${id}">${esc(d.label)}${d.hint ? ` <span class="hint">${esc(d.hint)}</span>` : ''}</label>` : '';
      const ph = esc(d.placeholder || '');
      let inner = '';
      switch (d.kind) {
        case 'area':
          inner = `<textarea id="${id}" class="inp area" data-f="${d.f}" rows="${d.rows || 3}" placeholder="${ph}" spellcheck="true">${esc(v)}</textarea>`;
          break;
        case 'select':
          inner = `<select id="${id}" class="inp" data-f="${d.f}">${Object.entries(d.options)
            .map(([k, l]) => `<option value="${esc(k)}" ${k === (v ?? '') ? 'selected' : ''}>${esc(l)}</option>`)
            .join('')}</select>`;
          break;
        case 'check':
          return `<label class="check ${d.cls || ''}"><input type="checkbox" data-f="${d.f}" ${v ? 'checked' : ''}> ${esc(d.label)}</label>`;
        case 'date':
          inner = `<input id="${id}" class="inp" type="date" data-f="${d.f}" value="${esc((v || '').slice(0, 10))}">`;
          break;
        case 'datetime':
          inner = `<input id="${id}" class="inp" type="datetime-local" data-f="${d.f}" data-kind="datetime" value="${esc(toLocalInput(v))}">`;
          break;
        case 'url':
          inner = `<div class="url-row"><input id="${id}" class="inp" type="url" inputmode="url" data-f="${d.f}" value="${esc(v)}" placeholder="${ph || 'https://drive.google.com/…'}">${
            isSafeUrl(v) ? `<a class="btn sm" href="${esc(v)}" target="_blank" rel="noopener">Mở</a>` : ''
          }</div>`;
          break;
        case 'projects':
          inner = `<div class="chips" data-chips="${d.f}" data-reftype="project"></div>`;
          break;
        case 'links':
          inner = `<div class="links" data-links="${d.f}"></div>`;
          break;
        default:
          if (d.kind && d.kind.startsWith('ref:')) {
            inner = `<div class="chips single" data-chips="${d.f}" data-reftype="${d.kind.slice(4)}"></div>`;
          } else {
            inner = `<input id="${id}" class="inp" type="text" data-f="${d.f}" value="${esc(v)}" placeholder="${ph}" autocomplete="off">`;
          }
      }
      return `<div class="field ${d.cls || ''}">${lab}${inner}</div>`;
    })
    .join('');
}

export function autoGrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.max(ta.scrollHeight + 2, 44) + 'px';
}

/** Gắn sự kiện tự lưu cho mọi [data-f] trong root, theo bản ghi id */
export function bind(root, id, { onChange } = {}) {
  root.querySelectorAll('[data-f]').forEach((el) => {
    const f = el.dataset.f;
    const val = () => {
      if (el.type === 'checkbox') return el.checked;
      if (el.dataset.kind === 'datetime') return fromLocalInput(el.value);
      return el.value;
    };
    const handler = () => {
      store.patch(id, { [f]: val() }, { quiet: true });
      if (el.tagName === 'TEXTAREA') autoGrow(el);
      onChange && onChange(f, val());
    };
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date' || el.type === 'datetime-local' ? 'change' : 'input', handler);
    if (el.tagName === 'TEXTAREA') {
      requestAnimationFrame(() => autoGrow(el));
      el.addEventListener('blur', () => store.flush());
    }
  });
  root.querySelectorAll('[data-chips]').forEach((box) => {
    renderChips(box, id, onChange);
    box.addEventListener('redraw', () => renderChips(box, id, onChange));
  });
  root.querySelectorAll('[data-links]').forEach((box) => renderLinks(box, id, onChange));
}

// ---------- Tài liệu đính kèm (đường dẫn) – phân biệt tài liệu gốc / tham khảo / ghi chú cá nhân ----------
export function renderLinks(box, id, onChange) {
  const f = box.dataset.links;
  const vals = store.get(id)?.[f] || [];
  const save = (nv) => {
    store.patch(id, { [f]: nv }, { immediate: true });
    renderLinks(box, id, onChange);
    onChange && onChange(f, nv);
  };
  box.innerHTML = `${vals
    .map(
      (l, i) => `<div class="link-row k-${esc(l.kind)}"><span class="badge lk-${esc(l.kind)}">${esc(LINK_KIND[l.kind] || 'Liên kết')}</span>
      ${isSafeUrl(l.url) ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title || l.url)}</a>` : `<span>${esc(l.title || l.url)}</span>`}
      <select class="inp sm" data-lk="${i}" aria-label="Loại tài liệu">${Object.entries(LINK_KIND).map(([k, v]) => `<option value="${k}" ${k === l.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <button type="button" class="x" data-lrm="${i}" title="Bỏ liên kết (không xóa tài liệu gốc)">×</button></div>`
    )
    .join('')}
    <div class="link-add"><input class="inp" data-lurl placeholder="Dán đường dẫn tài liệu (Drive, web…)" inputmode="url">
    <select class="inp sm" data-lkind>${Object.entries(LINK_KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <button type="button" class="btn sm" data-ladd>Thêm</button><button type="button" class="btn sm" data-ldrive>Chọn từ Drive</button></div>`;
  box.querySelector('[data-ladd]').onclick = () => {
    const url = box.querySelector('[data-lurl]').value.trim();
    if (!isSafeUrl(url)) return toast('Đường dẫn phải bắt đầu bằng https://', 'err');
    save([...vals, { url, title: '', kind: box.querySelector('[data-lkind]').value }]);
  };
  box.querySelector('[data-ldrive]').onclick = async () => {
    const { pickDriveFile } = await import('./views/google.js');
    const file = await pickDriveFile();
    if (file) save([...vals, { url: file.url, title: file.name, kind: box.querySelector('[data-lkind]').value, driveId: file.id }]);
  };
  box.querySelectorAll('[data-lrm]').forEach((b) => (b.onclick = () => save(vals.filter((_, i) => i !== Number(b.dataset.lrm)))));
  box.querySelectorAll('[data-lk]').forEach((sel) => (sel.onchange = () => save(vals.map((l, i) => (i === Number(sel.dataset.lk) ? { ...l, kind: sel.value } : l)))));
}

// ---------- Liên kết (chips) ----------
function renderChips(box, id, onChange) {
  const r = store.get(id);
  const f = box.dataset.chips;
  const type = box.dataset.reftype;
  const single = box.classList.contains('single');
  const vals = single ? (r[f] ? [r[f]] : []) : r[f] || [];
  box.innerHTML =
    vals
      .map((vid) => {
        const t = store.get(vid);
        return `<span class="chip"><a href="${hrefOf(t)}">${esc(t ? shortTitle(t) : '(đã xóa)')}</a><button type="button" class="x" data-rm="${esc(vid)}" title="Bỏ liên kết">×</button></span>`;
      })
      .join('') + (single && vals.length ? '' : `<button type="button" class="chip add" data-add>+ ${type === 'project' ? 'Gắn dự án' : 'Liên kết ' + (TYPES[type] || '').toLowerCase()}</button>`);
  box.onclick = async (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      const nv = single ? '' : vals.filter((x) => x !== rm.dataset.rm);
      store.patch(id, { [f]: nv }, { immediate: true });
      renderChips(box, id, onChange);
      onChange && onChange(f, nv);
      return;
    }
    if (e.target.closest('[data-add]')) {
      const picked = await pickRecord(type);
      if (!picked) return;
      const nv = single ? picked : [...new Set([...vals, picked])];
      store.patch(id, { [f]: nv }, { immediate: true });
      renderChips(box, id, onChange);
      onChange && onChange(f, nv);
    }
  };
}

const shortTitle = (r) => (r.type === 'project' ? r.code || r.name : truncate(titleOf(r), 50));

/** Hộp chọn bản ghi có tìm kiếm */
export function pickRecord(type, { title } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(title || `Chọn ${(TYPES[type] || '').toLowerCase()}`, `<input class="inp" placeholder="Gõ để tìm (mã DA-…, tên, số văn bản…)" data-q autocomplete="off"><div class="pick-list" data-list></div>`, {
      onClose: () => !done && resolve(null),
    });
    const q = m.querySelector('[data-q]');
    const list = m.querySelector('[data-list]');
    const draw = () => {
      const nq = norm(q.value);
      const items = store
        .all(type)
        .filter((r) => !nq || norm(titleOf(r) + ' ' + (r.owner || '') + ' ' + (r.board || '')).includes(nq))
        .sort((a, b) => (type === 'project' ? (a.code || '').localeCompare(b.code || '') : (b.updatedAt || '').localeCompare(a.updatedAt || '')))
        .slice(0, 60);
      list.innerHTML =
        items.map((r) => `<button class="pick-item" data-id="${r.id}">${esc(titleOf(r))}<small>${esc(subOf(r))}</small></button>`).join('') ||
        '<p class="muted pad">Không tìm thấy.</p>';
    };
    q.oninput = draw;
    list.onclick = (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      done = true;
      m.close();
      resolve(b.dataset.id);
    };
    draw();
    setTimeout(() => q.focus(), 30);
  });
}

export function subOf(r) {
  switch (r.type) {
    case 'project':
      return [r.owner, r.board].filter(Boolean).join(' · ');
    case 'meeting':
      return fmtDate(r.start);
    case 'task':
    case 'directive':
      return [STATUS[r.status], r.due || r.deadline ? 'Hạn ' + fmtDate(r.due || r.deadline) : ''].filter(Boolean).join(' · ');
    case 'doc':
      return [fmtDate(r.date), r.issuer].filter(Boolean).join(' · ');
    default:
      return fmtDate(r.createdAt);
  }
}

export function hrefOf(r) {
  if (!r) return '#/';
  const m = { project: 'project', meeting: 'meeting', directive: 'directive', task: 'task', note: 'note', doc: 'doc', insight: 'insight', plog: 'plog', journal: 'journal', conflict: 'conflicts', gevent: 'gevent', proposal: 'proposal' };
  if (r.type === 'journal') return `#/journal/${r.date}`;
  if (r.type === 'conflict') return '#/conflicts';
  if (r.type === 'calconflict') return '#/google/conflicts';
  if (r.type === 'gevent') return `#/gevent/${encodeURIComponent(r.id)}`;
  return `#/${m[r.type] || 'home'}/${r.id}`;
}

/** Chuỗi văn bản -> HTML; mã dự án DA-xxx thành liên kết */
export function richText(s) {
  const projects = store.all('project');
  return esc(s).replace(/\bDA-\d{2,4}\b/g, (code) => {
    const p = projects.find((x) => x.code === code);
    return p ? `<a href="#/project/${p.id}" class="code">${code}</a>` : code;
  });
}

export function badge(text, cls = '') {
  return `<span class="badge ${cls}">${esc(text)}</span>`;
}
export function statusBadge(s) {
  return badge(STATUS[s] || s, 'st-' + s);
}

export function projectCodes(r) {
  return (r.projectIds || [])
    .map((id) => store.get(id))
    .filter(Boolean)
    .map((p) => `<a class="code" href="#/project/${p.id}">${esc(p.code || p.name)}</a>`)
    .join(' ');
}

/** Phát hiện mã DA-xxx trong văn bản -> id dự án */
export function detectProjects(text) {
  const codes = new Set(String(text || '').match(/\bDA-\d{2,4}\b/g) || []);
  return store.all('project').filter((p) => codes.has(p.code)).map((p) => p.id);
}

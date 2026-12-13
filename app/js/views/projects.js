// Phân hệ 2: THEO DÕI DỰ ÁN ĐẦU TƯ CÔNG
// Thông tin nhận diện dự án là BẢN THAM CHIẾU lấy từ hệ thống quản lý chính thức (Google Sheets);
// sổ cá nhân chỉ thêm ghi chép, nhận xét, theo dõi riêng.
import * as store from '../store.js';
import { esc, fmtDate, norm, firstLine, fmtDateTime } from '../util.js';
import { PLOG_KIND, PARTY, PROJECT_ATTN, titleOf } from '../schema.js';
import { fieldsHTML, bind, icon, toast, modal, richText } from '../ui.js';
import { isSafeUrl } from '../util.js';
import { header, list, section, detailFooter, deleteButton, wireDelete, isOpen, byDue, byUpdated, linkedTo } from './common.js';
import { notFound } from './records.js';
import { officialTab, filesTab } from './google.js';
import { newEventDialog } from './calendar.js';

const pState = { q: '', filter: 'watch' };

export function projectsPage(el) {
  const s = pState;
  let items = store.all('project');
  if (s.filter === 'watch') items = items.filter((p) => p.watch);
  if (s.filter === 'attn') items = items.filter((p) => p.attention);
  if (s.q) items = items.filter((p) => norm([p.code, p.name, p.owner, p.board, p.location, p.group].join(' ')).includes(norm(s.q)));
  items.sort((a, b) => (a.code || '').localeCompare(b.code || '', 'vi', { numeric: true }));
  const openIssues = (p) => linkedTo(p.id, 'projectIds').filter((r) => (r.type === 'plog' && !r.resolved && ['van_de', 'vuong_mac', 'kiem_tra', 'tham_muu'].includes(r.kind)) || (r.type === 'task' && isOpen(r))).length;
  const last = (p) => linkedTo(p.id, 'projectIds').sort(byUpdated)[0];
  el.innerHTML = `${header('Theo dõi dự án đầu tư công', {
    sub: 'Danh mục tham chiếu từ hệ thống quản lý chính thức · sổ chỉ lưu ghi chép cá nhân',
    actions: `<button class="btn" data-import>${icon('export')} Nhập danh mục (CSV)</button><button class="btn primary" data-new>${icon('plus')} Thêm dự án</button>`,
  })}
  <div class="toolbar"><input class="inp grow" data-q placeholder="Tra cứu theo mã DA-…, tên, chủ đầu tư, Ban QLDA, địa điểm…" value="${esc(s.q)}">
  <div class="seg" data-seg>${[['watch', 'Đang theo dõi'], ['attn', 'Cần chú ý'], ['all', 'Toàn bộ danh mục']].map(([k, l]) => `<button data-v="${k}" class="${s.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
  <div class="proj-grid">${
    items
      .map((p) => {
        const l = last(p);
        const n = openIssues(p);
        return `<a class="proj ${p.attention ? 'attn-' + p.attention : ''}" href="#/project/${p.id}">
        <div class="proj-h"><span class="code">${esc(p.code || '—')}</span>${p.attention ? `<span class="badge ${p.attention === 'khan' ? 'over' : 'follow'}">${esc(PROJECT_ATTN[p.attention])}</span>` : ''}</div>
        <div class="proj-n">${esc(p.name || '(chưa đặt tên)')}</div>
        <div class="muted sm">${esc([p.board || p.owner, p.phase].filter(Boolean).join(' · '))}</div>
        <div class="proj-f"><span>${n ? `<b>${n}</b> việc/vấn đề đang mở` : 'Không có vấn đề mở'}</span><span class="muted">${l ? 'Cập nhật ' + fmtDate(l.updatedAt) : ''}</span></div></a>`;
      })
      .join('') || '<p class="empty">Không có dự án phù hợp.</p>'
  }</div>`;
  el.querySelector('[data-q]').oninput = (e) => {
    s.q = e.target.value;
    const pos = e.target.selectionStart;
    projectsPage(el);
    const q = el.querySelector('[data-q]');
    q.focus();
    q.setSelectionRange(pos, pos);
  };
  el.querySelector('[data-seg]').onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (b) {
      s.filter = b.dataset.v;
      projectsPage(el);
    }
  };
  el.querySelector('[data-new]').onclick = () => {
    const n = store.all('project').length + 1;
    const p = store.create('project', { code: 'DA-' + String(n).padStart(3, '0') });
    location.hash = `#/project/${p.id}/info`;
  };
  el.querySelector('[data-import]').onclick = importDialog;
}

const INFO_FIELDS = [
  { f: 'code', label: 'Mã dự án', placeholder: 'DA-001' },
  { f: 'attention', label: 'Mức độ chú ý (cá nhân)', kind: 'select', options: PROJECT_ATTN },
  { f: 'name', label: 'Tên dự án', cls: 'span2 big' },
  { f: 'owner', label: 'Chủ đầu tư' },
  { f: 'board', label: 'Ban QLDA' },
  { f: 'location', label: 'Địa điểm' },
  { f: 'group', label: 'Nhóm dự án' },
  { f: 'capital', label: 'Tổng mức đầu tư (tham chiếu)' },
  { f: 'period', label: 'Thời gian thực hiện' },
  { f: 'phase', label: 'Giai đoạn hiện tại' },
  { f: 'watch', label: 'Đang theo dõi', kind: 'check' },
  { f: 'sheetUrl', label: 'Liên kết dữ liệu chính thức (Google Sheets)', kind: 'url', cls: 'span2', placeholder: 'https://docs.google.com/spreadsheets/…' },
  { f: 'driveUrl', label: 'Thư mục hồ sơ (Google Drive)', kind: 'url', cls: 'span2' },
];

const TABS = [
  ['log', 'Lịch sử ghi chép'],
  ['issues', 'Vấn đề theo dõi'],
  ['meetings', 'Cuộc họp'],
  ['tasks', 'Nhiệm vụ'],
  ['directives', 'Chỉ đạo'],
  ['docs', 'Hồ sơ – văn bản'],
  ['review', 'Nhận xét, đánh giá'],
  ['official', 'Dữ liệu chính thức'],
  ['files', 'Hồ sơ Drive'],
  ['info', 'Thông tin nhận diện'],
];

export function projectDetail(el, { id, tab = 'log' }) {
  const p = store.get(id);
  if (!p || p.type !== 'project') return notFound(el);
  const linked = linkedTo(id, 'projectIds');
  const by = (t) => linked.filter((r) => r.type === t);
  const issues = by('plog').filter((r) => !r.resolved && ['van_de', 'vuong_mac', 'kiem_tra', 'tham_muu'].includes(r.kind));
  const cnt = {
    log: by('plog').length + by('note').length,
    issues: issues.length,
    meetings: by('meeting').length,
    tasks: by('task').filter(isOpen).length,
    directives: by('directive').filter(isOpen).length,
    docs: by('doc').length,
    review: by('insight').length,
  };
  let body = '';
  if (tab === 'log') {
    const logs = [...by('plog'), ...by('note')].sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    body = `<div class="composer card">
      <div class="composer-h"><select class="inp sm" data-ckind>${Object.entries(PLOG_KIND).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <select class="inp sm" data-cparty>${Object.entries(PARTY).map(([k, l]) => `<option value="${k}">${k ? 'Ý kiến: ' + l : 'Bên liên quan…'}</option>`).join('')}</select></div>
      <textarea class="inp area" data-ctext rows="3" placeholder="Ghi nhật ký làm việc với dự án… (tự động lưu)"></textarea>
      <div class="composer-f"><span class="muted sm" data-cstate></span><button class="btn sm" data-cnext>Ghi mục mới</button></div></div>
      <div class="timeline">${logs
        .map(
          (r) => `<a class="tl ${r.resolved ? 'resolved' : ''}" href="#/${r.type}/${r.id}"><div class="tl-d">${fmtDateTime(r.date || r.createdAt)}</div>
        <div class="tl-b"><span class="badge">${esc(r.type === 'note' ? 'Ghi nhanh' : PLOG_KIND[r.kind])}</span>${r.party ? `<span class="badge">${esc(PARTY[r.party])}</span>` : ''}${
          r.resolved ? '<span class="badge st-xong">Đã giải quyết</span>' : ''
        }<div class="pre">${richText(r.content || r.text)}</div>${r.result ? `<div class="muted">Kết quả: ${esc(r.result)}</div>` : ''}</div></a>`
        )
        .join('') || '<p class="empty">Chưa có ghi chép cho dự án này.</p>'}</div>`;
  } else if (tab === 'issues') body = list(issues.sort(byUpdated), { empty: 'Không có vấn đề đang mở.' }) + section('Đã giải quyết', list(by('plog').filter((r) => r.resolved)), {});
  else if (tab === 'meetings') body = list(by('meeting').sort((a, b) => (b.start || '').localeCompare(a.start || '')), { empty: 'Chưa có cuộc họp gắn với dự án.' });
  else if (tab === 'tasks') body = list(by('task').filter(isOpen).sort(byDue), { empty: 'Không có nhiệm vụ đang mở.' }) + section('Đã hoàn thành', list(by('task').filter((t) => !isOpen(t))), {});
  else if (tab === 'directives') body = list(by('directive').sort(byDue), { empty: 'Chưa có ý kiến chỉ đạo liên quan.' });
  else if (tab === 'docs') body = list(by('doc').sort((a, b) => (b.date || '').localeCompare(a.date || '')), { empty: 'Chưa có văn bản tham chiếu.' });
  else if (tab === 'review')
    body = `<div class="form">${fieldsHTML(p, [{ f: 'assessment', label: 'Nhận xét, đánh giá cá nhân tổng quát về dự án', kind: 'area', rows: 6, placeholder: 'Tiến độ, chất lượng hồ sơ, năng lực các bên, rủi ro…' }])}</div>
      ${section('Các nhận xét – kinh nghiệm gắn với dự án', list(by('insight')), { count: by('insight').length })}`;
  else if (tab === 'official') body = officialTab(p);
  else if (tab === 'files') body = '<div data-files></div>';
  else if (tab === 'info')
    body = `<p class="hint-box">Thông tin nhận diện là <b>bản tham chiếu</b> từ hệ thống quản lý đầu tư công chính thức. Sổ không thay đổi dữ liệu gốc trên Google Sheets/Drive.</p>
      <div class="form grid2">${fieldsHTML(p, INFO_FIELDS)}</div>
      <div class="form">${fieldsHTML(p, [{ f: 'note', label: 'Ghi chú tham chiếu', kind: 'area', rows: 3 }])}</div>`;

  const addBtn = {
    meetings: `<button class="btn sm" data-add="meeting">+ Cuộc họp</button><button class="btn sm" data-addcal>+ Lịch làm việc</button>`,
    tasks: `<button class="btn sm" data-add="task">+ Nhiệm vụ</button>`,
    directives: `<button class="btn sm" data-add="directive">+ Chỉ đạo</button>`,
    docs: `<button class="btn sm" data-add="doc">+ Văn bản</button>`,
    review: `<button class="btn sm" data-add="insight">+ Nhận xét</button>`,
    issues: `<button class="btn sm" data-add="plog">+ Vấn đề</button>`,
  }[tab] || '';

  el.innerHTML = `${header(p.code || 'Dự án', {
    back: '#/projects',
    sub: esc(p.name),
    actions: `${isSafeUrl(p.sheetUrl) ? `<a class="btn" href="${esc(p.sheetUrl)}" target="_blank" rel="noopener">Dữ liệu chính thức</a>` : ''}${
      isSafeUrl(p.driveUrl) ? `<a class="btn" href="${esc(p.driveUrl)}" target="_blank" rel="noopener">Hồ sơ Drive</a>` : ''
    }${deleteButton(p)}`,
  })}
  <div class="proj-meta muted">${esc([p.owner && 'CĐT: ' + p.owner, p.board, p.location, p.phase].filter(Boolean).join(' · '))}${p.attention ? ` <span class="badge ${p.attention === 'khan' ? 'over' : 'follow'}">${esc(PROJECT_ATTN[p.attention])}</span>` : ''}</div>
  <div class="tabs scroll">${TABS.map(([k, l]) => `<a class="${tab === k ? 'on' : ''}" href="#/project/${id}/${k}">${l}${cnt[k] ? ` <span class="cnt">${cnt[k]}</span>` : ''}</a>`).join('')}</div>
  <div class="tab-actions">${addBtn}</div>
  <div class="tab-body">${body}</div>${tab === 'info' ? detailFooter(p) : ''}`;
  bind(el, id);
  wireDelete(el, p, '#/projects');
  if (tab === 'files') filesTab(el.querySelector('[data-files]'), p);
  if (tab === 'official') import('./google.js').then((g) => g.wireFollow(el));
  el.querySelector('[data-addcal]')?.addEventListener('click', () => newEventDialog({ projectId: id, kind: 'lam_viec_cdt' }));
  el.querySelector('[data-add]')?.addEventListener('click', (e) => {
    const t = e.target.dataset.add;
    const extra = t === 'plog' ? { kind: 'van_de' } : t === 'task' ? { source: 'du_an' } : {};
    const r = store.create(t, { projectIds: [id], ...extra });
    location.hash = `#/${t}/${r.id}`;
  });
  // Ô ghi nhật ký nhanh – tạo bản ghi ngay khi gõ, tự lưu
  const ta = el.querySelector('[data-ctext]');
  if (ta) {
    let cur = null;
    const st = el.querySelector('[data-cstate]');
    ta.addEventListener('input', () => {
      const kind = el.querySelector('[data-ckind]').value;
      const party = el.querySelector('[data-cparty]').value;
      if (!cur) cur = store.create('plog', { projectIds: [id], kind, party, content: ta.value });
      else store.patch(cur.id, { content: ta.value, kind, party }, { quiet: true });
      st.textContent = 'Đã lưu tự động';
    });
    el.querySelector('[data-cnext]').onclick = () => {
      if (cur && !ta.value.trim()) store.remove(cur.id);
      cur = null;
      projectDetail(el, { id, tab: 'log' });
      el.querySelector('[data-ctext]').focus();
    };
  }
}

// ---------- Nhập danh mục dự án từ CSV (xuất từ Google Sheets) ----------
export function parseCSV(text) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const COLMAP = [
  ['code', ['ma du an', 'ma da', 'ma', 'code']],
  ['name', ['ten du an', 'ten', 'name']],
  ['owner', ['chu dau tu', 'cdt']],
  ['board', ['ban qlda', 'ban quan ly', 'ban qlda/dai dien cdt', 'ban qlda / don vi quan ly du an']],
  ['location', ['dia diem', 'dia diem xay dung']],
  ['group', ['nhom', 'nhom du an']],
  ['capital', ['tong muc dau tu', 'tmdt', 'tmdt hien hanh']],
  ['period', ['thoi gian', 'thoi gian thuc hien']],
  ['phase', ['giai doan', 'tinh trang', 'trang thai', 'giai doan hien tai']],
  ['sheetUrl', ['lien ket', 'link', 'duong dan']],
  ['driveUrl', ['ho so', 'thu muc', 'drive', 'thu muc ho so tren drive (link)']],
];

export function importProjectsFromRows(rows) {
  const head = rows[0].map((h) => norm(h).trim());
  const idx = {};
  for (const [f, names] of COLMAP) {
    const i = head.findIndex((h) => names.includes(h));
    if (i >= 0) idx[f] = i;
  }
  if (idx.code == null && idx.name == null) throw new Error('Không thấy cột "Mã dự án" hoặc "Tên dự án" ở dòng tiêu đề.');
  let added = 0,
    updated = 0;
  const existing = store.all('project');
  for (const r of rows.slice(1)) {
    const data = {};
    for (const [f, i] of Object.entries(idx)) data[f] = (r[i] || '').trim();
    if (!data.code && !data.name) continue;
    const cur = existing.find((p) => (data.code && p.code === data.code) || (!data.code && p.name === data.name));
    if (cur) {
      // Chỉ cập nhật trường tham chiếu, giữ nguyên ghi chép/nhận xét cá nhân
      store.patch(cur.id, data, { quiet: true });
      updated++;
    } else {
      store.create('project', { ...data, watch: false });
      added++;
    }
  }
  store.flush();
  return { added, updated };
}

function importDialog() {
  const m = modal('Nhập danh mục dự án từ Google Sheets', `
    <p>Trong Google Sheets: <b>Tệp › Tải xuống › Giá trị được phân tách bằng dấu phẩy (.csv)</b>, rồi chọn tệp ở đây. Có thể dán trực tiếp nội dung bảng.</p>
    <p class="muted sm">Cột nhận diện: Mã dự án, Tên dự án, Chủ đầu tư, Ban QLDA, Địa điểm, Nhóm, Tổng mức đầu tư, Thời gian thực hiện, Giai đoạn, Liên kết, Hồ sơ. Dự án đã có (trùng mã) chỉ được cập nhật thông tin tham chiếu; ghi chép cá nhân giữ nguyên. Thao tác chỉ đọc tệp – không thay đổi dữ liệu trên Google Sheets.</p>
    <input type="file" accept=".csv,text/csv,.tsv,.txt" class="inp" data-file>
    <textarea class="inp area" rows="5" data-paste placeholder="…hoặc dán nội dung CSV/bảng tại đây"></textarea>
    <div class="actions"><button class="btn" data-close>Hủy</button><button class="btn primary" data-go>Nhập</button></div>`);
  m.querySelector('[data-go]').onclick = async () => {
    try {
      const f = m.querySelector('[data-file]').files[0];
      let text = f ? await f.text() : m.querySelector('[data-paste]').value;
      if (text.includes('\t') && !text.includes(',')) text = text.replace(/\t/g, ';');
      const res = importProjectsFromRows(parseCSV(text.replace(/^﻿/, '')));
      await store.audit('nhap-danh-muc', JSON.stringify(res));
      m.close();
      toast(`Đã nhập: ${res.added} dự án mới, ${res.updated} dự án cập nhật`);
      location.hash = '#/projects';
      pState.filter = 'all';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) {
      toast(e.message, 'err');
    }
  };
}
export { firstLine, titleOf };

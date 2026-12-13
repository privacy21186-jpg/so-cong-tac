// Các phân hệ: Nhiệm vụ, Ghi nhanh (hộp thư), Kho tra cứu, Nhận xét – Kinh nghiệm, Nhật ký dự án, Ý kiến chỉ đạo
import * as store from '../store.js';
import { esc, fmtDate, fmtDateTime, dayKey, startOfWeek, addDays, parseDay, norm, firstLine } from '../util.js';
import { STATUS, TASK_SOURCE, PRIORITY, DIRECTIVE_KIND, NOTE_CAT, DOC_CAT, INSIGHT_CAT, PLOG_KIND, PARTY, ASSIGNED_SOURCES, titleOf } from '../schema.js';
import { fieldsHTML, bind, icon, toast, hrefOf, detectProjects, richText } from '../ui.js';
import { header, list, section, detailFooter, deleteButton, wireDelete, isOpen, byDue, byCreated, byUpdated, linkedTo } from './common.js';
import { officialTasksSection, wireFollow } from './google.js';

// =============== NHIỆM VỤ ===============
const TASK_FIELDS = [
  { f: 'title', label: 'Tên nhiệm vụ', placeholder: 'Tên ngắn gọn…', cls: 'span2 big' },
  { f: 'content', label: 'Nội dung công việc', kind: 'area', rows: 4, cls: 'span2' },
  { f: 'source', label: 'Nguồn phát sinh', kind: 'select', options: TASK_SOURCE },
  { f: 'status', label: 'Trạng thái', kind: 'select', options: STATUS },
  { f: 'due', label: 'Thời hạn', kind: 'date' },
  { f: 'priority', label: 'Mức độ ưu tiên', kind: 'select', options: PRIORITY },
  { f: 'projectIds', label: 'Dự án liên quan', kind: 'projects', cls: 'span2' },
  { f: 'directiveId', label: 'Ý kiến chỉ đạo liên quan', kind: 'ref:directive' },
  { f: 'meetingId', label: 'Cuộc họp phát sinh', kind: 'ref:meeting' },
  { f: 'docIds', label: 'Văn bản liên quan', kind: 'ref:doc' },
  { f: 'partners', label: 'Người/đơn vị phối hợp', placeholder: 'VD: Ban QLDA, Phòng Kỹ thuật…' },
  { f: 'followUp', label: 'Cần đôn đốc (việc của đơn vị khác, mình theo dõi)', kind: 'check', cls: 'span2' },
  { f: 'result', label: 'Kết quả thực hiện', kind: 'area', rows: 2, cls: 'span2' },
  { f: 'evidence', label: 'Tài liệu minh chứng (đường dẫn)', kind: 'url', cls: 'span2' },
  { f: 'progress', label: 'Tiến độ cá nhân / đề xuất xử lý', kind: 'area', rows: 2, cls: 'span2', placeholder: 'Ghi chú tiến độ, nội dung đề xuất xử lý (chỉ trong Sổ)' },
  { f: 'links', label: 'Tài liệu đính kèm (đường dẫn)', kind: 'links', cls: 'span2' },
  { f: 'notes', label: 'Ghi chú', kind: 'area', rows: 2, cls: 'span2' },
];

export function taskDetail(el, { id }) {
  const r = store.get(id);
  if (!r) return notFound(el);
  // docIds là mảng nhưng hiển thị như liên kết đơn: dùng trường docId riêng cho đơn giản
  const fields = TASK_FIELDS.map((f) => (f.f === 'docIds' ? { ...f, f: 'docId' } : f));
  el.innerHTML = `${header(ASSIGNED_SOURCES.includes(r.source) ? 'Nhiệm vụ được giao' : 'Nhiệm vụ', { back: '#/tasks', actions: `<button class="btn" data-propose>Đề xuất cập nhật Dashboard</button>${deleteButton(r)}` })}
    ${r.officialId ? `<p class="hint-box">Theo dõi cá nhân của nhiệm vụ chính thức <b>${esc(r.officialId)}</b> trên Dashboard. Sửa ở đây chỉ thay đổi Sổ; muốn cập nhật Dashboard hãy tạo "Đề xuất cập nhật Dashboard".</p>` : ''}
    ${r.sourceId && store.get(r.sourceId) ? `<p class="from">Tạo từ: <a href="${hrefOf(store.get(r.sourceId))}">${esc(firstLine(titleOf(store.get(r.sourceId)), 80))}</a></p>` : ''}
    <div class="form grid2">${fieldsHTML(r, fields)}</div>${detailFooter(r)}`;
  bind(el, id, {
    onChange: (f, v) => {
      if (f === 'status') store.patch(id, { completedAt: v === 'xong' ? r.completedAt || new Date().toISOString() : '' });
    },
  });
  wireDelete(el, r, '#/tasks');
  el.querySelector('[data-propose]').onclick = async () => {
    const g = await import('./google.js');
    await (await import('../google/sheets.js')).loadSnapshot();
    const p = g.proposeFromTask(store.get(id));
    location.hash = `#/proposal/${p.id}`;
  };
}

const taskState = { mode: 'han', who: 'all', done: false, project: '' };

export function tasksView(el) {
  const s = taskState;
  let items = store.all('task');
  if (s.who === 'giao') items = items.filter((t) => ASSIGNED_SOURCES.includes(t.source));
  if (s.who === 'tu') items = items.filter((t) => !ASSIGNED_SOURCES.includes(t.source));
  if (s.who === 'dondoc') items = items.filter((t) => t.followUp);
  if (s.project) items = items.filter((t) => (t.projectIds || []).includes(s.project));
  const open = items.filter(isOpen);
  const done = items.filter((t) => t.status === 'xong').sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  const today = dayKey();
  let body = '';
  if (s.mode === 'han') {
    const groups = [
      ['Quá hạn', open.filter((t) => t.due && t.due < today)],
      ['Hôm nay', open.filter((t) => t.due === today)],
      ['7 ngày tới', open.filter((t) => t.due > today && t.due <= dayKey(addDays(new Date(), 7)))],
      ['Sau đó', open.filter((t) => t.due > dayKey(addDays(new Date(), 7)))],
      ['Chưa đặt hạn', open.filter((t) => !t.due)],
    ];
    body = groups.filter(([, a]) => a.length).map(([t, a]) => section(t, list(a.sort(byDue)), { count: a.length, cls: t === 'Quá hạn' ? 'warn' : '' })).join('');
  } else if (s.mode === 'trangthai') {
    body = Object.entries(STATUS)
      .filter(([k]) => k !== 'xong')
      .map(([k, l]) => [l, open.filter((t) => t.status === k)])
      .filter(([, a]) => a.length)
      .map(([t, a]) => section(t, list(a.sort(byDue)), { count: a.length }))
      .join('');
  } else if (s.mode === 'duan') {
    const map = new Map();
    for (const t of open) {
      const ps = t.projectIds?.length ? t.projectIds : [''];
      for (const p of ps) (map.get(p) || map.set(p, []).get(p)).push(t);
    }
    body = [...map.entries()]
      .sort(([a], [b]) => (store.get(a)?.code || 'zz').localeCompare(store.get(b)?.code || 'zz'))
      .map(([p, a]) => section(p ? titleOf(store.get(p)) : 'Không gắn dự án', list(a.sort(byDue)), { count: a.length }))
      .join('');
  } else {
    // theo ngày trong tuần / tháng
    const start = s.mode === 'tuan' ? startOfWeek() : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = s.mode === 'tuan' ? addDays(start, 7) : new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const days = [];
    for (let d = new Date(start); d < end; d = addDays(d, 1)) days.push(dayKey(d));
    const inRange = items.filter((t) => t.due && t.due >= days[0] && t.due <= days[days.length - 1]);
    body =
      `<p class="muted">${s.mode === 'tuan' ? 'Tuần' : 'Tháng'} từ ${fmtDate(days[0])} đến ${fmtDate(days[days.length - 1])}: ${inRange.length} nhiệm vụ có hạn trong kỳ.</p>` +
      days
        .map((d) => [d, inRange.filter((t) => t.due === d)])
        .filter(([, a]) => a.length)
        .map(([d, a]) => section(`${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][parseDay(d).getDay()]} ${fmtDate(d)}${d === today ? ' (hôm nay)' : ''}`, list(a), { count: a.length }))
        .join('');
  }
  if (!body) body = '<p class="empty">Không có nhiệm vụ đang mở theo bộ lọc này.</p>';
  if (s.done) body += section('Đã hoàn thành', list(done.slice(0, 100)), { count: done.length });
  body += officialTasksSection();
  const projects = store.all('project').sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  el.innerHTML = `${header('Nhiệm vụ', { sub: `${open.length} đang mở · ${open.filter((t) => t.due && t.due < today).length} quá hạn`, actions: `<button class="btn primary" data-new>${icon('plus')} Nhiệm vụ mới</button>` })}
    <div class="toolbar">
      <div class="seg" data-seg="mode">${[['han', 'Theo hạn'], ['trangthai', 'Trạng thái'], ['duan', 'Dự án'], ['tuan', 'Tuần này'], ['thang', 'Tháng này']]
        .map(([k, l]) => `<button class="${s.mode === k ? 'on' : ''}" data-v="${k}">${l}</button>`)
        .join('')}</div>
      <div class="seg" data-seg="who">${[['all', 'Tất cả'], ['giao', 'Được giao'], ['tu', 'Tự đặt'], ['dondoc', 'Cần đôn đốc']]
        .map(([k, l]) => `<button class="${s.who === k ? 'on' : ''}" data-v="${k}">${l}</button>`)
        .join('')}</div>
      <select class="inp sm" data-project><option value="">Mọi dự án</option>${projects.map((p) => `<option value="${p.id}" ${s.project === p.id ? 'selected' : ''}>${esc(p.code || p.name)}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" data-done ${s.done ? 'checked' : ''}> Hiện việc đã xong</label>
    </div>${body}`;
  el.querySelectorAll('[data-seg]').forEach((seg) =>
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      s[seg.dataset.seg] = b.dataset.v;
      tasksView(el);
    })
  );
  el.querySelector('[data-project]').onchange = (e) => {
    s.project = e.target.value;
    tasksView(el);
  };
  el.querySelector('[data-done]').onchange = (e) => {
    s.done = e.target.checked;
    tasksView(el);
  };
  el.querySelector('[data-new]').onclick = () => {
    const t = store.create('task', { projectIds: s.project ? [s.project] : [] });
    location.hash = `#/task/${t.id}`;
  };
  wireFollow(el);
}

// =============== Ý KIẾN CHỈ ĐẠO ===============
const DIR_FIELDS = [
  { f: 'kind', label: 'Loại nội dung', kind: 'select', options: DIRECTIVE_KIND },
  { f: 'status', label: 'Trạng thái', kind: 'select', options: STATUS },
  { f: 'content', label: 'Nội dung', kind: 'area', rows: 5, cls: 'span2 big', placeholder: 'Ghi đúng nội dung ý kiến chỉ đạo/kết luận…' },
  { f: 'by', label: 'Người chỉ đạo / cơ quan kết luận', placeholder: 'VD: Đồng chí Tư lệnh' },
  { f: 'date', label: 'Thời điểm', kind: 'datetime' },
  { f: 'unit', label: 'Đơn vị thực hiện' },
  { f: 'deadline', label: 'Thời hạn', kind: 'date' },
  { f: 'projectIds', label: 'Dự án', kind: 'projects', cls: 'span2' },
  { f: 'meetingId', label: 'Cuộc họp phát sinh', kind: 'ref:meeting' },
  { f: 'docId', label: 'Văn bản liên quan', kind: 'ref:doc' },
  { f: 'docRef', label: 'Số hiệu văn bản (nếu chưa có trong kho)', placeholder: 'VD: TB số 125/TB-…' },
  { f: 'followUp', label: 'Cần kiểm tra, đôn đốc', kind: 'check' },
  { f: 'result', label: 'Kết quả thực hiện / báo cáo lại', kind: 'area', rows: 3, cls: 'span2' },
];

export function directiveDetail(el, { id }) {
  const r = store.get(id);
  if (!r) return notFound(el);
  const tasks = linkedTo(id, 'directiveId');
  const nature =
    r.kind === 'ket_luan'
      ? '<p class="nature official">KẾT LUẬN CHÍNH THỨC – ghi theo thông báo/kết luận của cơ quan có thẩm quyền.</p>'
      : r.kind === 'ghi_chu'
        ? '<p class="nature personal">GHI CHÚ CÁ NHÂN – không phải ý kiến chỉ đạo hay kết luận.</p>'
        : '<p class="nature">Ý KIẾN CHỈ ĐẠO – ghi theo lời phát biểu; đối chiếu với thông báo kết luận chính thức khi có.</p>';
  el.innerHTML = `${header(DIRECTIVE_KIND[r.kind] || 'Ý kiến chỉ đạo', { back: '#/briefings', actions: `<button class="btn" data-mktask>${icon('task')} Tạo nhiệm vụ</button>${deleteButton(r)}` })}
    <div data-nature>${nature}</div>
    <div class="form grid2">${fieldsHTML(r, DIR_FIELDS)}</div>
    ${section('Nhiệm vụ thực hiện', list(tasks, { empty: 'Chưa có nhiệm vụ nào gắn với nội dung này.' }), { count: tasks.length })}
    ${detailFooter(r)}`;
  bind(el, id, {
    onChange: (f) => {
      if (f === 'kind') directiveDetail(el, { id });
    },
  });
  wireDelete(el, r, '#/briefings');
  el.querySelector('[data-mktask]').onclick = () => {
    const t = store.create('task', {
      title: firstLine(r.content, 100),
      content: r.content,
      source: r.kind === 'ket_luan' ? 'ket_luan' : 'lanh_dao',
      directiveId: r.id,
      meetingId: r.meetingId,
      projectIds: [...(r.projectIds || [])],
      due: r.deadline,
      partners: r.unit,
      sourceId: r.id,
    });
    if (r.status === 'moi') store.patch(r.id, { status: 'dang' });
    location.hash = `#/task/${t.id}`;
  };
}

// =============== GHI NHANH – HỘP THƯ ===============
const noteState = { show: 'inbox' };

export function convertNote(note, type) {
  const text = note.text || '';
  const projectIds = [...new Set([...(note.projectIds || []), ...detectProjects(text)])];
  const lines = text.split('\n');
  const head = lines.find((l) => l.trim()) || '';
  const base = { projectIds, sourceId: note.id };
  let t;
  if (type === 'task') t = store.create('task', { ...base, title: head.slice(0, 120), content: text, source: note.cat === 'nghien_cuu' ? 'nghien_cuu' : 'ca_nhan' });
  if (type === 'directive') t = store.create('directive', { ...base, content: text, date: note.createdAt });
  if (type === 'insight') t = store.create('insight', { ...base, content: text });
  if (type === 'doc') t = store.create('doc', { ...base, summary: head, notes: text });
  if (type === 'plog') t = store.create('plog', { ...base, content: text, date: note.createdAt, kind: note.cat === 'hoi_lai' ? 'kiem_tra' : 'nhat_ky' });
  store.patch(note.id, { inbox: false, processedTo: t.id }, { immediate: true });
  return t;
}

const CONVERT = [
  ['task', 'Nhiệm vụ'],
  ['directive', 'Chỉ đạo'],
  ['plog', 'Nhật ký dự án'],
  ['insight', 'Nhận xét'],
  ['doc', 'Văn bản'],
];

export function inboxView(el) {
  const all = store.all('note').sort(byCreated);
  const inbox = all.filter((n) => n.inbox);
  const shown = noteState.show === 'inbox' ? inbox : all;
  el.innerHTML = `${header('Ghi nhanh', { sub: `${inbox.length} ghi chép chưa phân loại`, actions: `<button class="btn primary" data-quick>${icon('quick')} Ghi nhanh</button>` })}
    <div class="toolbar"><div class="seg" data-seg>${[['inbox', 'Chưa phân loại'], ['all', 'Tất cả ghi nhanh']]
      .map(([k, l]) => `<button class="${noteState.show === k ? 'on' : ''}" data-v="${k}">${l}</button>`)
      .join('')}</div></div>
    <div class="notes">${
      shown
        .map(
          (n) => `<article class="note-card ${n.inbox ? '' : 'processed'}" data-id="${n.id}">
        <a class="note-text" href="#/note/${n.id}">${richText(n.text) || '<i class="muted">(trống)</i>'}</a>
        <div class="note-meta"><span class="muted">${fmtDateTime(n.createdAt)}</span>${n.cat ? `<span class="badge">${esc(NOTE_CAT[n.cat])}</span>` : ''}
        ${n.processedTo && store.get(n.processedTo) ? `<a class="muted" href="${hrefOf(store.get(n.processedTo))}">→ đã chuyển thành ${esc(store.get(n.processedTo).type === 'task' ? 'nhiệm vụ' : 'bản ghi')}</a>` : ''}</div>
        ${
          n.inbox
            ? `<div class="note-act"><select class="inp sm" data-cat><option value="">Phân loại…</option>${Object.entries(NOTE_CAT)
                .map(([k, l]) => `<option value="${k}" ${n.cat === k ? 'selected' : ''}>${l}</option>`)
                .join('')}</select>
          ${CONVERT.map(([k, l]) => `<button class="btn sm" data-conv="${k}">→ ${l}</button>`).join('')}
          <button class="btn sm ghost" data-done title="Giữ làm ghi chép, bỏ khỏi hộp thư">✓ Lưu giữ</button></div>`
            : ''
        }</article>`
        )
        .join('') || '<p class="empty">Hộp ghi nhanh trống. Nhấn nút <b>Ghi nhanh</b> (hoặc phím Alt+N) để ghi.</p>'
    }</div>`;
  el.querySelector('[data-seg]').onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (b) {
      noteState.show = b.dataset.v;
      inboxView(el);
    }
  };
  el.querySelector('[data-quick]').onclick = () => window.dispatchEvent(new CustomEvent('quick-note'));
  el.querySelectorAll('.note-card').forEach((card) => {
    const id = card.dataset.id;
    const n = store.get(id);
    card.querySelector('[data-cat]')?.addEventListener('change', (e) => store.patch(id, { cat: e.target.value }, { immediate: true }));
    card.querySelectorAll('[data-conv]').forEach((b) =>
      b.addEventListener('click', () => {
        const t = convertNote(n, b.dataset.conv);
        toast('Đã chuyển – bổ sung thông tin nếu cần');
        location.hash = hrefOf(t);
      })
    );
    card.querySelector('[data-done]')?.addEventListener('click', () => {
      store.patch(id, { inbox: false }, { immediate: true });
      inboxView(el);
    });
  });
}

export function noteDetail(el, { id }) {
  const r = store.get(id);
  if (!r) return notFound(el);
  el.innerHTML = `${header('Ghi nhanh', { back: '#/inbox', sub: fmtDateTime(r.createdAt), actions: deleteButton(r) })}
    <div class="form">${fieldsHTML(r, [
      { f: 'text', kind: 'area', rows: 8, cls: 'big', placeholder: 'Nội dung…' },
      { f: 'cat', label: 'Phân loại', kind: 'select', options: { '': '— Chưa phân loại —', ...NOTE_CAT } },
      { f: 'projectIds', label: 'Dự án', kind: 'projects' },
      { f: 'inbox', label: 'Còn trong hộp thư chờ xử lý', kind: 'check' },
    ])}</div>
    <div class="note-act">${CONVERT.map(([k, l]) => `<button class="btn" data-conv="${k}">→ Chuyển thành ${l}</button>`).join('')}</div>
    ${detailFooter(r)}`;
  bind(el, id);
  wireDelete(el, r, '#/inbox');
  el.querySelectorAll('[data-conv]').forEach((b) =>
    b.addEventListener('click', () => {
      const t = convertNote(store.get(id), b.dataset.conv);
      location.hash = hrefOf(t);
    })
  );
}

// =============== KHO TRA CỨU – HỒ SƠ – VĂN BẢN ===============
const DOC_FIELDS = [
  { f: 'number', label: 'Số, ký hiệu', placeholder: 'VD: 1234/QĐ-BTL' },
  { f: 'date', label: 'Ngày văn bản', kind: 'date' },
  { f: 'issuer', label: 'Cơ quan ban hành' },
  { f: 'cat', label: 'Loại', kind: 'select', options: DOC_CAT },
  { f: 'summary', label: 'Trích yếu', kind: 'area', rows: 2, cls: 'span2 big' },
  { f: 'url', label: 'Đường dẫn hồ sơ gốc (Google Drive…)', kind: 'url', cls: 'span2' },
  { f: 'projectIds', label: 'Dự án', kind: 'projects', cls: 'span2' },
  { f: 'notes', label: 'Ghi chú nội dung quan trọng', kind: 'area', rows: 6, cls: 'span2' },
  { f: 'study', label: 'Cần nghiên cứu', kind: 'check' },
  { f: 'template', label: 'Biểu mẫu / tài liệu tham khảo', kind: 'check' },
];

export function docDetail(el, { id }) {
  const r = store.get(id);
  if (!r) return notFound(el);
  const refs = store.all().filter((x) => x.docId === id || (x.docIds || []).includes(id));
  el.innerHTML = `${header('Văn bản – Hồ sơ', { back: '#/docs', actions: deleteButton(r) })}
    <p class="hint-box">Chỉ lưu thông tin tham chiếu và đường dẫn tới hồ sơ gốc. Không sao chép tài liệu mật vào sổ.</p>
    <div class="form grid2">${fieldsHTML(r, DOC_FIELDS)}</div>
    ${refs.length ? section('Được tham chiếu tại', list(refs, { showType: true }), { count: refs.length }) : ''}
    ${detailFooter(r)}`;
  bind(el, id);
  wireDelete(el, r, '#/docs');
}

const docState = { q: '', cat: '', flag: '' };
export function docsView(el) {
  const s = docState;
  const draw = () => {
    const nq = norm(s.q);
    let items = store.all('doc');
    if (s.cat) items = items.filter((d) => d.cat === s.cat);
    if (s.flag === 'study') items = items.filter((d) => d.study);
    if (s.flag === 'template') items = items.filter((d) => d.template);
    if (nq)
      items = items.filter((d) =>
        norm([d.number, d.summary, d.issuer, d.notes, d.date, fmtDate(d.date), ...(d.projectIds || []).map((p) => titleOf(store.get(p)))].join(' ')).includes(nq)
      );
    items.sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    el.querySelector('[data-res]').innerHTML = list(items, { empty: 'Không có văn bản phù hợp.' });
  };
  el.innerHTML = `${header('Kho tra cứu – Hồ sơ – Văn bản', { actions: `<button class="btn primary" data-new>${icon('plus')} Thêm văn bản</button>` })}
    <div class="toolbar"><input class="inp grow" data-q placeholder="Tìm theo số văn bản, trích yếu, đơn vị, dự án, ghi chú, ngày…" value="${esc(s.q)}">
    <select class="inp sm" data-cat><option value="">Mọi loại</option>${Object.entries(DOC_CAT).map(([k, l]) => `<option value="${k}" ${s.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <div class="seg" data-seg>${[['', 'Tất cả'], ['study', 'Cần nghiên cứu'], ['template', 'Biểu mẫu – tham khảo']].map(([k, l]) => `<button data-v="${k}" class="${s.flag === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div data-res></div>`;
  el.querySelector('[data-q]').oninput = (e) => {
    s.q = e.target.value;
    draw();
  };
  el.querySelector('[data-cat]').onchange = (e) => {
    s.cat = e.target.value;
    draw();
  };
  el.querySelector('[data-seg]').onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    s.flag = b.dataset.v;
    docsView(el);
  };
  el.querySelector('[data-new]').onclick = () => {
    const d = store.create('doc');
    location.hash = `#/doc/${d.id}`;
  };
  draw();
}

// =============== NHẬN XÉT – ĐÁNH GIÁ – KINH NGHIỆM ===============
const INS_FIELDS = [
  { f: 'cat', label: 'Phân loại', kind: 'select', options: INSIGHT_CAT },
  { f: 'important', label: 'Đánh dấu quan trọng', kind: 'check' },
  { f: 'title', label: 'Tiêu đề', cls: 'span2 big', placeholder: 'Tóm tắt ngắn…' },
  { f: 'content', label: 'Nội dung nhận xét, đánh giá, kinh nghiệm', kind: 'area', rows: 8, cls: 'span2' },
  { f: 'projectIds', label: 'Dự án', kind: 'projects', cls: 'span2' },
  { f: 'meetingId', label: 'Cuộc họp', kind: 'ref:meeting' },
  { f: 'docId', label: 'Văn bản', kind: 'ref:doc' },
  { f: 'taskId', label: 'Nhiệm vụ', kind: 'ref:task' },
];
export function insightDetail(el, { id }) {
  const r = store.get(id);
  if (!r) return notFound(el);
  el.innerHTML = `${header('Nhận xét – Đánh giá – Kinh nghiệm', { back: '#/insights', actions: deleteButton(r) })}
    <p class="nature personal">GHI CHÉP CÁ NHÂN – không phải nhận xét chính thức hay kết luận của cơ quan.</p>
    <div class="form grid2">${fieldsHTML(r, INS_FIELDS)}</div>${detailFooter(r)}`;
  bind(el, id);
  wireDelete(el, r, '#/insights');
}

const insState = { cat: '', imp: false, q: '' };
export function insightsView(el) {
  const s = insState;
  let items = store.all('insight');
  const counts = {};
  for (const i of items) counts[i.cat] = (counts[i.cat] || 0) + 1;
  if (s.cat) items = items.filter((i) => i.cat === s.cat);
  if (s.imp) items = items.filter((i) => i.important);
  if (s.q) items = items.filter((i) => norm(i.title + ' ' + i.content).includes(norm(s.q)));
  items.sort(byUpdated);
  el.innerHTML = `${header('Nhận xét – Đánh giá – Kinh nghiệm', { sub: 'Ghi chép cá nhân phục vụ công tác tham mưu', actions: `<button class="btn primary" data-new>${icon('plus')} Ghi nhận xét</button>` })}
    <div class="split">
      <nav class="facet"><button class="${!s.cat ? 'on' : ''}" data-cat="">Tất cả <span>${store.all('insight').length}</span></button>${Object.entries(INSIGHT_CAT)
        .map(([k, l]) => `<button class="${s.cat === k ? 'on' : ''}" data-cat="${k}">${l} <span>${counts[k] || 0}</span></button>`)
        .join('')}</nav>
      <div><div class="toolbar"><input class="inp grow" data-q placeholder="Tìm trong nhận xét…" value="${esc(s.q)}"><label class="check"><input type="checkbox" data-imp ${s.imp ? 'checked' : ''}> Chỉ nội dung quan trọng</label></div>
      ${list(items, { empty: 'Chưa có nhận xét trong mục này.' })}</div></div>`;
  el.querySelector('.facet').onclick = (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    s.cat = b.dataset.cat;
    insightsView(el);
  };
  el.querySelector('[data-imp]').onchange = (e) => {
    s.imp = e.target.checked;
    insightsView(el);
  };
  const q = el.querySelector('[data-q]');
  q.onchange = (e) => {
    s.q = e.target.value;
    insightsView(el);
  };
  el.querySelector('[data-new]').onclick = () => {
    const i = store.create('insight', { cat: s.cat || 'rut_kn' });
    location.hash = `#/insight/${i.id}`;
  };
}

// =============== NHẬT KÝ DỰ ÁN (ghi chép theo dõi từng dự án) ===============
export const PLOG_FIELDS = [
  { f: 'kind', label: 'Loại ghi chép', kind: 'select', options: PLOG_KIND },
  { f: 'date', label: 'Thời điểm', kind: 'datetime' },
  { f: 'party', label: 'Ý kiến của bên', kind: 'select', options: PARTY },
  { f: 'resolved', label: 'Đã giải quyết xong', kind: 'check' },
  { f: 'content', label: 'Nội dung', kind: 'area', rows: 6, cls: 'span2 big' },
  { f: 'result', label: 'Kết quả xử lý', kind: 'area', rows: 2, cls: 'span2' },
  { f: 'projectIds', label: 'Dự án', kind: 'projects', cls: 'span2' },
  { f: 'meetingId', label: 'Cuộc họp liên quan', kind: 'ref:meeting' },
  { f: 'docId', label: 'Văn bản liên quan', kind: 'ref:doc' },
];
export function plogDetail(el, { id }) {
  const r = store.get(id);
  if (!r) return notFound(el);
  const p = store.get((r.projectIds || [])[0]);
  const back = p ? `#/project/${p.id}` : '#/projects';
  el.innerHTML = `${header('Ghi chép theo dõi dự án', { back, sub: p ? esc(titleOf(p)) : '', actions: `<button class="btn" data-mktask>${icon('task')} Tạo nhiệm vụ</button>${deleteButton(r)}` })}
    <div class="form grid2">${fieldsHTML(r, PLOG_FIELDS)}</div>${detailFooter(r)}`;
  bind(el, id);
  wireDelete(el, r, back);
  el.querySelector('[data-mktask]').onclick = () => {
    const t = store.create('task', { title: firstLine(r.content, 100), content: r.content, source: 'du_an', projectIds: [...(r.projectIds || [])], meetingId: r.meetingId, sourceId: r.id });
    location.hash = `#/task/${t.id}`;
  };
}

export function notFound(el) {
  el.innerHTML = `${header('Không tìm thấy', { back: '#/home' })}<p class="empty">Nội dung không tồn tại hoặc đã bị xóa vĩnh viễn.</p>`;
}

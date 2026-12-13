// Phân hệ 3: CUỘC HỌP – LÀM VIỆC và Phân hệ 4: HỘI NGHỊ – GIAO BAN – CHỈ ĐẠO
import * as store from '../store.js';
import { esc, fmtDate, fmtDateTime, dayKey, norm, fmtLongDate } from '../util.js';
import { MEETING_KIND, BRIEFING_KINDS, DIRECTIVE_KIND, STATUS, EVENT_STATUS, REMIND, AGENDA_ONLY_KINDS, titleOf } from '../schema.js';
import { newEventDialog } from './calendar.js';
import * as gauth from '../google/auth.js';
import { fieldsHTML, bind, icon, toast, modal, detectProjects } from '../ui.js';
import { header, list, section, detailFooter, deleteButton, wireDelete, isOpen, byDue, linkedTo } from './common.js';
import { meetingDoc, previewDoc, fileSafe } from '../export.js';
import { notFound } from './records.js';

export function newMeeting(kind = 'hop', extra = {}) {
  const m = store.create('meeting', { kind, start: new Date().toISOString(), ...extra });
  location.hash = `#/meeting/${m.id}`;
  return m;
}

const INFO_FIELDS = [
  { f: 'kind', label: 'Loại', kind: 'select', options: MEETING_KIND },
  { f: 'evStatus', label: 'Trạng thái lịch', kind: 'select', options: EVENT_STATUS },
  { f: 'start', label: 'Bắt đầu', kind: 'datetime' },
  { f: 'end', label: 'Kết thúc', kind: 'datetime' },
  { f: 'location', label: 'Địa điểm' },
  { f: 'remindMin', label: 'Nhắc trước sự kiện (qua Google Calendar)', kind: 'select', options: REMIND },
  { f: 'chair', label: 'Chủ trì' },
  { f: 'units', label: 'Đơn vị liên quan', placeholder: 'VD: Ban QLDA, Công ty …' },
  { f: 'attendees', label: 'Thành phần tham dự', kind: 'area', rows: 2, cls: 'span2' },
  { f: 'projectIds', label: 'Dự án', kind: 'projects', cls: 'span2' },
  { f: 'taskId', label: 'Nhiệm vụ liên quan', kind: 'ref:task' },
  { f: 'directiveId', label: 'Văn bản/ý kiến chỉ đạo liên quan', kind: 'ref:directive' },
  { f: 'docId', label: 'Văn bản trong Kho tra cứu', kind: 'ref:doc' },
  { f: 'driveUrl', label: 'Thư mục hồ sơ Google Drive', kind: 'url' },
  { f: 'prep', label: 'Tài liệu chuẩn bị / cần nghiên cứu trước', kind: 'area', rows: 2, cls: 'span2' },
  { f: 'links', label: 'Tài liệu đính kèm (đường dẫn)', kind: 'links', cls: 'span2' },
  { f: 'syncGoogle', label: 'Đồng bộ với Google Calendar', kind: 'check', cls: 'span2' },
];

function gcalLine(m) {
  if (!m.syncGoogle) return '';
  const g = m.gcal || {};
  const st = m._calConflict
    ? '<a href="#/google/conflicts" class="gs gs-conflict">Xung đột với Google – cần chọn bản giữ lại</a>'
    : g.pending
      ? '<a href="#/google" class="gs gs-pending">Đã sửa – chờ anh/chị xác nhận gửi lên Google</a>'
      : g.id && g.hash
        ? `<span class="gs gs-ok">Đã đồng bộ Google${g.syncedAt ? ' ' + fmtDateTime(g.syncedAt) : ''}</span>`
        : `<span class="gs gs-wait">Chờ đồng bộ Google${gauth.isConnected() ? '' : ' (khi kết nối)'}</span>`;
  return `<p class="gline">${st}${g.origin === 'google' ? ' · <span class="muted">sự kiện gốc trên Google</span>' : ''}${g.htmlLink ? ` · <a href="${esc(g.htmlLink)}" target="_blank" rel="noopener">Mở trên Google Calendar</a>` : ''}</p>`;
}

const SECTIONS = [
  ['agenda', 'Nội dung làm việc', 'Mục đích, nội dung chương trình…'],
  ['discussion', 'Các vấn đề được trao đổi', ''],
  ['opinions', 'Ý kiến của các bên', 'Chủ đầu tư: …\nBan QLDA: …\nTư vấn: …\nNhà thầu: …'],
  ['directives', 'Ý kiến chỉ đạo', 'Mỗi ý kiến một dòng'],
  ['conclusions', 'Kết luận', 'Mỗi kết luận một dòng'],
  ['followUp', 'Nhiệm vụ cần thực hiện', 'Mỗi nhiệm vụ một dòng; có thể ghi "– Ban QLDA – trước 20/12"'],
  ['personal', 'Ghi chú cá nhân', 'Chỉ mình đọc – không đưa vào biên bản'],
];

export function meetingDetail(el, { id }) {
  const m = store.get(id);
  if (!m) return notFound(el);
  const isBrief = BRIEFING_KINDS.includes(m.kind);
  const back = isBrief ? '#/briefings' : '#/meetings';
  const fresh = !m.title && !m.notes;
  el.innerHTML = `${header(MEETING_KIND[m.kind] || 'Cuộc họp', {
    back,
    sub: fmtLongDate(new Date(m.start || m.createdAt)),
    actions: `${m.evStatus !== 'hoan_thanh' && m.evStatus !== 'huy' && m.start && new Date(m.start) <= new Date() ? `<button class="btn" data-finish title="Đánh dấu hoàn thành rồi xử lý nội dung">Kết thúc</button>` : ''}<button class="btn" data-process>${icon('task')} Xử lý sau họp</button>
      <div class="dropdown"><button class="btn" data-export>${icon('export')} Xuất</button></div>${deleteButton(m)}`,
  })}
  <div class="meeting">
    <div class="meeting-main">
      <input class="inp title-inp" data-f="title" value="${esc(m.title)}" placeholder="Tên cuộc họp (có thể đặt sau)…" autocomplete="off">
      ${gcalLine(m)}${m.evStatus === 'huy' ? '<p class="alert">Lịch này đã hủy (vẫn giữ lại để tra cứu).</p>' : ''}
      ${m.gdesc ? `<details class="sec"><summary>Mô tả trên Google Calendar <span class="muted">(chỉ đọc)</span></summary><div class="pre gdesc">${esc(m.gdesc.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))}</div></details>` : ''}
      <details class="info" ${fresh ? '' : ''}><summary>Thông tin cuộc họp <span class="muted">${esc([m.location, m.chair].filter(Boolean).join(' · '))}</span></summary>
        <div class="form grid2">${fieldsHTML(m, INFO_FIELDS)}</div></details>
      <div class="field"><label class="lbl" for="mt-notes">Ghi chép trong cuộc họp <span class="hint">Ghi liên tục. Đầu dòng: <b>CĐ:</b> chỉ đạo · <b>KL:</b> kết luận · <b>NV:</b> nhiệm vụ · <b>?</b> cần hỏi lại · mã <b>DA-xxx</b> để gắn dự án</span></label>
        <textarea id="mt-notes" class="inp area notes-area" data-f="notes" rows="14" placeholder="Bắt đầu ghi…">${esc(m.notes)}</textarea></div>
      ${SECTIONS.map(
        ([f, l, ph]) => `<details class="sec" ${m[f] ? 'open' : ''}><summary>${l}${m[f] ? '' : ' <span class="muted">(trống)</span>'}</summary>
        <textarea class="inp area" data-f="${f}" rows="3" placeholder="${esc(ph)}">${esc(m[f])}</textarea></details>`
      ).join('')}
      ${detailFooter(m)}
    </div>
    <aside class="meeting-side" data-side></aside>
  </div>`;
  bind(el, id, {
    onChange: (f, v) => {
      if (f === 'notes') suggestProjects(el, id, v);
      if (f === 'kind' || f === 'syncGoogle' || f === 'evStatus') meetingDetail(el, { id });
    },
  });
  wireDelete(el, m, back);
  drawSide(el, id);
  el.querySelector('[data-process]')?.addEventListener('click', () => processMeeting(id, () => drawSide(el, id)));
  el.querySelector('[data-finish]')?.addEventListener('click', () => {
    store.patch(id, { evStatus: 'hoan_thanh' }, { immediate: true });
    meetingDetail(el, { id });
    processMeeting(id, () => drawSide(el, id));
  });
  el.querySelector('[data-export]').onclick = () => exportMenu(id);
  if (fresh) setTimeout(() => el.querySelector('#mt-notes').focus(), 50);
}

let suggestT;
function suggestProjects(el, id, text) {
  clearTimeout(suggestT);
  suggestT = setTimeout(() => {
    const m = store.get(id);
    const found = detectProjects(text).filter((p) => !(m.projectIds || []).includes(p));
    if (found.length) {
      store.patch(id, { projectIds: [...(m.projectIds || []), ...found] }, { quiet: true });
      const box = el.querySelector('[data-chips="projectIds"]');
      if (box) {
        // vẽ lại chips
        box.dispatchEvent(new Event('redraw'));
      }
      toast(`Đã gắn dự án ${found.map((x) => store.get(x).code).join(', ')} theo mã trong ghi chép`);
      drawSide(el, id);
    }
  }, 1200);
}

function drawSide(el, id) {
  const side = el.querySelector('[data-side]');
  if (!side) return;
  const ds = linkedTo(id, 'meetingId').filter((r) => r.type === 'directive');
  const ts = linkedTo(id, 'meetingId').filter((r) => r.type === 'task');
  const others = linkedTo(id, 'meetingId').filter((r) => !['directive', 'task'].includes(r.type));
  const m = store.get(id);
  side.innerHTML = `
    ${section('Dự án', (m.projectIds || []).map((p) => store.get(p)).filter(Boolean).map((p) => `<a class="row" href="#/project/${p.id}"><span class="row-t">${esc(titleOf(p))}</span></a>`).join('') || '<p class="empty sm">Chưa gắn dự án.</p>')}
    ${section('Chỉ đạo – kết luận', list(ds, { empty: 'Chưa có.' }), { count: ds.length, more: `<button class="btn sm" data-add-dir>+ Thêm</button>` })}
    ${section('Nhiệm vụ', list(ts, { empty: 'Chưa có.' }), { count: ts.length, more: `<button class="btn sm" data-add-task>+ Thêm</button>` })}
    ${others.length ? section('Ghi chép liên quan', list(others, { showType: true }), { count: others.length }) : ''}`;
  side.querySelector('[data-add-dir]').onclick = () => {
    const d = store.create('directive', { meetingId: id, projectIds: [...(m.projectIds || [])], by: m.chair, date: m.start });
    location.hash = `#/directive/${d.id}`;
  };
  side.querySelector('[data-add-task]').onclick = () => {
    const t = store.create('task', { meetingId: id, projectIds: [...(m.projectIds || [])], source: BRIEFING_KINDS.includes(m.kind) ? 'ket_luan' : 'ca_nhan' });
    location.hash = `#/task/${t.id}`;
  };
}

// ---------- Xử lý sau họp: trích xuất chỉ đạo, kết luận, nhiệm vụ ----------
const DL = /(?:trước|hạn|chậm nhất|xong trước)\s*(?:ngày\s*)?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/i;
export function parseDeadline(text, ref = new Date()) {
  const m = DL.exec(text);
  if (!m) return '';
  let y = m[3] ? Number(m[3]) : ref.getFullYear();
  if (y < 100) y += 2000;
  const d = new Date(y, Number(m[2]) - 1, Number(m[1]));
  if (!m[3] && d < new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 30)) d.setFullYear(y + 1);
  return isNaN(d) ? '' : dayKey(d);
}

export function extractItems(m) {
  const items = [];
  const seen = new Set(m.extracted || []);
  const add = (type, kind, text, origin) => {
    const clean = text.replace(/^[-•*+]\s*/, '').replace(/^(CĐ|KL|NV)\s*[:：]\s*/i, '').replace(/^\?\s*/, '').trim();
    if (clean.length < 3) return;
    const key = norm(type + kind + clean).slice(0, 200);
    if (items.some((i) => i.key === key)) return;
    items.push({ key, type, kind, text: clean, due: parseDeadline(clean, new Date(m.start || Date.now())), origin, done: seen.has(key) });
  };
  for (const raw of String(m.notes || '').split('\n')) {
    const l = raw.trim();
    if (/^(CĐ|CD)\s*[:：]/i.test(l)) add('directive', 'chi_dao', l, 'ghi chép');
    else if (/^KL\s*[:：]/i.test(l)) add('directive', 'ket_luan', l, 'ghi chép');
    else if (/^NV\s*[:：]/i.test(l) || /^\[\s?\]/.test(l)) add('task', '', l.replace(/^\[\s?\]\s*/, ''), 'ghi chép');
    else if (/^\?/.test(l)) add('task', 'hoi_lai', 'Hỏi lại: ' + l.slice(1).trim(), 'ghi chép');
  }
  const each = (f, fn) => String(m[f] || '').split('\n').map((s) => s.trim()).filter(Boolean).forEach(fn);
  each('directives', (l) => add('directive', 'chi_dao', l, 'Ý kiến chỉ đạo'));
  each('conclusions', (l) => add('directive', 'ket_luan', l, 'Kết luận'));
  each('followUp', (l) => add('task', '', l, 'Nhiệm vụ cần thực hiện'));
  return items;
}

export function processMeeting(id, after) {
  const m = store.get(id);
  const items = extractItems(m);
  const mm = modal('Xử lý sau họp – trích xuất chỉ đạo, kết luận, nhiệm vụ', `
    <p class="hint-box">Phần mềm đề xuất các mục dưới đây từ ghi chép (dòng bắt đầu bằng CĐ:, KL:, NV:, ? và các mục Ý kiến chỉ đạo, Kết luận, Nhiệm vụ). Chọn, sửa nội dung rồi nhấn <b>Tạo</b>. Không có gì được tạo nếu bạn không xác nhận.</p>
    ${
      items.length
        ? `<div class="extract">${items
            .map(
              (it, i) => `<div class="ex-item ${it.done ? 'done' : ''}">
          <input type="checkbox" data-i="${i}" ${it.done ? 'disabled' : 'checked'} aria-label="Chọn">
          <select class="inp sm" data-type="${i}" ${it.done ? 'disabled' : ''}>
            <option value="task" ${it.type === 'task' ? 'selected' : ''}>Nhiệm vụ</option>
            <option value="chi_dao" ${it.kind === 'chi_dao' ? 'selected' : ''}>Ý kiến chỉ đạo</option>
            <option value="ket_luan" ${it.kind === 'ket_luan' ? 'selected' : ''}>Kết luận</option>
          </select>
          <input class="inp" data-text="${i}" value="${esc(it.text)}" ${it.done ? 'disabled' : ''}>
          <input class="inp sm" type="date" data-due="${i}" value="${it.due}" ${it.done ? 'disabled' : ''} title="Thời hạn">
          <span class="muted sm">${it.done ? 'đã tạo' : esc(it.origin)}</span></div>`
            )
            .join('')}</div>
        <div class="actions"><button class="btn" data-close>Đóng</button><button class="btn primary" data-create>Tạo các mục đã chọn</button></div>`
        : '<p class="empty">Không tìm thấy mục nào. Hãy ghi các dòng bắt đầu bằng <b>CĐ:</b>, <b>KL:</b>, <b>NV:</b> hoặc điền mục Ý kiến chỉ đạo / Kết luận / Nhiệm vụ.</p>'
    }`, { wide: true });
  const btn = mm.querySelector('[data-create]');
  if (!btn) return;
  btn.onclick = () => {
    let n = 0;
    const extracted = new Set(m.extracted || []);
    items.forEach((it, i) => {
      const cb = mm.querySelector(`[data-i="${i}"]`);
      if (!cb.checked || it.done) return;
      const t = mm.querySelector(`[data-type="${i}"]`).value;
      const text = mm.querySelector(`[data-text="${i}"]`).value.trim();
      const due = mm.querySelector(`[data-due="${i}"]`).value;
      const common = { meetingId: m.id, projectIds: [...new Set([...(m.projectIds || []), ...detectProjects(text)])], sourceId: m.id };
      if (t === 'task') {
        store.create('task', { ...common, title: text.slice(0, 160), content: text, due, source: BRIEFING_KINDS.includes(m.kind) ? 'ket_luan' : it.kind === 'hoi_lai' ? 'nghien_cuu' : 'ca_nhan' });
      } else {
        store.create('directive', { ...common, kind: t, content: text, deadline: due, by: m.chair, date: m.start, status: 'moi' });
      }
      extracted.add(it.key);
      n++;
    });
    store.patch(m.id, { extracted: [...extracted] }, { immediate: true });
    mm.close();
    toast(`Đã tạo ${n} mục từ cuộc họp`);
    after && after();
  };
}

function exportMenu(id) {
  const m = store.get(id);
  const opts = [
    ['bien_ban', 'Biên bản làm việc (dự thảo)'],
    ['tong_hop', 'Bản tổng hợp nội dung'],
    ['ket_luan', 'Danh sách kết luận'],
    ['nhiem_vu', 'Danh sách nhiệm vụ cần thực hiện'],
    ['bao_cao', 'Nội dung báo cáo lãnh đạo'],
  ];
  const mm = modal('Chuyển ghi chép thành…', `<div class="stack">${opts.map(([k, l]) => `<button class="btn block" data-k="${k}">${l}</button>`).join('')}</div>
    <p class="muted sm">Ghi chép cá nhân không tự động được coi là biên bản chính thức.</p>`);
  mm.onclick = (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    mm.close();
    const label = opts.find((o) => o[0] === b.dataset.k)[1];
    previewDoc(label, meetingDoc(store.get(id), b.dataset.k), `${b.dataset.k}_${fileSafe(m.title)}_${dayKey(new Date(m.start))}`);
  };
}

// ---------- Danh sách cuộc họp ----------
const mState = { q: '', range: 'all' };
export function meetingsView(el, { briefing = false } = {}) {
  const s = mState;
  const today = dayKey();
  let items = store.all('meeting').filter((m) => !AGENDA_ONLY_KINDS.includes(m.kind) && (briefing ? BRIEFING_KINDS.includes(m.kind) : !BRIEFING_KINDS.includes(m.kind)));
  if (s.q) items = items.filter((m) => norm([m.title, m.location, m.chair, m.units, m.notes, m.attendees].join(' ')).includes(norm(s.q)));
  const upcoming = items.filter((m) => dayKey(new Date(m.start)) > today).sort((a, b) => a.start.localeCompare(b.start));
  const todays = items.filter((m) => dayKey(new Date(m.start)) === today).sort((a, b) => a.start.localeCompare(b.start));
  const past = items.filter((m) => dayKey(new Date(m.start)) < today).sort((a, b) => b.start.localeCompare(a.start));
  return `${todays.length ? section('Hôm nay', list(todays), { count: todays.length }) : ''}
    ${upcoming.length ? section('Sắp tới', list(upcoming), { count: upcoming.length }) : ''}
    ${section('Đã diễn ra', list(past.slice(0, 200), { empty: 'Chưa có.' }), { count: past.length })}`;
}

export function meetingsPage(el) {
  el.innerHTML = `${header('Cuộc họp – Làm việc', {
    actions: `<button class="btn" data-plan>${icon('calendar')} Lên lịch</button><button class="btn primary" data-new>${icon('plus')} Họp mới – ghi ngay</button>`,
  })}
  <div class="toolbar"><input class="inp grow" data-q placeholder="Tìm cuộc họp theo tên, địa điểm, chủ trì, đơn vị, nội dung…" value="${esc(mState.q)}"></div>
  <div data-list>${meetingsView(el)}</div>`;
  el.querySelector('[data-new]').onclick = () => newMeeting('hop');
  el.querySelector('[data-plan]').onclick = () => newEventDialog({ kind: 'hop' });
  el.querySelector('[data-q]').oninput = (e) => {
    mState.q = e.target.value;
    el.querySelector('[data-list]').innerHTML = meetingsView(el);
  };
}

// ---------- Phân hệ 4: Giao ban – Hội nghị – Chỉ đạo ----------
const bState = { tab: 'chidao', status: 'open', kind: '' };
export function briefingsPage(el) {
  const s = bState;
  let ds = store.all('directive');
  const counts = { open: ds.filter(isOpen).length, follow: ds.filter((d) => d.followUp && isOpen(d)).length };
  if (s.kind) ds = ds.filter((d) => d.kind === s.kind);
  if (s.status === 'open') ds = ds.filter(isOpen);
  else if (s.status === 'follow') ds = ds.filter((d) => d.followUp && isOpen(d));
  else if (s.status !== 'all') ds = ds.filter((d) => d.status === s.status);
  ds.sort(byDue);
  const body =
    s.tab === 'chidao'
      ? `<div class="toolbar">
        <select class="inp sm" data-status>${[['open', 'Đang theo dõi (chưa xong)'], ['follow', 'Cần kiểm tra, đôn đốc'], ['all', 'Tất cả'], ...Object.entries(STATUS)]
          .map(([k, l]) => `<option value="${k}" ${s.status === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select>
        <select class="inp sm" data-kind><option value="">Mọi loại nội dung</option>${Object.entries(DIRECTIVE_KIND)
          .map(([k, l]) => `<option value="${k}" ${s.kind === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></div>
        <p class="legend"><span class="badge k-chi_dao">Ý kiến chỉ đạo</span> lời chỉ đạo ghi nhận · <span class="badge k-ket_luan">Kết luận chính thức</span> theo thông báo kết luận · <span class="badge k-ghi_chu">Ghi chú cá nhân</span> ý kiến riêng</p>
        ${list(ds, { empty: 'Không có nội dung phù hợp.' })}`
      : meetingsView(el, { briefing: true });
  el.innerHTML = `${header('Hội nghị – Giao ban – Chỉ đạo', {
    sub: `${counts.open} nội dung đang theo dõi · ${counts.follow} cần đôn đốc`,
    actions: `<button class="btn" data-newmeet>${icon('plus')} Giao ban mới</button><button class="btn primary" data-newdir>${icon('plus')} Ghi ý kiến chỉ đạo</button>`,
  })}
  <div class="tabs" data-tabs><button class="${s.tab === 'chidao' ? 'on' : ''}" data-t="chidao">Chỉ đạo – Kết luận</button><button class="${s.tab === 'hop' ? 'on' : ''}" data-t="hop">Giao ban – Hội nghị</button></div>
  ${body}`;
  el.querySelector('[data-tabs]').onclick = (e) => {
    const b = e.target.closest('[data-t]');
    if (b) {
      s.tab = b.dataset.t;
      briefingsPage(el);
    }
  };
  el.querySelector('[data-status]')?.addEventListener('change', (e) => {
    s.status = e.target.value;
    briefingsPage(el);
  });
  el.querySelector('[data-kind]')?.addEventListener('change', (e) => {
    s.kind = e.target.value;
    briefingsPage(el);
  });
  el.querySelector('[data-newmeet]').onclick = () => newMeeting('giao_ban', { title: `Giao ban ngày ${fmtDate(new Date())}` });
  el.querySelector('[data-newdir]').onclick = () => {
    const d = store.create('directive');
    location.hash = `#/directive/${d.id}`;
  };
}
export { fmtDateTime };

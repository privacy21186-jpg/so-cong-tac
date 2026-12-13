// Phân hệ 8: NHẬT KÝ CÔNG TÁC – trang nhật ký mỗi ngày + báo cáo theo kỳ
import * as store from '../store.js';
import { esc, dayKey, parseDay, addDays, fmtDate, fmtLongDate, fmtTime, startOfWeek, firstLine } from '../util.js';
import { titleOf, STATUS, MEETING_KIND, TYPES } from '../schema.js';
import { fieldsHTML, bind, icon, toast } from '../ui.js';
import { header, list, section, isOpen } from './common.js';
import { previewDoc } from '../export.js';

export function ensureJournal(date) {
  let j = store.all('journal').find((x) => x.date === date);
  if (!j) j = store.create('journal', { date, id: 'journal-' + date });
  return j;
}

/** Hoạt động trong một khoảng ngày [from, to] (yyyy-mm-dd) */
export function activity(from, to) {
  const inR = (iso) => {
    if (!iso) return false;
    const d = iso.length === 10 ? iso : dayKey(new Date(iso));
    return d >= from && d <= to;
  };
  const all = store.all();
  const meetings = all.filter((r) => r.type === 'meeting' && inR(r.start)).sort((a, b) => a.start.localeCompare(b.start));
  const tasksDone = all.filter((r) => (r.type === 'task' || r.type === 'directive') && r.status === 'xong' && inR(r.completedAt || r.updatedAt));
  const tasksNew = all.filter((r) => r.type === 'task' && inR(r.createdAt));
  const directives = all.filter((r) => r.type === 'directive' && inR(r.date || r.createdAt));
  const docs = all.filter((r) => r.type === 'doc' && inR(r.createdAt));
  const plogs = all.filter((r) => r.type === 'plog' && inR(r.date));
  const insights = all.filter((r) => r.type === 'insight' && inR(r.createdAt));
  const notes = all.filter((r) => r.type === 'note' && inR(r.createdAt));
  const projIds = new Set();
  for (const r of [...meetings, ...tasksDone, ...tasksNew, ...directives, ...docs, ...plogs, ...insights, ...notes]) (r.projectIds || []).forEach((p) => projIds.add(p));
  const projects = [...projIds].map((id) => store.get(id)).filter(Boolean);
  const units = [...new Set(meetings.flatMap((m) => String(m.units || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean)))];
  return { meetings, tasksDone, tasksNew, directives, docs, plogs, insights, notes, projects, units };
}

export function journalPage(el, { date }) {
  date = date || dayKey();
  const j = ensureJournal(date);
  const a = activity(date, date);
  const d = parseDay(date);
  const pendingTomorrow = store.all('task').filter((t) => isOpen(t) && t.due && t.due <= dayKey(addDays(d, 1)));
  el.innerHTML = `${header('Nhật ký công tác', {
    sub: fmtLongDate(d),
    actions: `<a class="btn" href="#/journal/${dayKey(addDays(d, -1))}">${icon('back')} Hôm trước</a>
      <input type="date" class="inp sm" value="${date}" data-date>
      <a class="btn" href="#/journal/${dayKey(addDays(d, 1))}">Hôm sau ›</a>
      <a class="btn primary" href="#/report">${icon('export')} Báo cáo theo kỳ</a>`,
  })}
  <div class="journal">
    <div class="journal-main">
      <div class="form">${fieldsHTML(j, [
        { f: 'done', label: 'Công việc đã thực hiện', kind: 'area', rows: 6, placeholder: 'Ghi tóm tắt các việc đã làm trong ngày… (có thể nhấn "Điền gợi ý" để lấy từ hoạt động trong sổ)' },
        { f: 'units', label: 'Các đơn vị đã làm việc', placeholder: a.units.join(', ') },
        { f: 'issues', label: 'Những vấn đề còn tồn tại', kind: 'area', rows: 3 },
        { f: 'tomorrow', label: 'Công việc cần tiếp tục ngày hôm sau', kind: 'area', rows: 3 },
        { f: 'reflect', label: 'Ghi chú, tự đánh giá', kind: 'area', rows: 2 },
        { f: 'links', label: 'Tài liệu đính kèm (đường dẫn)', kind: 'links' },
      ])}</div>
      <button class="btn" data-fill>${icon('ai')} Điền gợi ý từ hoạt động trong ngày</button>
    </div>
    <aside class="journal-side">
      <p class="muted sm">Tự động tổng hợp từ sổ</p>
      ${section('Cuộc họp đã tham gia', list(a.meetings, { empty: 'Không có.' }), { count: a.meetings.length })}
      ${section('Nhiệm vụ đã hoàn thành', list(a.tasksDone, { empty: 'Không có.' }), { count: a.tasksDone.length })}
      ${section('Dự án đã xử lý', a.projects.map((p) => `<a class="row" href="#/project/${p.id}"><span class="row-t">${esc(titleOf(p))}</span></a>`).join('') || '<p class="empty sm">Không có.</p>', { count: a.projects.length })}
      ${section('Văn bản đã ghi nhận/nghiên cứu', list(a.docs, { empty: 'Không có.' }), { count: a.docs.length })}
      ${section('Ghi chép khác', list([...a.plogs, ...a.directives, ...a.notes, ...a.insights], { showType: true, empty: 'Không có.' }), {})}
      ${section('Việc đến hạn đến ngày mai', list(pendingTomorrow, { empty: 'Không có.' }), { count: pendingTomorrow.length })}
    </aside>
  </div>`;
  bind(el, j.id);
  el.querySelector('[data-date]').onchange = (e) => e.target.value && (location.hash = `#/journal/${e.target.value}`);
  el.querySelector('[data-fill]').onclick = () => {
    const sug = suggestDay(a);
    const cur = store.get(j.id);
    const patch = {};
    if (sug.done) patch.done = cur.done ? cur.done + '\n' + sug.done : sug.done;
    if (!cur.units && a.units.length) patch.units = a.units.join(', ');
    if (!cur.tomorrow && pendingTomorrow.length) patch.tomorrow = pendingTomorrow.map((t) => '- ' + titleOf(t)).join('\n');
    store.patch(j.id, patch, { immediate: true });
    journalPage(el, { date });
    toast('Đã điền gợi ý – kiểm tra và chỉnh sửa lại');
  };
}

function suggestDay(a) {
  const L = [];
  for (const m of a.meetings) L.push(`- ${fmtTime(m.start)} ${m.title || MEETING_KIND[m.kind]}${m.location ? ' tại ' + m.location : ''}`);
  for (const t of a.tasksDone) L.push(`- Hoàn thành: ${titleOf(t)}`);
  for (const p of a.plogs) L.push(`- ${(store.get((p.projectIds || [])[0])?.code || 'Dự án')}: ${firstLine(p.content, 100)}`);
  for (const d of a.docs) L.push(`- Nghiên cứu văn bản ${titleOf(d)}`);
  return { done: L.join('\n') };
}

// ---------- Báo cáo công tác cá nhân theo kỳ ----------
export function rangeOf(kind, ref = new Date()) {
  const y = ref.getFullYear(),
    m = ref.getMonth();
  if (kind === 'week') {
    const s = startOfWeek(ref);
    return [dayKey(s), dayKey(addDays(s, 6))];
  }
  if (kind === 'month') return [dayKey(new Date(y, m, 1)), dayKey(new Date(y, m + 1, 0))];
  if (kind === 'quarter') {
    const q = Math.floor(m / 3) * 3;
    return [dayKey(new Date(y, q, 1)), dayKey(new Date(y, q + 3, 0))];
  }
  if (kind === 'year') return [`${y}-01-01`, `${y}-12-31`];
  return [dayKey(ref), dayKey(ref)];
}

export function buildReport(from, to) {
  const a = activity(from, to);
  const journals = store.all('journal').filter((j) => j.date >= from && j.date <= to).sort((x, y) => x.date.localeCompare(y.date));
  const openTasks = store.all('task').filter(isOpen);
  const L = [`# BÁO CÁO KẾT QUẢ CÔNG TÁC CÁ NHÂN`, `(DỰ THẢO – tổng hợp từ sổ công tác cá nhân, cần rà soát trước khi sử dụng)`, '', `Thời gian: từ ngày ${fmtDate(from)} đến ngày ${fmtDate(to)}`];
  L.push('', '## I. KẾT QUẢ THỰC HIỆN NHIỆM VỤ');
  L.push('', '### 1. Công việc đã thực hiện');
  const doneLines = journals.filter((j) => j.done && j.done.trim());
  if (doneLines.length) for (const j of doneLines) L.push(`- Ngày ${fmtDate(j.date)}: ${j.done.split('\n').map((s) => s.replace(/^-\s*/, '').trim()).filter(Boolean).join('; ')}`);
  else L.push('- (Chưa ghi nhật ký công việc trong kỳ)');
  L.push('', `### 2. Hội họp, làm việc (${a.meetings.length})`);
  for (const m of a.meetings) L.push(`- ${fmtDate(m.start)}: ${m.title || MEETING_KIND[m.kind]}${m.chair ? ' – chủ trì: ' + m.chair : ''}`);
  L.push('', `### 3. Nhiệm vụ đã hoàn thành (${a.tasksDone.length})`);
  for (const t of a.tasksDone) L.push(`- ${titleOf(t)}${t.result ? ' – kết quả: ' + firstLine(t.result, 120) : ''}`);
  L.push('', `### 4. Theo dõi dự án (${a.projects.length} dự án)`);
  for (const p of a.projects) {
    const logs = a.plogs.filter((x) => (x.projectIds || []).includes(p.id));
    L.push(`- ${p.code} – ${p.name}${logs.length ? ': ' + logs.map((x) => firstLine(x.content, 80)).join('; ') : ''}`);
  }
  L.push('', `### 5. Văn bản đã nghiên cứu, ghi nhận (${a.docs.length})`);
  for (const d of a.docs) L.push(`- ${titleOf(d)}`);
  L.push('', '## II. TỒN TẠI, VƯỚNG MẮC');
  const issues = journals.filter((j) => j.issues && j.issues.trim());
  for (const j of issues) L.push(`- ${j.issues.split('\n').filter(Boolean).join('; ')}`);
  const overdue = openTasks.filter((t) => t.due && t.due < dayKey());
  if (overdue.length) L.push(`- Còn ${overdue.length} nhiệm vụ quá hạn: ${overdue.slice(0, 10).map(titleOf).join('; ')}`);
  if (!issues.length && !overdue.length) L.push('- …');
  L.push('', '## III. NHIỆM VỤ TIẾP THEO');
  for (const t of openTasks.sort((x, y) => (x.due || '9').localeCompare(y.due || '9')).slice(0, 20)) L.push(`- ${titleOf(t)}${t.due ? ' (hạn ' + fmtDate(t.due) + ')' : ''} – ${STATUS[t.status]}`);
  L.push('', '## IV. ĐỀ XUẤT, KIẾN NGHỊ', '- …');
  return L.join('\n');
}

const rState = { kind: 'week', from: '', to: '' };
export function reportPage(el) {
  const s = rState;
  if (!s.from) [s.from, s.to] = rangeOf(s.kind);
  const a = activity(s.from, s.to);
  const days = store.all('journal').filter((j) => j.date >= s.from && j.date <= s.to && (j.done || j.issues)).sort((x, y) => y.date.localeCompare(x.date));
  el.innerHTML = `${header('Tổng hợp nhật ký – Báo cáo công tác', { back: '#/journal' })}
  <div class="toolbar"><div class="seg" data-seg>${[['day', 'Hôm nay'], ['week', 'Tuần này'], ['month', 'Tháng này'], ['quarter', 'Quý này'], ['year', 'Năm nay']]
    .map(([k, l]) => `<button data-v="${k}" class="${s.kind === k ? 'on' : ''}">${l}</button>`)
    .join('')}</div>
    <label class="lbl inline">Từ <input type="date" class="inp sm" data-from value="${s.from}"></label><label class="lbl inline">đến <input type="date" class="inp sm" data-to value="${s.to}"></label>
    <button class="btn primary" data-export>${icon('export')} Xuất báo cáo</button></div>
  <p class="muted">Trong kỳ: ${a.meetings.length} cuộc họp · ${a.tasksDone.length} nhiệm vụ hoàn thành · ${a.projects.length} dự án có ghi chép · ${a.docs.length} văn bản · ${days.length} ngày có nhật ký.</p>
  ${section('Nhật ký trong kỳ', days.map((j) => `<a class="row" href="#/journal/${j.date}"><div class="row-main"><span class="row-t">${fmtLongDate(parseDay(j.date))}</span><span class="row-x">${esc(firstLine(j.done, 200))}</span></div></a>`).join('') || '<p class="empty">Chưa có nhật ký.</p>')}
  ${section('Cuộc họp', list(a.meetings, { empty: 'Không có.' }), { count: a.meetings.length })}
  ${section('Nhiệm vụ hoàn thành', list(a.tasksDone, { empty: 'Không có.' }), { count: a.tasksDone.length })}`;
  el.querySelector('[data-seg]').onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    s.kind = b.dataset.v;
    [s.from, s.to] = rangeOf(s.kind);
    reportPage(el);
  };
  el.querySelector('[data-from]').onchange = (e) => {
    s.from = e.target.value;
    s.kind = '';
    reportPage(el);
  };
  el.querySelector('[data-to]').onchange = (e) => {
    s.to = e.target.value;
    s.kind = '';
    reportPage(el);
  };
  el.querySelector('[data-export]').onclick = () => previewDoc('Báo cáo công tác cá nhân', buildReport(s.from, s.to), `bao-cao-cong-tac_${s.from}_${s.to}`);
}
export { TYPES };

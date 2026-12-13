// KẾT NỐI GOOGLE: cấu hình, Dashboard (chỉ đọc), tra cứu hồ sơ Drive, đồng bộ lịch, xung đột lịch,
// đề xuất cập nhật Dashboard, nhật ký đồng bộ.
import * as store from '../store.js';
import { esc, fmtDate, fmtDateTime, norm, truncate, dayKey, download, stampFile, isSafeUrl } from '../util.js';
import { STATUS, PROPOSAL_STATE, titleOf, TYPES } from '../schema.js';
import { icon, toast, modal, confirmBox, fieldsHTML, bind } from '../ui.js';
import { header, section, list, detailFooter, deleteButton, wireDelete } from './common.js';
import * as auth from '../google/auth.js';
import * as S from '../google/sheets.js';
import * as D from '../google/drive.js';
import { notFound } from './records.js';

const ago = (iso) => (iso ? `${fmtDateTime(iso)}` : 'chưa có');
const stBadge = (st) => `<span class="gstate gs-${st.state}">${esc(st.text)}</span>`;
const link = (u, t) => (isSafeUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t || 'Mở')}</a>` : esc(t || ''));

/** Dòng ghi nguồn & thời điểm cho dữ liệu chính thức */
export function sourceLine() {
  const s = S.snapshot();
  if (!s) return `<p class="src-line warn">Chưa có dữ liệu Dashboard trên máy này. ${auth.cfg().sheetUrl ? 'Kết nối Google rồi bấm "Tải Dashboard".' : 'Cấu hình tại Cài đặt › Kết nối Google.'}</p>`;
  const age = (Date.now() - new Date(s.fetchedAt)) / 3600000;
  return `<p class="src-line ${age > 24 ? 'warn' : ''}">Nguồn: Dashboard "${esc(s.title)}" (chỉ đọc) · dữ liệu tính đến ${fmtDateTime(s.fetchedAt)}${age > 24 ? ' · <b>đã cũ hơn 24 giờ</b>' : ''}</p>`;
}

// =================== TRANG KẾT NỐI GOOGLE ===================
export async function googlePage(el, [sub, arg] = []) {
  if (sub === 'conflicts') return calConflictsPage(el);
  if (sub === 'dash') return dashTablePage(el, arg);
  await S.loadSnapshot();
  const c = auth.cfg();
  const st = auth.status();
  const snap = S.snapshot();
  const { lastSync, readCals, writeCal } = await import('../google/calendar.js');
  const last = await lastSync();
  const log = (await store.getSyncLog()).slice(0, 40);
  const pending = store.all('meeting').filter((m) => m.gcal?.pending);
  const conflicts = store.all('calconflict');
  const props = store.all('proposal').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  el.innerHTML = `${header('Kết nối Google', { back: '#/settings', sub: 'Dashboard (Sheets) · Hồ sơ (Drive) · Lịch (Calendar)' })}
  <section class="card"><div class="card-h"><h2>Trạng thái</h2>${stBadge(st)}</div>
    <p>${st.state === 'da_ket_noi' ? `Quyền đã cấp: ${(st.scopes || []).map((s) => esc(auth.SCOPE_LABEL[s] || s.split('/').pop())).join('; ')}` : 'Mã truy cập Google chỉ giữ trong phiên của tab này, tự hết hạn sau tối đa 1 giờ, bị xóa khi đóng tab, khóa ứng dụng hoặc ngắt kết nối; không lưu lâu dài trên máy, không có trong mã nguồn.'}</p>
    <div class="actions left">${c.clientId ? `<button class="btn primary" data-connect>${icon('google')} ${st.state === 'da_ket_noi' ? 'Kết nối lại' : 'Kết nối Google'}</button>` : ''}
    ${st.state === 'da_ket_noi' ? '<button class="btn" data-disconnect>Ngắt kết nối (thu hồi quyền)</button>' : ''}</div></section>

  <section class="card"><div class="card-h"><h2>Cấu hình</h2></div>
    <form class="form grid2" data-cfg>
      <div class="field span2"><label class="lbl">OAuth Client ID <span class="hint">Tạo theo hướng dẫn tài liệu 07. Không phải mật khẩu.</span></label><input class="inp" name="clientId" value="${esc(c.clientId || '')}" placeholder="xxxxxxxx.apps.googleusercontent.com" autocomplete="off"></div>
      <div class="field span2"><label class="lbl">Địa chỉ trả về cần khai báo trên Google Cloud</label><input class="inp" readonly value="${esc(auth.redirectUri())}"></div>
      <div class="field span2"><label class="lbl">Đường dẫn Dashboard (Google Sheets)</label><input class="inp" name="sheetUrl" value="${esc(c.sheetUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/…"></div>
      <div class="field span2"><label class="lbl">Thư mục gốc hồ sơ (Google Drive)</label><input class="inp" name="driveRootUrl" value="${esc(c.driveRootUrl || '')}" placeholder="https://drive.google.com/drive/folders/…"></div>
      <div class="field"><label class="lbl">Lịch ghi (sự kiện tạo từ Sổ) <span class="hint">Khuyến nghị: lịch riêng "Sổ công tác"</span></label><input class="inp" name="calWrite" value="${esc(c.calWrite || 'primary')}" list="cal-list"></div>
      <div class="field"><label class="lbl">Lịch đọc (cách nhau dấu phẩy)</label><input class="inp" name="calRead" value="${esc((c.calRead || ['primary']).join(', '))}" list="cal-list"></div>
      <datalist id="cal-list" data-cals></datalist>
      <label class="check"><input type="checkbox" name="defaultSync" ${c.defaultSync !== false ? 'checked' : ''}> Lịch mới mặc định đồng bộ Google</label>
      <label class="check"><input type="checkbox" name="autoSync" ${c.autoSync !== false ? 'checked' : ''}> Tự đồng bộ lịch mỗi 5 phút khi đang kết nối</label>
      <div class="actions span2 left"><button class="btn primary">Lưu cấu hình</button>${st.state === 'da_ket_noi' ? '<button type="button" class="btn" data-loadcals>Lấy danh sách lịch</button>' : ''}</div>
    </form></section>

  <section class="card"><div class="card-h"><h2>Dashboard quản lý đầu tư công (chỉ đọc)</h2>${st.state === 'da_ket_noi' && c.sheetUrl ? `<button class="btn sm" data-dash>${icon('sync')} Tải Dashboard</button>` : ''}</div>
    ${sourceLine()}
    ${snap ? `<div class="list">${S.SHEETS.map((s) => `<a class="row" href="#/google/dash/${s.key}"><span class="row-t">${esc(s.label)} <span class="muted">(${esc(s.title)})</span></span><span class="row-m">${snap.sheets[s.key]?.missing ? '<span class="badge over">Không có sheet</span>' : `<b>${snap.sheets[s.key]?.rows.length || 0}</b> dòng`}</span></a>`).join('')}</div>
      ${snap.problems?.length ? `<p class="muted sm">Cảnh báo: ${snap.problems.map(esc).join(' · ')}</p>` : ''}
      <div class="actions left"><button class="btn" data-reconcile>Đối chiếu danh mục dự án vào Sổ</button></div>` : ''}
  </section>

  <section class="card"><div class="card-h"><h2>Lịch Google Calendar</h2>${st.state === 'da_ket_noi' ? `<button class="btn sm" data-sync>${icon('sync')} Đồng bộ ngay</button>` : ''}</div>
    <p class="muted">Đọc: ${readCals().map(esc).join(', ')} · Ghi: ${esc(writeCal())} · Lần đồng bộ cuối: ${ago(last)}</p>
    ${conflicts.length ? `<a class="alert" href="#/google/conflicts">${icon('alert')} ${conflicts.length} xung đột lịch cần anh/chị chọn bản giữ lại</a>` : ''}
    ${pending.length ? `<h3>Thay đổi chờ xác nhận gửi lên Google (${pending.length})</h3><p class="muted sm">Đây là sự kiện có sẵn trên Google mà anh/chị đã sửa tên/giờ/địa điểm trong Sổ.</p>
      ${pending.map((m) => `<div class="pend" data-id="${m.id}"><a href="#/meeting/${m.id}">${esc(m.title)}</a> <span class="muted">${fmtDateTime(m.start)}</span> <button class="btn sm primary" data-ok>Gửi lên Google</button><button class="btn sm" data-no>Bỏ thay đổi, lấy bản Google</button></div>`).join('')}` : ''}
  </section>

  <section class="card"><div class="card-h"><h2>Đề xuất cập nhật Dashboard <span class="cnt">${props.filter((p) => ['nhap', 'duyet'].includes(p.state)).length}</span></h2>${props.length ? '<button class="btn sm" data-export>Xuất danh sách đã duyệt</button>' : ''}</div>
    <p class="hint-box">Sổ <b>không ghi</b> lên Dashboard. Mỗi đề xuất ghi rõ sheet, mã định danh, trường, giá trị cũ/mới và căn cứ; anh/chị duyệt rồi nhập vào Dashboard và đánh dấu "Đã nhập".</p>
    ${props.length ? `<div class="list">${props.map((p) => `<a class="row" href="#/proposal/${p.id}"><div class="row-main"><span class="row-t">${esc(titleOf(p))}</span><span class="row-x">${esc(truncate(`${p.oldValue || '—'} → ${p.newValue || '—'}`, 140))}</span></div><div class="row-m"><span class="badge pr-${p.state}">${esc(PROPOSAL_STATE[p.state])}</span></div></a>`).join('')}</div>` : '<p class="empty">Chưa có đề xuất.</p>'}
  </section>

  <section class="card"><div class="card-h"><h2>Nhật ký đồng bộ</h2></div>
    ${log.length ? `<table class="log"><tbody>${log.map((l) => `<tr class="${l.ok ? '' : 'bad'}"><td>${fmtDateTime(l.ts)}</td><td>${esc({ calendar: 'Lịch', sheets: 'Dashboard', drive: 'Drive' }[l.src] || l.src)}</td><td>${esc(l.msg)}${l.errors?.length ? `<br><small>${l.errors.map(esc).join('<br>')}</small>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Chưa có lần đồng bộ nào.</p>'}
  </section>`;

  const f = el.querySelector('[data-cfg]');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const clientId = f.clientId.value.trim();
    if (clientId && !/\.apps\.googleusercontent\.com$/.test(clientId)) return toast('Client ID phải có dạng …apps.googleusercontent.com', 'err');
    for (const [n, label] of [['sheetUrl', 'Dashboard'], ['driveRootUrl', 'Thư mục gốc']]) if (f[n].value.trim() && !auth.idFromUrl(f[n].value)) return toast(`Đường dẫn ${label} không hợp lệ`, 'err');
    await auth.setCfg({
      clientId,
      sheetUrl: f.sheetUrl.value.trim(),
      driveRootUrl: f.driveRootUrl.value.trim(),
      calWrite: f.calWrite.value.trim() || 'primary',
      calRead: f.calRead.value.split(',').map((x) => x.trim()).filter(Boolean),
      defaultSync: f.defaultSync.checked,
      autoSync: f.autoSync.checked,
    });
    await store.audit('google-cau-hinh', 'Cập nhật cấu hình kết nối Google');
    toast('Đã lưu cấu hình');
    googlePage(el);
  };
  el.querySelector('[data-connect]')?.addEventListener('click', () => {
    try {
      auth.connect();
    } catch (e) {
      toast(e.message, 'err');
    }
  });
  el.querySelector('[data-disconnect]')?.addEventListener('click', async () => {
    await auth.disconnect();
    toast('Đã ngắt kết nối và thu hồi mã truy cập');
    googlePage(el);
  });
  el.querySelector('[data-loadcals]')?.addEventListener('click', async () => {
    try {
      const { listCalendars } = await import('../google/calendar.js');
      const cals = await listCalendars();
      el.querySelector('[data-cals]').innerHTML = cals.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.primary ? ' (chính)' : ''} – ${esc(x.role)}</option>`).join('');
      toast(`Tìm thấy ${cals.length} lịch – chọn trong ô Lịch ghi/Lịch đọc`);
    } catch (e) {
      toast(auth.errMsg(e), 'err');
    }
  });
  el.querySelector('[data-dash]')?.addEventListener('click', () => refreshDash(() => googlePage(el)));
  el.querySelector('[data-reconcile]')?.addEventListener('click', () => reconcileProjects(() => googlePage(el)));
  el.querySelector('[data-sync]')?.addEventListener('click', async () => {
    const { runSync } = await import('./calendar.js');
    runSync(() => googlePage(el));
  });
  el.querySelectorAll('.pend').forEach((row) => {
    row.querySelector('[data-ok]').onclick = async () => {
      const cal = await import('../google/calendar.js');
      cal.confirmPush(row.dataset.id);
      const { runSync } = await import('./calendar.js');
      runSync(() => googlePage(el));
    };
    row.querySelector('[data-no]').onclick = async () => {
      (await import('../google/calendar.js')).discardLocal(row.dataset.id);
      toast('Sẽ lấy lại bản trên Google ở lần đồng bộ sau');
      googlePage(el);
    };
  });
  el.querySelector('[data-export]')?.addEventListener('click', exportProposals);
}

export async function refreshDash(after) {
  toast('Đang tải Dashboard…');
  try {
    const s = await S.refreshSnapshot();
    toast(`Đã tải Dashboard${s.problems.length ? ` (${s.problems.length} cảnh báo)` : ''}`);
  } catch (e) {
    await store.syncLog({ src: 'sheets', ok: false, msg: auth.errMsg(e) });
    toast(auth.errMsg(e), 'err');
  }
  after && after();
}

/** Đối chiếu DANH MỤC DỰ ÁN → các dự án trong Sổ: chỉ cập nhật trường tham chiếu, có xác nhận */
export async function reconcileProjects(after) {
  const rows = S.rows('projects');
  const local = store.all('project');
  const map = (r) => ({
    code: S.col(r, 'Mã dự án'),
    name: S.col(r, 'Tên dự án'),
    group: S.col(r, 'Nhóm dự án'),
    owner: S.col(r, 'Chủ đầu tư'),
    board: S.col(r, 'Ban QLDA'),
    location: S.col(r, 'Địa điểm'),
    capital: S.col(r, 'TMĐT hiện hành', 'TMĐT phê duyệt ban đầu'),
    period: [S.col(r, 'Năm khởi công'), S.col(r, 'Năm hoàn thành theo QĐ')].filter(Boolean).join('–'),
    phase: S.col(r, 'Giai đoạn hiện tại'),
    driveUrl: S.col(r, 'Thư mục hồ sơ trên Drive'),
    sheetUrl: auth.cfg().sheetUrl || '',
  });
  const add = rows.filter((r) => !local.some((p) => p.code === S.col(r, 'Mã dự án')));
  const upd = rows.filter((r) => local.some((p) => p.code === S.col(r, 'Mã dự án')));
  if (!rows.length) return toast('Bản chụp Dashboard chưa có dự án nào', 'err');
  if (!(await confirmBox(`Đối chiếu ${rows.length} dự án từ Dashboard vào Sổ:\n• ${add.length} dự án mới được thêm (chưa đánh dấu theo dõi)\n• ${upd.length} dự án đã có: chỉ cập nhật thông tin tham chiếu (tên, CĐT, Ban QLDA, TMĐT, giai đoạn, thư mục Drive).\nGhi chép, nhận xét cá nhân giữ nguyên. Dashboard không bị thay đổi.`, { ok: 'Đối chiếu' }))) return;
  for (const r of rows) {
    const data = Object.fromEntries(Object.entries(map(r)).filter(([, v]) => v));
    const cur = local.find((p) => p.code === data.code);
    if (cur) store.patch(cur.id, { ...data, officialAt: S.snapshot().fetchedAt }, { quiet: true });
    else store.create('project', { ...data, watch: false, officialAt: S.snapshot().fetchedAt });
  }
  await store.flush();
  await store.audit('doi-chieu-danh-muc', `${add.length} mới, ${upd.length} cập nhật`);
  toast(`Đã đối chiếu: ${add.length} mới, ${upd.length} cập nhật`);
  after && after();
}

// =================== BẢNG DỮ LIỆU DASHBOARD ===================
const DASH_COLS = {
  projects: ['Mã dự án', 'Tên dự án', 'Chủ đầu tư', 'Giai đoạn hiện tại', 'TMĐT hiện hành', 'KH vốn năm', 'Giải ngân năm', 'Tỷ lệ giải ngân năm', 'Cảnh báo tiến độ', 'Mức rủi ro', 'Ngày cập nhật'],
  tasks: ['Mã nhiệm vụ', 'Mã dự án', 'Nội dung nhiệm vụ', 'Đơn vị chủ trì', 'Thời hạn', 'Trạng thái', 'Cảnh báo thời hạn', 'Mã VB nguồn'],
  docs: ['Mã VB', 'Số hiệu', 'Ngày ban hành', 'Cơ quan ban hành', 'Loại văn bản', 'Trích yếu', 'Mã dự án liên quan', 'Trạng thái xử lý', 'Link Drive'],
  docLinks: ['Mã VB', 'Số hiệu', 'Mã dự án', 'Vai trò văn bản', 'Nội dung liên quan'],
  directives: ['Mã CĐ', 'Ngày chỉ đạo', 'Người chỉ đạo', 'Nội dung chỉ đạo', 'Mã dự án', 'Thời hạn', 'Trạng thái', 'Cảnh báo'],
  issues: ['Mã VM', 'Mã dự án', 'Nội dung vướng mắc', 'Mức độ', 'Đơn vị chịu trách nhiệm xử lý', 'Thời hạn xử lý', 'Trạng thái', 'Cảnh báo'],
  progress: ['Mã dự án', 'Giai đoạn', 'Nội dung mốc', 'Hoàn thành theo KH', 'Hoàn thành thực tế', '% KL thực hiện', 'Số ngày chậm', 'Trạng thái mốc', 'Cảnh báo tiến độ'],
  reports: ['Mã BC', 'Tên báo cáo', 'Kỳ báo cáo', 'Cơ quan nhận', 'Hạn nộp', 'Trạng thái', 'Cảnh báo'],
};
const dState = { q: '' };

export function dashTable(key, rows, { actions = false } = {}) {
  const cols = DASH_COLS[key] || [];
  if (!rows.length) return '<p class="empty">Không có dòng nào.</p>';
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}${actions ? '<th></th>' : ''}</tr></thead><tbody>${rows
    .map((r) => {
      const tds = cols.map((c) => {
        const v = S.col(r, c);
        return `<td>${/^https?:/.test(v) ? link(v, 'Mở') : esc(truncate(v, 220))}</td>`;
      });
      let act = '';
      if (actions && key === 'tasks') {
        const id = S.col(r, 'Mã nhiệm vụ');
        const t = store.all('task').find((x) => x.officialId === id);
        act = `<td>${t ? `<a class="btn sm" href="#/task/${t.id}">Theo dõi cá nhân</a>` : `<button class="btn sm" data-follow="${esc(id)}">+ Theo dõi</button>`}</td>`;
      }
      return `<tr>${tds.join('')}${act}</tr>`;
    })
    .join('')}</tbody></table></div>`;
}

async function dashTablePage(el, key) {
  await S.loadSnapshot();
  const def = S.SHEETS.find((s) => s.key === key);
  if (!def) return notFound(el);
  let rows = S.rows(key);
  if (dState.q) rows = rows.filter((r) => norm(Object.values(r).join(' ')).includes(norm(dState.q)));
  el.innerHTML = `${header(def.label, { back: '#/google', sub: `Sheet "${esc(def.title)}" · chỉ đọc` })}${sourceLine()}
  <div class="toolbar"><input class="inp grow" data-q placeholder="Lọc theo mã, nội dung, đơn vị…" value="${esc(dState.q)}"></div>
  ${dashTable(key, rows, { actions: true })}`;
  const q = el.querySelector('[data-q]');
  q.oninput = () => {
    dState.q = q.value;
    const pos = q.selectionStart;
    dashTablePage(el, key).then(() => {
      const n = el.querySelector('[data-q]');
      n.focus();
      n.setSelectionRange(pos, pos);
    });
  };
  wireFollow(el);
}

/** Tạo nhiệm vụ cá nhân LIÊN KẾT tới nhiệm vụ chính thức (không sao chép thành nhiệm vụ thứ hai trên Dashboard) */
export function followOfficial(id) {
  const ex = store.all('task').find((t) => t.officialId === id);
  if (ex) return ex;
  const r = S.rows('tasks').find((x) => S.col(x, 'Mã nhiệm vụ') === id);
  if (!r) return null;
  const codes = S.col(r, 'Mã dự án').split(/[;,\s]+/).filter(Boolean);
  const pids = store.all('project').filter((p) => codes.includes(p.code)).map((p) => p.id);
  return store.create('task', {
    officialId: id,
    title: truncate(S.col(r, 'Nội dung nhiệm vụ'), 160),
    content: S.col(r, 'Nội dung nhiệm vụ'),
    due: S.toDay(S.col(r, 'Thời hạn')),
    partners: [S.col(r, 'Đơn vị chủ trì'), S.col(r, 'Đơn vị phối hợp')].filter(Boolean).join('; '),
    source: S.col(r, 'Loại nguồn giao').toLowerCase().includes('chỉ đạo') ? 'lanh_dao' : 'ket_luan',
    status: S.isOfficialDone(S.col(r, 'Trạng thái')) ? 'xong' : 'chua',
    projectIds: pids,
    notes: `Theo dõi cá nhân của nhiệm vụ ${id} trên Dashboard (căn cứ: ${S.col(r, 'Số hiệu, ngày VB nguồn') || S.col(r, 'Mã VB nguồn')}).`,
  });
}
export function wireFollow(el) {
  el.querySelectorAll('[data-follow]').forEach(
    (b) =>
      (b.onclick = () => {
        const t = followOfficial(b.dataset.follow);
        if (t) location.hash = `#/task/${t.id}`;
      })
  );
}

/** Khối "Nhiệm vụ trên Dashboard" trong phân hệ Nhiệm vụ */
export function officialTasksSection() {
  const all = S.rows('tasks');
  if (!S.snapshot()) return '';
  const open = all.filter((r) => !S.isOfficialDone(S.col(r, 'Trạng thái')));
  return section('Nhiệm vụ trên Dashboard (chính thức, chỉ đọc)', sourceLine() + dashTable('tasks', open, { actions: true }), { count: open.length, more: '<a class="more" href="#/google/dash/tasks">Tất cả</a>' });
}

// =================== THẺ DỰ ÁN: DỮ LIỆU CHÍNH THỨC & HỒ SƠ DRIVE ===================
export function officialTab(p) {
  const d = S.forProject(p.code);
  if (!S.snapshot()) return sourceLine();
  if (!d.info) return sourceLine() + `<p class="empty">Không thấy mã ${esc(p.code)} trong DANH MỤC DỰ ÁN của Dashboard.</p>`;
  const i = d.info;
  const kv = (label, ...names) => {
    const v = S.col(i, ...names);
    return v ? `<dt>${esc(label)}</dt><dd>${/^https?:/.test(v) ? link(v, 'Mở thư mục') : esc(v)}</dd>` : '';
  };
  return `${sourceLine()}
  <section class="card"><div class="card-h"><h2>Thông tin chung</h2><span class="muted sm">Dòng ${i._row} sheet DANH MỤC DỰ ÁN</span></div><dl class="kv">
    ${kv('Tên dự án', 'Tên dự án')}${kv('Nhóm', 'Nhóm dự án')}${kv('Chủ đầu tư', 'Chủ đầu tư')}${kv('Ban QLDA', 'Ban QLDA')}${kv('Đơn vị thụ hưởng', 'Đơn vị thụ hưởng')}${kv('Địa điểm', 'Địa điểm')}${kv('Nguồn vốn', 'Nguồn vốn')}
    ${kv('QĐ chủ trương', 'QĐ chủ trương đầu tư')}${kv('QĐ phê duyệt dự án', 'QĐ phê duyệt dự án')}${kv('QĐ điều chỉnh gần nhất', 'QĐ điều chỉnh gần nhất')}
    ${kv('Giai đoạn hiện tại', 'Giai đoạn hiện tại')}${kv('Cán bộ phụ trách', 'Cán bộ phụ trách')}${kv('Thư mục hồ sơ', 'Thư mục hồ sơ trên Drive')}${kv('Độ tin cậy dữ liệu', 'Độ tin cậy dữ liệu')}${kv('Trạng thái dữ liệu', 'Trạng thái dữ liệu')}${kv('Ngày cập nhật (Dashboard)', 'Ngày cập nhật')}
  </dl></section>
  <section class="card"><div class="card-h"><h2>Vốn và giải ngân <span class="muted sm">(triệu đồng)</span></h2></div><dl class="kv">
    ${kv('TMĐT hiện hành', 'TMĐT hiện hành')}${kv('KH vốn trung hạn', 'KH vốn trung hạn')}${kv('Lũy kế vốn đã giao', 'Lũy kế vốn năm đã giao')}${kv('KH vốn năm', 'KH vốn năm')}${kv('Giải ngân năm', 'Giải ngân năm')}${kv('Tỷ lệ giải ngân năm', 'Tỷ lệ giải ngân năm')}${kv('Lũy kế giải ngân', 'Lũy kế giải ngân')}
    ${kv('Cảnh báo tiến độ', 'Cảnh báo tiến độ')}${kv('Cảnh báo giải ngân', 'Cảnh báo giải ngân')}${kv('Mức rủi ro', 'Mức rủi ro')}
  </dl>${S.col(i, 'Ghi chú') ? `<p class="muted sm pre">${esc(S.col(i, 'Ghi chú'))}</p>` : ''}</section>
  ${section('Mốc tiến độ', dashTable('progress', d.progress), { count: d.progress.length })}
  ${section('Khó khăn, vướng mắc', dashTable('issues', d.issues), { count: d.issues.length })}
  ${section('Nhiệm vụ chính thức', dashTable('tasks', d.tasks, { actions: true }), { count: d.tasks.length })}
  ${section('Chỉ đạo', dashTable('directives', d.directives), { count: d.directives.length })}
  ${section('Văn bản liên quan (Sổ văn bản)', dashTable('docs', d.docs), { count: d.docs.length })}`;
}

/** Hồ sơ Drive của dự án: thư mục lấy từ Dashboard hoặc trường "Thư mục hồ sơ" của dự án */
export async function filesTab(box, p) {
  const url = S.col(S.projectRow(p.code), 'Thư mục hồ sơ trên Drive') || p.driveUrl;
  const id = auth.idFromUrl(url);
  if (!id) {
    box.innerHTML = '<p class="empty">Chưa có đường dẫn thư mục hồ sơ (cột "Thư mục hồ sơ trên Drive" của Dashboard hoặc mục Thông tin nhận diện).</p>';
    return;
  }
  const head = `<p class="src-line">Thư mục hồ sơ gốc: ${link(url, 'Mở trên Google Drive')} · Sổ chỉ hiển thị tên và đường dẫn; không sửa, di chuyển hay xóa tài liệu.</p>`;
  if (!auth.isConnected()) {
    box.innerHTML = head + `<p class="empty">${esc(auth.status().text)}. Kết nối Google để xem danh mục thư mục con ngay trong Sổ; hoặc bấm "Mở trên Google Drive".</p>`;
    return;
  }
  box.innerHTML = head + '<p class="muted">Đang tải danh mục hồ sơ…</p>';
  try {
    const items = await D.listChildren(id);
    box.innerHTML =
      head +
      (items.length
        ? `<div class="files">${items
            .map((f) =>
              D.isFolder(f)
                ? `<details class="dfolder" data-fid="${esc(f.id)}"><summary>${icon('folder')} ${esc(f.name)} <a class="muted sm" href="${esc(D.linkOf(f))}" target="_blank" rel="noopener">mở</a></summary><div class="dkids muted sm">Đang tải…</div></details>`
                : fileRow(f)
            )
            .join('')}</div>`
        : '<p class="empty">Thư mục trống.</p>');
    box.querySelectorAll('details.dfolder').forEach((d) =>
      d.addEventListener('toggle', async () => {
        if (!d.open || d.dataset.loaded) return;
        d.dataset.loaded = '1';
        const kids = d.querySelector('.dkids');
        try {
          const fs = await D.listChildren(d.dataset.fid);
          kids.innerHTML = fs.length ? fs.map(fileRow).join('') : '<p class="muted sm">(trống)</p>';
        } catch (e) {
          kids.innerHTML = `<p class="err-t">${esc(auth.errMsg(e))}</p>`;
        }
      })
    );
  } catch (e) {
    box.innerHTML = head + `<p class="err-t">${esc(auth.errMsg(e))}</p>`;
  }
}
const fileRow = (f) => `<a class="frow" href="${esc(D.linkOf(f))}" target="_blank" rel="noopener"><span class="badge">${esc(D.typeLabel(f))}</span><span class="fname">${esc(f.name)}</span><span class="muted sm">${fmtDate(f.modifiedTime)}</span></a>`;

// =================== TRA CỨU HỒ SƠ ===================
const sState = { q: '', type: '' };
/** Tìm trong Sổ văn bản (Dashboard) theo số hiệu, ngày, cơ quan, loại, mã DA, trích yếu */
export function searchDocsSnapshot(q) {
  const n = norm(q);
  if (!n) return [];
  const terms = n.split(/\s+/);
  return S.rows('docs').filter((r) => {
    const hay = norm([S.col(r, 'Mã VB'), S.col(r, 'Số hiệu'), S.col(r, 'Ngày ban hành'), S.toDay(S.col(r, 'Ngày ban hành')), S.col(r, 'Cơ quan ban hành'), S.col(r, 'Loại văn bản'), S.col(r, 'Nhóm nghiệp vụ'), S.col(r, 'Trích yếu'), S.col(r, 'Mã dự án liên quan')].join(' '));
    return terms.every((t) => hay.includes(t));
  });
}

export async function drivePage(el) {
  await S.loadSnapshot();
  const s = sState;
  const vb = searchDocsSnapshot(s.q);
  el.innerHTML = `${header('Tra cứu hồ sơ', { sub: 'Sổ văn bản (Dashboard) và tệp trên Google Drive · chỉ xem, mở tài liệu gốc trên Drive' })}
  <form class="toolbar" data-f><input class="inp grow" name="q" value="${esc(s.q)}" placeholder="Tên/mã dự án, số văn bản, ngày (2026-12-09), cơ quan, loại hồ sơ…">
  <select class="inp sm" name="type"><option value="">Mọi loại tệp</option><option value="pdf" ${s.type === 'pdf' ? 'selected' : ''}>PDF</option><option value="office" ${s.type === 'office' ? 'selected' : ''}>Văn bản/Bảng tính</option><option value="folder" ${s.type === 'folder' ? 'selected' : ''}>Thư mục</option></select>
  <button class="btn primary">${icon('search')} Tìm</button></form>
  ${auth.cfg().driveRootUrl ? `<p class="src-line">Thư mục gốc: ${link(auth.cfg().driveRootUrl, 'Mở trên Google Drive')}</p>` : ''}
  ${s.q ? section('Trong Sổ văn bản (Dashboard)', sourceLine() + dashTable('docs', vb), { count: vb.length }) : ''}
  ${s.q ? `<section class="card"><div class="card-h"><h2>Tệp trên Google Drive</h2></div><div data-drive>${auth.isConnected() ? '<p class="muted">Đang tìm…</p>' : `<p class="empty">${esc(auth.status().text)} – chưa tìm được trên Drive.</p>`}</div></section>` : '<p class="empty">Nhập từ khóa để tìm.</p>'}`;
  const f = el.querySelector('[data-f]');
  f.onsubmit = (e) => {
    e.preventDefault();
    s.q = f.q.value.trim();
    s.type = f.type.value;
    drivePage(el);
  };
  const box = el.querySelector('[data-drive]');
  if (box && auth.isConnected()) {
    try {
      const files = await D.search(s.q, { type: s.type });
      box.innerHTML = files.length ? `<div class="files">${files.map(fileRow).join('')}</div>` : '<p class="empty">Không tìm thấy tệp phù hợp (hoặc tài khoản không có quyền xem).</p>';
    } catch (e) {
      box.innerHTML = `<p class="err-t">${esc(auth.errMsg(e))}</p>`;
    }
  }
}

/** Hộp chọn tài liệu Drive để đính kèm đường dẫn. Trả về {id, name, url} hoặc null. */
export function pickDriveFile() {
  return new Promise((resolve) => {
    let done = false;
    const m = modal('Chọn tài liệu trên Google Drive', `<form class="toolbar" data-f><input class="inp grow" name="q" placeholder="Số văn bản, tên tệp, mã dự án…" autocomplete="off"><button class="btn primary">Tìm</button></form><div class="pick-list" data-list><p class="muted pad">${auth.isConnected() ? 'Nhập từ khóa để tìm.' : esc(auth.status().text) + ' – vẫn tìm được trong Sổ văn bản của Dashboard (nếu đã tải).'}</p></div>`, {
      onClose: () => !done && resolve(null),
      wide: true,
    });
    const f = m.querySelector('[data-f]');
    const box = m.querySelector('[data-list]');
    setTimeout(() => f.q.focus(), 30);
    let found = [];
    f.onsubmit = async (e) => {
      e.preventDefault();
      const q = f.q.value.trim();
      found = searchDocsSnapshot(q)
        .filter((r) => isSafeUrl(S.col(r, 'Link Drive')))
        .map((r) => ({ id: auth.idFromUrl(S.col(r, 'Link Drive')), name: `${S.col(r, 'Số hiệu')} – ${S.col(r, 'Trích yếu')}`, url: S.col(r, 'Link Drive'), sub: `Sổ văn bản ${S.col(r, 'Mã VB')}` }));
      box.innerHTML = '<p class="muted pad">Đang tìm…</p>';
      if (auth.isConnected()) {
        try {
          found.push(...(await D.search(q)).map((x) => ({ id: x.id, name: x.name, url: D.linkOf(x), sub: `${D.typeLabel(x)} · ${fmtDate(x.modifiedTime)}` })));
        } catch (err) {
          box.innerHTML = `<p class="err-t pad">${esc(auth.errMsg(err))}</p>`;
        }
      }
      box.innerHTML = (found.map((x, i) => `<button class="pick-item" data-i="${i}">${esc(x.name)}<small>${esc(x.sub)}</small></button>`).join('') || '<p class="muted pad">Không tìm thấy.</p>') + (box.querySelector('.err-t')?.outerHTML || '');
    };
    box.onclick = (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      done = true;
      m.close();
      resolve(found[Number(b.dataset.i)]);
    };
  });
}

// =================== ĐỀ XUẤT CẬP NHẬT DASHBOARD ===================
const PROP_FIELDS = [
  { f: 'state', label: 'Tình trạng', kind: 'select', options: PROPOSAL_STATE },
  { f: 'sheet', label: 'Sheet trên Dashboard', placeholder: 'VD: SỔ NHIỆM VỤ' },
  { f: 'key', label: 'Mã định danh dòng', placeholder: 'VD: NV-2026-0001 (để trống nếu là dòng mới)' },
  { f: 'field', label: 'Cột cần cập nhật', placeholder: 'VD: Trạng thái' },
  { f: 'oldValue', label: 'Giá trị hiện tại trên Dashboard', kind: 'area', rows: 2 },
  { f: 'newValue', label: 'Giá trị đề xuất', kind: 'area', rows: 3 },
  { f: 'reason', label: 'Căn cứ (mã văn bản, biên bản, link minh chứng)', kind: 'area', rows: 2, cls: 'span2' },
  { f: 'projectIds', label: 'Dự án', kind: 'projects', cls: 'span2' },
];

/** Tạo đề xuất cập nhật trạng thái/kết quả của một nhiệm vụ chính thức từ nhiệm vụ theo dõi cá nhân */
export function proposeFromTask(t) {
  const r = t.officialId ? S.rows('tasks').find((x) => S.col(x, 'Mã nhiệm vụ') === t.officialId) : null;
  const MAP = { xong: 'Hoàn thành', dang: 'Đang thực hiện', chua: 'Chưa thực hiện', cho_y_kien: 'Chờ ý kiến', cho_ho_so: 'Chờ hồ sơ' };
  return store.create('proposal', {
    sheet: 'SỔ NHIỆM VỤ',
    key: t.officialId || '',
    field: t.officialId ? 'Trạng thái; Kết quả; Link minh chứng' : 'Dòng mới',
    oldValue: r ? `Trạng thái: ${S.col(r, 'Trạng thái')}\nKết quả: ${S.col(r, 'Kết quả')}\nLink minh chứng: ${S.col(r, 'Link minh chứng')}` : '',
    newValue: t.officialId
      ? `Trạng thái: ${MAP[t.status] || STATUS[t.status]}\nKết quả: ${t.result || ''}\nLink minh chứng: ${t.evidence || ''}`
      : `Nội dung nhiệm vụ: ${t.title}\nMã dự án: ${(t.projectIds || []).map((id) => store.get(id)?.code).filter(Boolean).join('; ')}\nĐơn vị phối hợp: ${t.partners || ''}\nThời hạn: ${t.due ? t.due.split('-').reverse().join('/') : ''}`,
    reason: [t.meetingId && store.get(t.meetingId) ? `Cuộc họp: ${titleOf(store.get(t.meetingId))}` : '', t.evidence].filter(Boolean).join('\n'),
    taskId: t.id,
    projectIds: [...(t.projectIds || [])],
  });
}

export function proposalDetail(el, { id }) {
  const p = store.get(id);
  if (!p || p.type !== 'proposal') return notFound(el);
  el.innerHTML = `${header('Đề xuất cập nhật Dashboard', { back: '#/google', actions: deleteButton(p) })}
  <p class="hint-box">Sổ không ghi lên Dashboard. Sau khi duyệt, anh/chị nhập nội dung này vào Dashboard (đúng sheet, đúng dòng có mã định danh; không nhập vào cột công thức nền xám) và ghi một dòng ở LỊCH SỬ CẬP NHẬT, rồi chọn "Đã nhập lên Dashboard".</p>
  ${p.taskId && store.get(p.taskId) ? `<p class="from">Từ nhiệm vụ: <a href="#/task/${p.taskId}">${esc(titleOf(store.get(p.taskId)))}</a></p>` : ''}
  <div class="form grid2">${fieldsHTML(p, PROP_FIELDS)}</div>
  <div class="actions left"><button class="btn" data-copy>Sao chép nội dung</button></div>${detailFooter(p)}`;
  bind(el, id, { onChange: (f, v) => f === 'state' && store.audit('de-xuat-dashboard', `${p.key || 'dòng mới'}: ${v}`) });
  wireDelete(el, p, '#/google');
  el.querySelector('[data-copy]').onclick = async () => {
    const x = store.get(id);
    const text = `Sheet: ${x.sheet}\nMã: ${x.key || '(dòng mới)'}\nCột: ${x.field}\nGiá trị hiện tại: ${x.oldValue}\nGiá trị đề xuất: ${x.newValue}\nCăn cứ: ${x.reason}`;
    try {
      await navigator.clipboard.writeText(text);
      toast('Đã sao chép');
    } catch {
      toast('Không sao chép được – hãy chọn và sao chép thủ công', 'err');
    }
  };
}

function exportProposals() {
  const ps = store.all('proposal').filter((p) => p.state === 'duyet');
  if (!ps.length) return toast('Chưa có đề xuất nào ở trạng thái "Đã duyệt"', 'err');
  const cell = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
  const csv = ['Sheet,Mã định danh,Cột,Giá trị hiện tại,Giá trị đề xuất,Căn cứ', ...ps.map((p) => [p.sheet, p.key, p.field, p.oldValue, p.newValue, p.reason].map(cell).join(','))].join('\r\n');
  download(`de-xuat-cap-nhat-dashboard_${stampFile()}.csv`, '﻿' + csv, 'text/csv');
  store.audit('xuat-de-xuat', `${ps.length} đề xuất`);
}

// =================== XUNG ĐỘT LỊCH ===================
function calConflictsPage(el) {
  const cs = store.all('calconflict');
  const show = (k, v) => (k === 'start' || k === 'end' ? (v ? fmtDateTime(new Date(v).toISOString()) : '—') : k === 'cancelled' ? (v ? 'Đã hủy' : 'Không') : v || '—');
  const LBL = { title: 'Tên sự kiện', start: 'Bắt đầu', end: 'Kết thúc', location: 'Địa điểm', cancelled: 'Hủy' };
  el.innerHTML = `${header('Xung đột lịch Google', { back: '#/google', sub: 'Cùng một sự kiện đã được sửa ở cả Sổ và Google Calendar. Sổ không tự ghi đè – chọn bản giữ lại.' })}
  ${
    cs
      .map((c) => {
        const m = store.get(c.meetingId);
        const keys = Object.keys(LBL).filter((k) => JSON.stringify(c.local[k]) !== JSON.stringify(c.remote[k]));
        return `<article class="card conflict" data-id="${c.id}"><div class="card-h"><h2>${m ? `<a href="#/meeting/${m.id}">${esc(m.title)}</a>` : '(đã xóa)'}</h2><span class="muted sm">Phát hiện ${fmtDateTime(c.detectedAt)}</span></div>
        <table class="diff"><thead><tr><th>Trường</th><th>Trong Sổ</th><th>Trên Google</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${LBL[k]}</td><td>${esc(show(k, c.local[k]))}</td><td>${esc(show(k, c.remote[k]))}</td></tr>`).join('')}</tbody></table>
        <div class="actions"><button class="btn" data-r="google">Lấy bản trên Google</button><button class="btn primary" data-r="so">Giữ bản trong Sổ (gửi lên Google)</button></div></article>`;
      })
      .join('') || '<p class="empty">Không có xung đột lịch.</p>'
  }`;
  el.querySelectorAll('.conflict').forEach((card) =>
    card.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      b.disabled = true;
      try {
        const { resolveCalConflict } = await import('../google/calendar.js');
        const r = await resolveCalConflict(card.dataset.id, b.dataset.r);
        toast(r === 'again' ? 'Google vừa có thay đổi mới – xem lại xung đột' : 'Đã xử lý xung đột', r === 'again' ? 'err' : '');
      } catch (err) {
        toast(auth.errMsg(err), 'err');
      }
      calConflictsPage(el);
    })
  );
}
export { TYPES, list };

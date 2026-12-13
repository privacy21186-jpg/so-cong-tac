// ĐỌC DASHBOARD QUẢN LÝ ĐẦU TƯ CÔNG (Google Sheets) – CHỈ ĐỌC
// - Đọc theo TÊN CỘT (không theo vị trí ô) nên chèn/đổi thứ tự cột trên Dashboard không làm sai dữ liệu.
// - Kết quả lưu thành BẢN CHỤP riêng (không trộn với ghi chép cá nhân), có thời điểm tải và trạng thái từng sheet.
// - Không có lệnh ghi nào lên bảng tính trong tệp này.
import * as store from '../store.js';
import { api, idFromUrl, cfg, GError } from './auth.js';
import { norm } from '../util.js';

// Các sheet được đọc. key: tên dùng trong Sổ; title: tên sheet trên Dashboard; id: cột mã định danh
export const SHEETS = [
  { key: 'projects', title: 'DANH MỤC DỰ ÁN', id: 'Mã dự án', label: 'Danh mục dự án' },
  { key: 'tasks', title: 'SỔ NHIỆM VỤ', id: 'Mã nhiệm vụ', label: 'Sổ nhiệm vụ' },
  { key: 'docs', title: 'SỔ VĂN BẢN', id: 'Mã VB', label: 'Sổ văn bản' },
  { key: 'docLinks', title: 'LIÊN KẾT VĂN BẢN - DỰ ÁN', id: 'Mã VB', label: 'Liên kết văn bản – dự án' },
  { key: 'directives', title: 'CHỈ ĐẠO', id: 'Mã CĐ', label: 'Chỉ đạo' },
  { key: 'issues', title: 'VƯỚNG MẮC', id: 'Mã VM', label: 'Vướng mắc' },
  { key: 'progress', title: 'TIẾN ĐỘ', id: 'Mã dự án', label: 'Tiến độ (mốc)' },
  { key: 'reports', title: 'LỊCH BÁO CÁO', id: 'Mã BC', label: 'Lịch báo cáo' },
];

const SNAP_KEY = 'dash.snapshot';
let snap = null; // bộ nhớ đệm

export const sheetIdOf = () => idFromUrl(cfg().sheetUrl);

/** Tìm dòng tiêu đề (dòng có ô = tên cột mã định danh) trong 8 dòng đầu */
export function parseSheet(values, idHeader) {
  const want = norm(idHeader);
  const hi = (values || []).slice(0, 8).findIndex((row) => (row || []).some((c) => norm(c).trim() === want));
  if (hi < 0) return { error: `Không thấy cột "${idHeader}" ở các dòng tiêu đề`, headers: [], rows: [] };
  const headers = values[hi].map((h) => String(h || '').trim());
  const idCol = headers.findIndex((h) => norm(h) === want);
  const rows = [];
  for (const raw of values.slice(hi + 1)) {
    if (!raw || !String(raw[idCol] || '').trim()) continue; // bỏ dòng trống/dòng không có mã
    const o = {};
    headers.forEach((h, i) => {
      if (h) o[h] = String(raw[i] ?? '').trim();
    });
    o._row = values.indexOf(raw) + 1; // số dòng trên bảng tính (để đối chiếu)
    rows.push(o);
  }
  return { headers, rows, headerRow: hi + 1 };
}

// batchGet cần nhiều tham số ranges cùng tên – dựng URL riêng
async function batchGet(id, ranges) {
  const u = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet`);
  ranges.forEach((r) => u.searchParams.append('ranges', r));
  u.searchParams.set('valueRenderOption', 'FORMATTED_VALUE');
  return api(u.toString());
}

/** Tải Dashboard → bản chụp. Trả về bản chụp mới (đã lưu). */
export async function refreshSnapshot() {
  const id = sheetIdOf();
  if (!id) throw new GError('config', 'Chưa nhập đường dẫn Dashboard (Cài đặt › Kết nối Google).');
  const meta = await api(`https://sheets.googleapis.com/v4/spreadsheets/${id}`, { query: { fields: 'properties.title,sheets.properties.title' } });
  const titles = new Set((meta.sheets || []).map((s) => s.properties.title));
  const present = SHEETS.filter((s) => titles.has(s.title));
  const vr = present.length ? (await batchGet(id, present.map((s) => `'${s.title.replace(/'/g, "''")}'!A1:BZ3000`))).valueRanges || [] : [];
  const out = { fetchedAt: new Date().toISOString(), spreadsheetId: id, title: meta.properties?.title || '', sheets: {}, problems: [] };
  for (const s of SHEETS) {
    const i = present.indexOf(s);
    if (i < 0) {
      out.problems.push(`Không có sheet "${s.title}" trên Dashboard`);
      out.sheets[s.key] = { title: s.title, missing: true, headers: [], rows: [] };
      continue;
    }
    const parsed = parseSheet(vr[i]?.values || [], s.id);
    if (parsed.error) out.problems.push(`${s.title}: ${parsed.error}`);
    out.sheets[s.key] = { title: s.title, ...parsed };
  }
  await store.setMetaSecure(SNAP_KEY, out);
  snap = out;
  await store.syncLog({ src: 'sheets', ok: true, msg: `Tải Dashboard: ${Object.values(out.sheets).map((x) => x.rows.length).reduce((a, b) => a + b, 0)} dòng từ ${present.length} sheet${out.problems.length ? ` · ${out.problems.length} cảnh báo` : ''}` });
  return out;
}

export async function loadSnapshot() {
  if (!snap) snap = (await store.getMetaSecure(SNAP_KEY)) || null;
  return snap;
}
export const snapshot = () => snap;
/** Bỏ bản chụp khỏi bộ nhớ (khi khóa ứng dụng); bản lưu trên máy vẫn còn (đã mã hóa nếu bật mã hóa) */
export const forget = () => (snap = null);
export async function clearSnapshot() {
  snap = null;
  await store.setMeta(SNAP_KEY, null);
}

// ---------- Truy cập theo tên cột (chịu được khác biệt nhỏ về chữ hoa/dấu cách) ----------
/** Lấy giá trị theo một trong các tên cột (so khớp không dấu, bỏ ngoặc) */
export function col(row, ...names) {
  if (!row) return '';
  const keys = Object.keys(row);
  for (const n of names) {
    const want = norm(n);
    const k = keys.find((x) => norm(x) === want) || keys.find((x) => norm(x).startsWith(want));
    if (k && row[k] !== '') return row[k];
  }
  return '';
}
export const rows = (key) => snap?.sheets?.[key]?.rows || [];

/** dd/mm/yyyy (định dạng Dashboard) → yyyy-mm-dd */
export function toDay(v) {
  const m = String(v || '').match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return /^\d{4}-\d{2}-\d{2}/.test(v || '') ? v.slice(0, 10) : '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

const codesIn = (s) => String(s || '').split(/[;,\s]+/).map((x) => x.trim()).filter(Boolean);

export function projectRow(code) {
  return rows('projects').find((r) => col(r, 'Mã dự án') === code);
}
/** Mọi dữ liệu chính thức của một dự án (theo mã DA) */
export function forProject(code) {
  const has = (r) => codesIn(col(r, 'Mã dự án', 'Mã dự án liên quan')).includes(code);
  const linkedVB = new Set(rows('docLinks').filter((r) => col(r, 'Mã dự án') === code).map((r) => col(r, 'Mã VB')));
  return {
    info: projectRow(code),
    tasks: rows('tasks').filter(has),
    docs: rows('docs').filter((r) => has(r) || linkedVB.has(col(r, 'Mã VB'))),
    directives: rows('directives').filter(has),
    issues: rows('issues').filter(has),
    progress: rows('progress').filter(has),
  };
}

/** Phân loại giai đoạn dự án cho thống kê trang chủ */
export function phaseGroup(phase) {
  const p = norm(phase);
  if (!p) return 'khac';
  if (/quyet toan|hoan thanh|ban giao|ket thuc/.test(p)) return 'hoan_thanh';
  if (/chuan bi|chu truong|lap du an|khao sat|tham dinh|phe duyet du an|da phe duyet/.test(p)) return 'chuan_bi';
  if (/thuc hien|thi cong|lua chon nha thau|thiet ke|giai phong|gpmb|dau thau|hop dong/.test(p)) return 'thuc_hien';
  return 'khac';
}
export const PHASE_LABEL = { chuan_bi: 'Chuẩn bị đầu tư', thuc_hien: 'Đang thực hiện', hoan_thanh: 'Đã hoàn thành', khac: 'Chưa phân loại' };

export const isOfficialDone = (st) => /hoan thanh|da xu ly|dong|da bao cao|da gui/.test(norm(st));

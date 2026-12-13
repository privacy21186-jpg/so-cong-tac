// Tiện ích chung: id, ngày giờ tiếng Việt, chuẩn hóa tìm kiếm, escape HTML
export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export const nowISO = () => new Date().toISOString();

export const pad = (n) => String(n).padStart(2, '0');

/** yyyy-mm-dd theo giờ địa phương */
export const dayKey = (d = new Date()) => {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

export const parseDay = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const WD = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export const fmtDate = (v) => {
  if (!v) return '';
  const d = v instanceof Date ? v : (v.length === 10 ? parseDay(v) : new Date(v));
  if (isNaN(d)) return '';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const fmtTime = (v) => {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fmtDateTime = (v) => (v ? `${fmtTime(v)} ${fmtDate(v)}` : '');
export const fmtWeekday = (d) => WD[(d instanceof Date ? d : new Date(d)).getDay()];
export const fmtLongDate = (d = new Date()) =>
  `${fmtWeekday(d)}, ngày ${pad(d.getDate())} tháng ${pad(d.getMonth() + 1)} năm ${d.getFullYear()}`;

/** Giá trị cho input type=datetime-local */
export const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (v) => (v ? new Date(v).toISOString() : '');

export const relDays = (dayStr) => {
  if (!dayStr) return null;
  const t = parseDay(dayKey());
  const d = parseDay(dayStr.slice(0, 10));
  return Math.round((d - t) / 86400000);
};

export const startOfWeek = (d = new Date()) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (x.getDay() + 6) % 7; // Thứ Hai = 0
  return addDays(x, -wd);
};

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Bỏ dấu tiếng Việt, chữ thường – dùng cho tìm kiếm */
export const norm = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

export const debounce = (fn, ms) => {
  let t;
  const f = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  f.cancel = () => clearTimeout(t);
  return f;
};

export const truncate = (s, n = 160) => {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

export const firstLine = (s, n = 90) => truncate(String(s ?? '').split('\n').find((l) => l.trim()) || '', n);

export const download = (filename, content, mime = 'application/json') => {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
};

export const stampFile = () => {
  const d = new Date();
  return `${dayKey(d)}_${pad(d.getHours())}${pad(d.getMinutes())}`;
};

export const isSafeUrl = (u) => /^(https?:|mailto:)/i.test(String(u || '').trim());

// KHO DỮ LIỆU TRUNG TÂM
// - Bộ nhớ đệm toàn bộ bản ghi (Map) để hiển thị/tìm kiếm tức thời
// - Ghi IndexedDB sau 250 ms kể từ lần gõ cuối, và GHI NGAY khi ẩn ứng dụng/khóa màn hình/đóng trang
// - Nhật ký ghi tức thời (journal) trong localStorage: ghi ĐỒNG BỘ ở từng lần gõ,
//   dùng để phục hồi nếu ứng dụng bị đóng đột ngột trước khi IndexedDB kịp ghi
// - Version vector cho mỗi bản ghi để đồng bộ nhiều thiết bị, phát hiện xung đột
import * as db from './db.js';
import { uid, nowISO, debounce } from './util.js';
import { defaults } from './schema.js';
import { encryptJSON, decryptJSON, createCryptoConfig, unlockWith } from './crypto.js';

const JOURNAL_PREFIX = 'sct.j.';
const SYS = new Set(['vv', 'updatedAt', 'createdAt', 'id', 'type', '_conflict', 'deleted', 'deletedAt']);

const cache = new Map();
const pending = new Set(); // id cần ghi xuống IDB
const listeners = new Set();
let key = null; // CryptoKey khi bật mã hóa
let cryptoConfig = null;
let deviceId = null;
let settings = {};
let lastSavedAt = null;
let saveError = null;
let writing = Promise.resolve();
let state = 'init'; // init | locked | ready

export const getState = () => state;
export const isEncrypted = () => !!cryptoConfig;
export const getDeviceId = () => deviceId;
export const getSettings = () => settings;
export const saveInfo = () => ({ pending: pending.size, lastSavedAt, error: saveError });

export function on(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(ev, data) {
  for (const fn of listeners) {
    try {
      fn(ev, data);
    } catch (e) {
      console.error(e);
    }
  }
}

// ---------- Khởi động ----------
export async function init() {
  await db.openDB();
  let dev = await db.get('meta', 'device');
  if (!dev) {
    dev = { key: 'device', id: 'thiet-bi-' + uid().slice(0, 8), createdAt: nowISO() };
    await db.put('meta', dev);
  }
  deviceId = dev.id;
  settings = (await db.get('meta', 'settings'))?.value || {};
  const c = await db.get('meta', 'crypto');
  cryptoConfig = c ? c.value : null;
  if (cryptoConfig) {
    state = 'locked';
    return { locked: true };
  }
  await loadAll();
  const recovered = await recoverJournal();
  state = 'ready';
  return { locked: false, recovered };
}

async function loadAll() {
  cache.clear();
  const rows = await db.getAll('records');
  for (const row of rows) {
    const r = row.enc ? await decryptJSON(key, row.enc) : row;
    cache.set(r.id, r);
  }
}

export async function unlock(password) {
  const k = await unlockWith(password, cryptoConfig);
  if (!k) return false;
  key = k;
  await loadAll();
  state = 'ready';
  await audit('mo-khoa', 'Mở khóa ứng dụng');
  emit('unlocked');
  return true;
}

export async function lock() {
  if (!cryptoConfig) return false;
  await flush();
  key = null;
  cache.clear();
  state = 'locked';
  emit('locked');
  return true;
}

// ---------- Truy vấn ----------
export const get = (id) => cache.get(id);
export function all(type, { includeDeleted = false } = {}) {
  const out = [];
  for (const r of cache.values()) {
    if (type && r.type !== type) continue;
    if (!includeDeleted && r.deleted) continue;
    out.push(r);
  }
  return out;
}
export const allRaw = () => [...cache.values()];
export const count = () => cache.size;

// ---------- Ghi ----------
function bump(r) {
  r.vv = { ...(r.vv || {}) };
  r.vv[deviceId] = (r.vv[deviceId] || 0) + 1;
  r.updatedAt = nowISO();
}

export function create(type, fields = {}) {
  const r = { ...defaults(type), ...fields, id: fields.id || uid(), type, createdAt: nowISO() };
  bump(r);
  cache.set(r.id, r);
  journalWrite(r.id, r);
  schedule(r.id, true);
  emit('change', { id: r.id, type, created: true });
  return r;
}

/** Cập nhật một/vài trường. Bộ nhớ đệm đổi ngay; đĩa được ghi sau 250 ms hoặc khi flush() */
export function patch(id, fields, { immediate = false, quiet = false } = {}) {
  const r = cache.get(id);
  if (!r) return null;
  let changed = false;
  for (const [k, v] of Object.entries(fields)) {
    if (JSON.stringify(r[k]) !== JSON.stringify(v)) {
      r[k] = v;
      changed = true;
    }
  }
  if (!changed) return r;
  bump(r);
  journalWrite(id, r);
  schedule(id, immediate);
  if (!quiet) emit('change', { id, type: r.type });
  return r;
}

export function remove(id) {
  const r = patch(id, { deleted: true, deletedAt: nowISO() }, { immediate: true });
  if (r) audit('xoa', `Chuyển vào thùng rác: ${r.type} ${id}`);
  return r;
}
export function restore(id) {
  return patch(id, { deleted: false, deletedAt: '' }, { immediate: true });
}
/** Xóa vĩnh viễn (chỉ từ thùng rác, đã xác nhận). Giữ "bia mộ" rỗng để đồng bộ không hồi sinh bản ghi. */
export async function purge(id) {
  const r = cache.get(id);
  if (!r) return;
  const tomb = { id, type: r.type, deleted: true, purged: true, deletedAt: nowISO(), createdAt: r.createdAt, vv: r.vv };
  bump(tomb);
  cache.set(id, tomb);
  await writeRecords([tomb]);
  await audit('xoa-vinh-vien', `${r.type} ${id}`);
  emit('change', { id, type: r.type });
}

const flushSoon = debounce(() => flush(), 250);
function schedule(id, immediate) {
  pending.add(id);
  emit('saving');
  if (immediate) flush();
  else flushSoon();
}

async function toRow(r) {
  if (!key) return r;
  return { id: r.id, enc: await encryptJSON(key, r) };
}

async function writeRecords(records) {
  const rows = [];
  for (const r of records) rows.push(await toRow(r));
  await db.putMany('records', rows);
}

/** Ghi mọi thay đổi đang chờ xuống IndexedDB. An toàn khi gọi nhiều lần. */
export function flush() {
  flushSoon.cancel();
  writing = writing.then(async () => {
    if (!pending.size || state !== 'ready') return;
    const ids = [...pending];
    pending.clear();
    const recs = ids.map((id) => cache.get(id)).filter(Boolean);
    const snap = recs.map((r) => ({ id: r.id, ts: r.updatedAt }));
    try {
      await writeRecords(recs);
      saveError = null;
      lastSavedAt = new Date();
      for (const s of snap) journalClear(s.id, s.ts);
      emit('saved');
    } catch (e) {
      console.error('Lỗi ghi dữ liệu', e);
      for (const id of ids) pending.add(id);
      saveError = e.message || String(e);
      emit('save-error', saveError);
      setTimeout(() => flush(), 2000);
    }
  });
  return writing;
}

// ---------- Nhật ký ghi tức thời (chống mất dữ liệu) ----------
function journalWrite(id, r) {
  if (key) return; // Khi bật mã hóa không ghi bản rõ ra localStorage
  try {
    localStorage.setItem(JOURNAL_PREFIX + id, JSON.stringify(r));
  } catch {
    /* hết dung lượng localStorage: vẫn còn ghi IDB */
  }
}
function journalClear(id, ts) {
  try {
    const raw = localStorage.getItem(JOURNAL_PREFIX + id);
    if (!raw) return;
    const j = JSON.parse(raw);
    if (j.updatedAt <= ts) localStorage.removeItem(JOURNAL_PREFIX + id);
  } catch {
    localStorage.removeItem(JOURNAL_PREFIX + id);
  }
}
/** Khi khởi động: áp dụng các thay đổi chưa kịp ghi vào IndexedDB */
async function recoverJournal() {
  const recovered = [];
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(JOURNAL_PREFIX)) keys.push(k);
  }
  for (const k of keys) {
    try {
      const j = JSON.parse(localStorage.getItem(k));
      const cur = cache.get(j.id);
      if (!cur || (j.updatedAt > cur.updatedAt && JSON.stringify(j) !== JSON.stringify(cur))) {
        cache.set(j.id, j);
        recovered.push(j);
      }
    } catch {
      /* bỏ qua mục hỏng */
    }
  }
  if (recovered.length) {
    await writeRecords(recovered);
    await audit('phuc-hoi-tu-dong', `Phục hồi ${recovered.length} bản ghi chưa kịp lưu`);
  }
  for (const k of keys) localStorage.removeItem(k);
  return recovered.length;
}

// ---------- Cài đặt, nhật ký thao tác ----------
export async function setSettings(patchObj) {
  settings = { ...settings, ...patchObj };
  await db.put('meta', { key: 'settings', value: settings });
  emit('settings');
}
export async function getMeta(k) {
  return (await db.get('meta', k))?.value;
}
export async function setMeta(k, value) {
  await db.put('meta', { key: k, value });
}

/** Dữ liệu phụ (bản chụp Dashboard, trạng thái đồng bộ): mã hóa khi đã bật mã hóa */
export async function setMetaSecure(k, value) {
  await db.put('meta', { key: k, value: key ? { enc: await encryptJSON(key, value) } : value });
}
export async function getMetaSecure(k) {
  const v = (await db.get('meta', k))?.value;
  if (v && v.enc) return key ? decryptJSON(key, v.enc) : null;
  return v;
}

// ---------- Nhật ký đồng bộ (Google) ----------
const SYNC_LOG_MAX = 300;
export async function syncLog(entry) {
  const list = (await getMeta('sync.log')) || [];
  list.unshift({ ts: nowISO(), ...entry });
  await setMeta('sync.log', list.slice(0, SYNC_LOG_MAX));
  emit('synclog', entry);
}
export async function getSyncLog() {
  return (await getMeta('sync.log')) || [];
}

export async function audit(action, detail = '') {
  try {
    await db.put('audit', { ts: nowISO(), action, detail, device: deviceId });
  } catch (e) {
    console.warn(e);
  }
}
export async function auditLog() {
  return (await db.getAll('audit')).reverse();
}

// ---------- Mã hóa ----------
export async function enableEncryption(password) {
  await flush();
  const { config, key: k } = await createCryptoConfig(password);
  key = k;
  await writeRecords([...cache.values()]);
  await reencryptBackups(null, k);
  await db.put('meta', { key: 'crypto', value: config });
  cryptoConfig = config;
  clearJournal();
  await audit('bat-ma-hoa', 'Bật mã hóa dữ liệu lưu trữ');
}
export async function disableEncryption(password) {
  const k = await unlockWith(password, cryptoConfig);
  if (!k) return false;
  await flush();
  const old = key;
  key = null;
  await writeRecords([...cache.values()]);
  await reencryptBackups(old, null);
  await db.del('meta', 'crypto');
  await db.del('meta', 'secrets');
  cryptoConfig = null;
  await audit('tat-ma-hoa', 'Tắt mã hóa dữ liệu lưu trữ');
  return true;
}
export async function changePassword(oldPw, newPw) {
  const k = await unlockWith(oldPw, cryptoConfig);
  if (!k) return false;
  await flush();
  const secrets = await getSecrets();
  const { config, key: nk } = await createCryptoConfig(newPw);
  key = nk;
  await writeRecords([...cache.values()]);
  await reencryptBackups(k, nk);
  await db.put('meta', { key: 'crypto', value: config });
  cryptoConfig = config;
  if (secrets) await setSecrets(secrets);
  await audit('doi-mat-khau', 'Đổi mật khẩu ứng dụng');
  return true;
}
function clearJournal() {
  const ks = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(JOURNAL_PREFIX)) ks.push(k);
  }
  ks.forEach((k) => localStorage.removeItem(k));
}

// Bí mật (ví dụ khóa API Claude) – CHỈ lưu khi đã bật mã hóa
export async function setSecrets(obj) {
  if (!key) throw new Error('Cần bật mật khẩu/mã hóa trước khi lưu khóa truy cập.');
  await db.put('meta', { key: 'secrets', value: await encryptJSON(key, obj) });
}
export async function getSecrets() {
  const box = (await db.get('meta', 'secrets'))?.value;
  if (!box || !key) return null;
  try {
    return await decryptJSON(key, box);
  } catch {
    return null;
  }
}

// ---------- Bản sao lưu nội bộ ----------
export async function storeBackup(entry, payload) {
  const data = key ? { enc: await encryptJSON(key, payload) } : { data: payload };
  await db.put('backups', { ...entry, ...data });
}
export async function listBackups() {
  const list = await db.getAll('backups');
  return list.map(({ data, enc, ...meta }) => meta).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function loadBackup(id) {
  const b = await db.get('backups', id);
  if (!b) return null;
  return b.enc ? decryptJSON(key, b.enc) : b.data;
}
export const deleteBackup = (id) => db.del('backups', id);
async function reencryptBackups(oldKey, newKey) {
  const list = await db.getAll('backups');
  const out = [];
  for (const b of list) {
    const payload = b.enc ? await decryptJSON(oldKey, b.enc) : b.data;
    const { data, enc, ...meta } = b;
    out.push(newKey ? { ...meta, enc: await encryptJSON(newKey, payload) } : { ...meta, data: payload });
  }
  if (out.length) await db.putMany('backups', out);
}

// ---------- Thay thế toàn bộ dữ liệu (phục hồi) ----------
export async function replaceAllRecords(records) {
  await flush();
  const rows = [];
  for (const r of records) rows.push(await toRow(r));
  await db.replaceAll('records', rows);
  cache.clear();
  for (const r of records) cache.set(r.id, r);
  clearJournal();
  emit('change', { bulk: true });
}

// ---------- Đồng bộ: so sánh version vector & hợp nhất ----------
export function compareVV(a = {}, b = {}) {
  let gt = false,
    lt = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] || 0,
      y = b[k] || 0;
    if (x > y) gt = true;
    if (x < y) lt = true;
  }
  if (gt && lt) return 2; // đồng thời – có thể xung đột
  if (gt) return 1;
  if (lt) return -1;
  return 0;
}
const maxVV = (a = {}, b = {}) => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = Math.max(o[k] || 0, v);
  return o;
};
export function contentOf(r) {
  const o = {};
  for (const k of Object.keys(r).sort()) if (!SYS.has(k)) o[k] = r[k];
  o.deleted = !!r.deleted;
  return JSON.stringify(o);
}

/**
 * Hợp nhất bản ghi từ thiết bị khác/bản sao lưu.
 * KHÔNG BAO GIỜ ghi đè âm thầm: khi hai bên cùng sửa, giữ bản tại máy và tạo bản ghi "xung đột" chứa bản kia.
 */
export async function mergeRecords(incoming) {
  await flush();
  const res = { added: 0, updated: 0, conflicts: 0, unchanged: 0 };
  const toWrite = [];
  for (const inc of incoming) {
    if (!inc || !inc.id || !inc.type || inc.localOnly) continue;
    const loc = cache.get(inc.id);
    if (!loc) {
      cache.set(inc.id, inc);
      toWrite.push(inc);
      res.added++;
      continue;
    }
    const c = compareVV(loc.vv, inc.vv);
    if (c === 0 || c === 1) {
      res.unchanged++;
      continue;
    }
    if (c === -1) {
      cache.set(inc.id, inc);
      toWrite.push(inc);
      res.updated++;
      continue;
    }
    // Đồng thời
    if (contentOf(loc) === contentOf(inc) || inc.purged || loc.purged) {
      const winner = loc.purged || inc.purged ? (loc.purged ? loc : inc) : loc;
      const m = { ...winner, vv: maxVV(loc.vv, inc.vv) };
      cache.set(m.id, m);
      toWrite.push(m);
      res.unchanged++;
      continue;
    }
    const conflict = {
      ...defaults('conflict'),
      id: uid(),
      type: 'conflict',
      localOnly: true,
      recordId: loc.id,
      recordType: loc.type,
      mine: JSON.parse(JSON.stringify(loc)),
      theirs: inc,
      detectedAt: nowISO(),
      createdAt: nowISO(),
    };
    bump(conflict);
    const m = { ...loc, vv: maxVV(loc.vv, inc.vv), _conflict: conflict.id };
    bump(m);
    cache.set(m.id, m);
    cache.set(conflict.id, conflict);
    toWrite.push(m, conflict);
    res.conflicts++;
  }
  if (toWrite.length) await writeRecords(toWrite);
  emit('change', { bulk: true });
  return res;
}

/** Giải quyết xung đột: 'mine' | 'theirs' | 'merge' */
export async function resolveConflict(conflictId, how) {
  const c = cache.get(conflictId);
  if (!c) return;
  const loc = cache.get(c.recordId);
  if (loc) {
    if (how === 'theirs') {
      const fields = {};
      for (const [k, v] of Object.entries(c.theirs)) if (!SYS.has(k)) fields[k] = v;
      fields.deleted = !!c.theirs.deleted;
      patch(loc.id, { ...fields, _conflict: '' }, { immediate: true });
    } else if (how === 'merge') {
      const fields = { _conflict: '' };
      for (const [k, v] of Object.entries(c.theirs)) {
        if (SYS.has(k)) continue;
        const mine = loc[k];
        if (typeof v === 'string' && typeof mine === 'string' && v.trim() && mine.trim() !== v.trim()) {
          fields[k] = mine.includes(v) ? mine : v.includes(mine) ? v : `${mine}\n\n— Nội dung từ thiết bị khác —\n${v}`;
        } else if (Array.isArray(v) && Array.isArray(mine)) {
          fields[k] = [...new Set([...mine, ...v])];
        }
      }
      patch(loc.id, fields, { immediate: true });
    } else {
      patch(loc.id, { _conflict: '' }, { immediate: true });
    }
  }
  patch(conflictId, { deleted: true, resolved: how, deletedAt: nowISO() }, { immediate: true });
  await audit('giai-quyet-xung-dot', `${c.recordType} ${c.recordId}: ${how}`);
}

// Đảm bảo ghi xuống đĩa khi ẩn ứng dụng / khóa màn hình / đóng trang
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  window.addEventListener('pagehide', () => flush());
  window.addEventListener('beforeunload', (e) => {
    flush();
    if (pending.size) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

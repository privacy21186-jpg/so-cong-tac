// SAO LƯU – PHỤC HỒI – ĐỒNG BỘ QUA TỆP/THƯ MỤC
import * as store from './store.js';
import * as idb from './db.js';
import { uid, nowISO, download, stampFile } from './util.js';
import { sealWithPassword, openWithPassword, sha256 } from './crypto.js';

export const FORMAT = 'so-cong-tac-ca-nhan';
const KEEP_AUTO = 20;

/** Tạo gói dữ liệu đầy đủ (dùng cho sao lưu và đồng bộ) */
export async function buildPackage(kind = 'backup') {
  await store.flush();
  let records = store.allRaw();
  if (kind === 'sync') records = records.filter((r) => !r.localOnly);
  const body = JSON.stringify(records);
  return {
    format: FORMAT,
    kind,
    version: 1,
    createdAt: nowISO(),
    device: store.getDeviceId(),
    count: records.length,
    checksum: await sha256(body),
    settings: kind === 'backup' ? store.getSettings() : undefined,
    records,
  };
}

/** Kiểm tra tính toàn vẹn của gói trước khi phục hồi */
export async function verifyPackage(pkg) {
  if (!pkg || pkg.format !== FORMAT || !Array.isArray(pkg.records)) throw new Error('Tệp không đúng định dạng sao lưu của Sổ công tác.');
  if (pkg.count !== pkg.records.length) throw new Error('Số bản ghi không khớp – tệp có thể bị hỏng.');
  const sum = await sha256(JSON.stringify(pkg.records));
  if (pkg.checksum && sum !== pkg.checksum) throw new Error('Mã kiểm tra (SHA-256) không khớp – tệp có thể bị hỏng hoặc bị sửa.');
  return true;
}

export async function createBackup(kind = 'manual', label = '') {
  const pkg = await buildPackage('backup');
  const entry = { id: uid(), createdAt: pkg.createdAt, kind, label, count: pkg.count, checksum: pkg.checksum, size: JSON.stringify(pkg).length };
  await store.storeBackup(entry, pkg);
  await store.setMeta('lastBackup', { at: pkg.createdAt, kind });
  await pruneAuto();
  await store.audit('sao-luu', `${kind}: ${pkg.count} bản ghi`);
  if (kind === 'auto') await backupToFolder(pkg).catch(() => {});
  return entry;
}

async function pruneAuto() {
  const list = (await store.listBackups()).filter((b) => b.kind === 'auto');
  for (const b of list.slice(KEEP_AUTO)) await store.deleteBackup(b.id);
}

/** Sao lưu tự động: mỗi ngày một bản (và khi có nhiều thay đổi) */
export async function autoBackupIfDue() {
  const last = await store.getMeta('lastBackup');
  const hours = Number(store.getSettings().autoBackupHours || 24);
  if (!last || Date.now() - new Date(last.at).getTime() > hours * 3600 * 1000) {
    if (store.count() > 0) return createBackup('auto');
  }
  return null;
}

/** Xuất tệp sao lưu. Nếu có mật khẩu xuất tệp, tệp được mã hóa AES-256 */
export async function exportFile(password = '') {
  const pkg = await buildPackage('backup');
  const out = password ? { format: FORMAT, kind: 'backup', ...(await sealWithPassword(password, pkg)) } : pkg;
  download(`so-cong-tac_sao-luu_${stampFile()}${password ? '_ma-hoa' : ''}.json`, JSON.stringify(out));
  await store.setMeta('lastExport', nowISO());
  await store.audit('xuat-du-lieu', `${pkg.count} bản ghi${password ? ' (mã hóa)' : ''}`);
  return pkg.count;
}

/** Đọc tệp sao lưu/đồng bộ (tự giải mã nếu cần) */
export async function readFile(file, askPassword) {
  const text = await file.text();
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('Không đọc được tệp (không phải JSON).');
  }
  if (obj.encrypted) {
    const pw = await askPassword();
    if (!pw) throw new Error('Đã hủy.');
    try {
      obj = await openWithPassword(pw, obj);
    } catch {
      throw new Error('Mật khẩu tệp không đúng.');
    }
  }
  await verifyPackage(obj);
  return obj;
}

/** Phục hồi: 'replace' thay toàn bộ (có tạo bản an toàn trước) hoặc 'merge' hợp nhất */
export async function restorePackage(pkg, mode = 'replace') {
  await verifyPackage(pkg);
  if (mode === 'merge') {
    const res = await store.mergeRecords(pkg.records);
    await store.audit('phuc-hoi-hop-nhat', JSON.stringify(res));
    return res;
  }
  await createBackup('pre-restore', 'Bản an toàn trước khi phục hồi');
  await store.replaceAllRecords(pkg.records);
  // Kiểm tra lại sau phục hồi
  const after = store.allRaw().length;
  if (after !== pkg.records.length) throw new Error(`Phục hồi chưa đầy đủ: ${after}/${pkg.records.length}`);
  await store.audit('phuc-hoi', `Thay toàn bộ bằng bản sao lưu ${pkg.createdAt} (${after} bản ghi)`);
  return { restored: after };
}

// ---------- Đồng bộ qua tệp/thư mục dùng chung ----------
// Cách 1 (mọi thiết bị): Xuất "gói đồng bộ" -> chuyển qua OneDrive/iCloud/Google Drive/USB -> Nhập ở thiết bị kia.
// Cách 2 (Windows, Chrome/Edge): chọn thư mục đồng bộ (ví dụ thư mục OneDrive/Google Drive trên máy);
//   ứng dụng tự ghi gói của thiết bị này và đọc gói của các thiết bị khác định kỳ.
export async function exportSyncFile(password = '') {
  const pkg = await buildPackage('sync');
  const out = password ? { format: FORMAT, kind: 'sync', device: pkg.device, ...(await sealWithPassword(password, pkg)) } : pkg;
  download(`so-cong-tac_dong-bo_${store.getDeviceId()}_${stampFile()}.json`, JSON.stringify(out));
  await store.setMeta('lastSync', nowISO());
  await store.audit('dong-bo-xuat', `${pkg.count} bản ghi`);
}

export async function importSyncPackage(pkg) {
  await verifyPackage(pkg);
  const res = await store.mergeRecords(pkg.records);
  await store.setMeta('lastSync', nowISO());
  await store.audit('dong-bo-nhap', `Từ ${pkg.device}: ${JSON.stringify(res)}`);
  return res;
}

// Mật khẩu gói đồng bộ: chỉ giữ trong bộ nhớ của phiên làm việc, không lưu xuống đĩa
let syncPassword = '';
export const setSyncPassword = (pw) => (syncPassword = pw || '');
export const hasSyncPassword = () => !!syncPassword;

export const folderSyncSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

async function getHandle(name) {
  const h = await idb.get('meta', name);
  return h?.value || null;
}

export async function chooseFolder(name = 'syncDir') {
  const dir = await window.showDirectoryPicker({ id: name, mode: 'readwrite' });
  await idb.put('meta', { key: name, value: dir });
  await store.audit('chon-thu-muc', name);
  return dir.name;
}
export async function folderName(name = 'syncDir') {
  const h = await getHandle(name);
  return h ? h.name : '';
}
async function ensurePermission(dir, interactive) {
  const opts = { mode: 'readwrite' };
  if ((await dir.queryPermission(opts)) === 'granted') return true;
  if (!interactive) return false;
  return (await dir.requestPermission(opts)) === 'granted';
}

async function writeJSON(dir, filename, obj) {
  const fh = await dir.getFileHandle(filename, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(obj));
  await w.close();
}

/** Đồng bộ với thư mục: ghi gói của mình, đọc & hợp nhất gói của các thiết bị khác */
export async function syncFolder(interactive = false) {
  const dir = await getHandle('syncDir');
  if (!dir) throw new Error('Chưa chọn thư mục đồng bộ.');
  if (!(await ensurePermission(dir, interactive))) throw new Error('Cần cấp quyền truy cập thư mục đồng bộ.');
  const total = { added: 0, updated: 0, conflicts: 0, unchanged: 0, files: 0 };
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind !== 'file' || !name.startsWith('so-cong-tac_goi_') || name.includes(store.getDeviceId())) continue;
    try {
      let pkg = JSON.parse(await (await handle.getFile()).text());
      if (pkg.encrypted) {
        if (!syncPassword) continue;
        pkg = await openWithPassword(syncPassword, pkg);
      }
      const r = await importSyncPackage(pkg);
      for (const k of ['added', 'updated', 'conflicts', 'unchanged']) total[k] += r[k];
      total.files++;
    } catch (e) {
      console.warn('Bỏ qua gói', name, e);
    }
  }
  const mine = await buildPackage('sync');
  const out = syncPassword ? { format: FORMAT, kind: 'sync', device: mine.device, ...(await sealWithPassword(syncPassword, mine)) } : mine;
  await writeJSON(dir, `so-cong-tac_goi_${store.getDeviceId()}.json`, out);
  await store.setMeta('lastSync', nowISO());
  return total;
}

async function backupToFolder(pkg) {
  const dir = await getHandle('backupDir');
  if (!dir || !(await ensurePermission(dir, false))) return;
  await writeJSON(dir, `so-cong-tac_sao-luu_${stampFile()}.json`, pkg);
}

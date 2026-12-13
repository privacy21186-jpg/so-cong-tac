// TRA CỨU HỒ SƠ GOOGLE DRIVE – CHỈ XEM TÊN, THƯ MỤC, ĐƯỜNG DẪN (quyền drive.metadata.readonly)
// Không đọc nội dung tệp, không tạo/sửa/xóa/di chuyển/đổi tên tệp hay thư mục.
// Hồ sơ nằm trong Drive dùng chung (Shared Drive) nên mọi lệnh bật supportsAllDrives/includeItemsFromAllDrives.
import { api, idFromUrl, cfg } from './auth.js';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const FIELDS = 'nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime,parents)';
const ALL = { supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', corpora: 'allDrives' };
export const FOLDER = 'application/vnd.google-apps.folder';

const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
export const rootId = () => idFromUrl(cfg().driveRootUrl);

/** Liệt kê nội dung trực tiếp của một thư mục (thư mục trước, theo tên) */
export async function listChildren(folderId, { foldersOnly = false } = {}) {
  const out = [];
  let pageToken;
  do {
    const r = await api(FILES, {
      query: { ...ALL, q: `${q(folderId)} in parents and trashed = false${foldersOnly ? ` and mimeType = ${q(FOLDER)}` : ''}`, fields: FIELDS, pageSize: 200, orderBy: 'folder,name', pageToken },
    });
    out.push(...(r.files || []));
    pageToken = r.nextPageToken;
  } while (pageToken && out.length < 1000);
  return out;
}

/**
 * Tìm hồ sơ theo tên dự án, mã dự án, số văn bản, ngày (yyyy-mm-dd như trong tên tệp), cơ quan, loại…
 * Tìm trong tên tệp và nội dung đã được Google lập chỉ mục (fullText). Kết quả chỉ là tên + đường dẫn.
 */
export async function search(text, { type = '', limit = 60 } = {}) {
  const terms = String(text || '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!terms.length) return [];
  const clauses = terms.map((t) => `(name contains ${q(t)} or fullText contains ${q(t)})`);
  if (type === 'folder') clauses.push(`mimeType = ${q(FOLDER)}`);
  else if (type === 'pdf') clauses.push(`mimeType = 'application/pdf'`);
  else if (type === 'office') clauses.push(`(mimeType contains 'word' or mimeType contains 'sheet' or mimeType contains 'document' or mimeType contains 'spreadsheet')`);
  clauses.push('trashed = false');
  const r = await api(FILES, { query: { ...ALL, q: clauses.join(' and '), fields: FIELDS, pageSize: limit } });
  return r.files || [];
}

export async function getFile(id) {
  return api(`${FILES}/${id}`, { query: { supportsAllDrives: 'true', fields: 'id,name,mimeType,webViewLink,modifiedTime,parents' } });
}

export const isFolder = (f) => f.mimeType === FOLDER;
export const linkOf = (f) => f.webViewLink || (isFolder(f) ? `https://drive.google.com/drive/folders/${f.id}` : `https://drive.google.com/file/d/${f.id}/view`);
export function typeLabel(f) {
  const m = f.mimeType || '';
  if (m === FOLDER) return 'Thư mục';
  if (m.includes('pdf')) return 'PDF';
  if (m.includes('spreadsheet') || m.includes('sheet') || m.includes('excel')) return 'Bảng tính';
  if (m.includes('document') || m.includes('word')) return 'Văn bản';
  if (m.includes('presentation')) return 'Trình chiếu';
  if (m.startsWith('image/')) return 'Ảnh';
  return 'Tệp';
}

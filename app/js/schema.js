// Mô hình dữ liệu: các loại bản ghi, danh mục, trạng thái
// Mọi bản ghi dùng chung các trường hệ thống:
//   id, type, createdAt, updatedAt, vv (version vector {deviceId: n}), deleted (thùng rác)
// Liên kết giữa các phân hệ qua: projectIds[], meetingId, directiveId, docIds[], taskId, sourceId

export const TYPES = {
  project: 'Dự án',
  plog: 'Nhật ký dự án',
  meeting: 'Cuộc họp',
  directive: 'Chỉ đạo/Kết luận',
  task: 'Nhiệm vụ',
  note: 'Ghi nhanh',
  doc: 'Văn bản/Hồ sơ',
  insight: 'Nhận xét – Kinh nghiệm',
  journal: 'Nhật ký công tác',
  conflict: 'Xung đột đồng bộ',
  aidraft: 'Bản nháp AI',
  gevent: 'Sự kiện Google Calendar',
  calconflict: 'Xung đột lịch Google',
  proposal: 'Đề xuất cập nhật Dashboard',
};

// Trạng thái dùng chung cho nhiệm vụ và ý kiến chỉ đạo
export const STATUS = {
  moi: 'Mới ghi nhận',
  chua: 'Chưa xử lý',
  dang: 'Đang thực hiện',
  cho_y_kien: 'Chờ ý kiến',
  cho_ho_so: 'Chờ hồ sơ',
  xong: 'Đã hoàn thành',
  theo_doi: 'Cần tiếp tục theo dõi',
};
export const OPEN_STATUSES = ['moi', 'chua', 'dang', 'cho_y_kien', 'cho_ho_so', 'theo_doi'];

export const TASK_SOURCE = {
  lanh_dao: 'Lãnh đạo giao',
  ket_luan: 'Kết luận hội nghị',
  du_an: 'Phát sinh khi theo dõi dự án',
  ca_nhan: 'Việc cá nhân tự xác định',
  nghien_cuu: 'Cần nghiên cứu, tham mưu',
};
export const ASSIGNED_SOURCES = ['lanh_dao', 'ket_luan'];

export const PRIORITY = { cao: 'Cao', tb: 'Trung bình', thap: 'Thấp' };

export const MEETING_KIND = {
  hop: 'Cuộc họp',
  lam_viec: 'Làm việc với đơn vị',
  giao_ban: 'Giao ban',
  hoi_nghi: 'Hội nghị',
  lanh_dao: 'Làm việc với lãnh đạo',
  cong_tac: 'Lịch công tác',
  kiem_tra: 'Kiểm tra thực tế tại đơn vị, công trường',
  lam_viec_cdt: 'Làm việc với chủ đầu tư, Ban QLDA',
  lam_viec_nt: 'Làm việc với tư vấn, nhà thầu',
  bao_cao: 'Hạn báo cáo / xử lý công việc',
  moc: 'Mốc tiến độ dự án',
  nhac: 'Nhắc việc cá nhân',
};
// Phân hệ 4 (Giao ban – Chỉ đạo) hiển thị các loại này
export const BRIEFING_KINDS = ['giao_ban', 'hoi_nghi', 'lanh_dao'];
// Các loại chỉ là lịch/nhắc, không phải cuộc họp: không hiện trong danh sách Cuộc họp – Làm việc
export const AGENDA_ONLY_KINDS = ['bao_cao', 'moc', 'nhac'];

// 9 NHÓM LỊCH (bật/tắt hiển thị từng nhóm)
export const CAL_GROUP = {
  ca_nhan: 'Lịch công tác cá nhân',
  hop: 'Họp và làm việc',
  giao_ban: 'Hội nghị, giao ban',
  kiem_tra: 'Kiểm tra thực tế',
  cdt: 'Làm việc với CĐT, Ban QLDA',
  nha_thau: 'Làm việc với tư vấn, nhà thầu',
  han: 'Báo cáo và thời hạn',
  moc: 'Mốc tiến độ dự án',
  nhac: 'Nhắc việc cá nhân',
  google: 'Lịch Google chưa phân loại',
};
const KIND_GROUP = {
  cong_tac: 'ca_nhan', hop: 'hop', lam_viec: 'hop', giao_ban: 'giao_ban', hoi_nghi: 'giao_ban', lanh_dao: 'giao_ban',
  kiem_tra: 'kiem_tra', lam_viec_cdt: 'cdt', lam_viec_nt: 'nha_thau', bao_cao: 'han', moc: 'moc', nhac: 'nhac',
};
export const groupOfKind = (k) => KIND_GROUP[k] || 'hop';
// Màu Google Calendar (colorId) theo nhóm – để nhận biết trên ứng dụng Google
export const GROUP_COLOR = { ca_nhan: '7', hop: '9', giao_ban: '11', kiem_tra: '6', cdt: '10', nha_thau: '5', han: '4', moc: '3', nhac: '8' };

export const EVENT_STATUS = { du_kien: 'Dự kiến', xac_nhan: 'Đã xác nhận', hoan_thanh: 'Đã hoàn thành', huy: 'Đã hủy' };
export const REMIND = { '': 'Không nhắc', 10: '10 phút trước', 30: '30 phút trước', 60: '1 giờ trước', 120: '2 giờ trước', 1440: '1 ngày trước' };

// Phân loại liên kết tài liệu: phân biệt rõ tài liệu gốc / tham khảo / ghi chú cá nhân
export const LINK_KIND = { goc: 'Tài liệu gốc', tham_khao: 'Tài liệu tham khảo', ca_nhan: 'Ghi chú cá nhân' };

export const PROPOSAL_STATE = { nhap: 'Bản nháp', duyet: 'Đã duyệt – chờ nhập lên Dashboard', da_nhap: 'Đã nhập lên Dashboard', bo: 'Không dùng' };

export const DIRECTIVE_KIND = {
  chi_dao: 'Ý kiến chỉ đạo',
  ket_luan: 'Kết luận chính thức',
  giao_nv: 'Giao nhiệm vụ',
  bao_cao_lai: 'Nội dung cần báo cáo lại',
  kiem_tra: 'Cần kiểm tra, đôn đốc',
  tham_muu: 'Vấn đề cần tham mưu',
  ghi_chu: 'Ghi chú cá nhân',
};

export const NOTE_CAT = {
  y_tuong: 'Ý tưởng',
  trao_doi: 'Nội dung trao đổi',
  viec_moi: 'Công việc mới',
  nghien_cuu: 'Cần nghiên cứu',
  hoi_lai: 'Cần hỏi lại',
  luu_y: 'Thông tin lưu ý',
  y_kien: 'Ý kiến cá nhân',
  dau_viec: 'Đầu việc cần xử lý',
};

export const PLOG_KIND = {
  tinh_hinh: 'Tình hình triển khai',
  van_de: 'Vấn đề phát sinh',
  kiem_tra: 'Nội dung cần kiểm tra',
  tham_muu: 'Nội dung cần tham mưu',
  vuong_mac: 'Khó khăn, vướng mắc',
  y_kien: 'Ý kiến các bên',
  ket_qua: 'Kết quả xử lý',
  nhat_ky: 'Nhật ký làm việc',
};
export const PARTY = {
  '': '—',
  cdt: 'Chủ đầu tư',
  ban: 'Ban QLDA',
  tu_van: 'Đơn vị tư vấn',
  nha_thau: 'Nhà thầu',
  co_quan: 'Cơ quan/đơn vị khác',
};

export const DOC_CAT = {
  quyet_dinh: 'Quyết định',
  cong_van: 'Công văn',
  to_trinh: 'Tờ trình',
  bao_cao: 'Báo cáo',
  thong_bao: 'Thông báo kết luận',
  ke_hoach: 'Kế hoạch',
  hop_dong: 'Hợp đồng',
  phap_ly: 'Văn bản pháp luật',
  bieu_mau: 'Biểu mẫu',
  tham_khao: 'Tài liệu tham khảo',
  khac: 'Khác',
};

export const INSIGHT_CAT = {
  tien_do: 'Nhận xét về tiến độ dự án',
  chat_luong_hs: 'Nhận xét về chất lượng hồ sơ',
  quy_trinh: 'Nhận xét về quy trình thực hiện',
  phoi_hop: 'Nhận xét về công tác phối hợp',
  trach_nhiem: 'Nhận xét về trách nhiệm các bên',
  bat_cap: 'Bất cập trong triển khai',
  sai_sot: 'Sai sót cần tránh',
  rut_kn: 'Vấn đề cần rút kinh nghiệm',
  kien_nghi: 'Kiến nghị, đề xuất cá nhân',
  kn_tham_muu: 'Kinh nghiệm tham mưu',
};

export const PROJECT_ATTN = { '': 'Bình thường', chu_y: 'Cần chú ý', khan: 'Khẩn – vướng mắc lớn' };

/** Bản ghi mặc định cho từng loại */
export function defaults(type) {
  const base = { title: '', projectIds: [] };
  switch (type) {
    case 'project':
      return { code: '', name: '', owner: '', board: '', location: '', group: '', capital: '', period: '', phase: '', sheetUrl: '', driveUrl: '', attention: '', watch: true, assessment: '', note: '' };
    case 'plog':
      return { ...base, date: new Date().toISOString(), kind: 'nhat_ky', party: '', content: '', resolved: false, result: '' };
    case 'meeting':
      return { ...base, kind: 'hop', start: new Date().toISOString(), end: '', location: '', chair: '', attendees: '', units: '', agenda: '', notes: '', discussion: '', opinions: '', directives: '', conclusions: '', personal: '', followUp: '',
        evStatus: 'du_kien', remindMin: '', prep: '', taskId: '', directiveId: '', docId: '', driveUrl: '', links: [], syncGoogle: false, gcal: null };
    case 'directive':
      return { ...base, kind: 'chi_dao', content: '', by: '', date: new Date().toISOString(), meetingId: '', unit: '', deadline: '', docRef: '', status: 'moi', result: '', followUp: false };
    case 'task':
      return { ...base, content: '', source: 'ca_nhan', directiveId: '', meetingId: '', partners: '', due: '', priority: 'tb', status: 'chua', result: '', evidence: '', notes: '', followUp: false, completedAt: '', officialId: '', progress: '', links: [] };
    case 'note':
      return { ...base, text: '', cat: '', inbox: true, processedTo: '' };
    case 'doc':
      return { ...base, number: '', date: '', issuer: '', summary: '', cat: 'cong_van', url: '', notes: '', study: false, template: false };
    case 'insight':
      return { ...base, cat: 'rut_kn', content: '', meetingId: '', docId: '', taskId: '', important: false };
    case 'journal':
      return { date: '', done: '', issues: '', tomorrow: '', units: '', reflect: '', links: [] };
    case 'proposal':
      return { sheet: '', key: '', field: '', oldValue: '', newValue: '', reason: '', state: 'nhap', taskId: '', meetingId: '', projectIds: [] };
    default:
      return base;
  }
}

/** Tiêu đề hiển thị của một bản ghi */
export function titleOf(r) {
  if (!r) return '';
  const t = (s) => String(s || '').split('\n').find((l) => l.trim()) || '';
  switch (r.type) {
    case 'project':
      return `${r.code ? r.code + ' – ' : ''}${r.name || '(Dự án chưa đặt tên)'}`;
    case 'meeting':
      return r.title || `${MEETING_KIND[r.kind] || 'Cuộc họp'} (chưa đặt tên)`;
    case 'gevent':
      return r.title || '(Sự kiện Google không có tiêu đề)';
    case 'proposal':
      return `${r.sheet || 'Dashboard'} · ${r.key || 'dòng mới'} · ${r.field || ''}`;
    case 'doc':
      return [r.number, r.summary || r.title].filter(Boolean).join(' – ') || '(Văn bản)';
    case 'journal':
      return `Nhật ký ngày ${r.date ? r.date.split('-').reverse().join('/') : ''}`;
    case 'note':
      return t(r.text).slice(0, 100) || '(Ghi nhanh trống)';
    case 'directive':
    case 'insight':
    case 'plog':
      return r.title || t(r.content).slice(0, 100) || `(${TYPES[r.type]})`;
    case 'task':
      return r.title || t(r.content).slice(0, 100) || '(Nhiệm vụ chưa đặt tên)';
    default:
      return r.title || TYPES[r.type] || r.type;
  }
}

/** Các trường văn bản dùng để tìm kiếm */
export const SEARCH_FIELDS = {
  project: ['code', 'name', 'owner', 'board', 'location', 'group', 'phase', 'assessment', 'note'],
  plog: ['title', 'content', 'result'],
  meeting: ['title', 'location', 'chair', 'attendees', 'units', 'agenda', 'notes', 'discussion', 'opinions', 'directives', 'conclusions', 'personal', 'followUp', 'prep'],
  gevent: ['title', 'location', 'description'],
  directive: ['title', 'content', 'by', 'unit', 'docRef', 'result'],
  task: ['title', 'content', 'partners', 'result', 'evidence', 'notes'],
  note: ['text'],
  doc: ['number', 'title', 'issuer', 'summary', 'notes', 'url'],
  insight: ['title', 'content'],
  journal: ['done', 'issues', 'tomorrow', 'units', 'reflect'],
};

/** Ngày "chính" của bản ghi – dùng cho lọc theo thời gian và nhật ký */
export function dateOf(r) {
  switch (r.type) {
    case 'meeting':
    case 'gevent':
      return r.start || r.createdAt;
    case 'directive':
    case 'plog':
      return r.date || r.createdAt;
    case 'doc':
      return r.date || r.createdAt;
    case 'journal':
      return r.date;
    default:
      return r.createdAt;
  }
}

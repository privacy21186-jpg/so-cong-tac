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
};
// Phân hệ 4 (Giao ban – Chỉ đạo) hiển thị các loại này
export const BRIEFING_KINDS = ['giao_ban', 'hoi_nghi', 'lanh_dao'];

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
      return { ...base, kind: 'hop', start: new Date().toISOString(), end: '', location: '', chair: '', attendees: '', units: '', agenda: '', notes: '', discussion: '', opinions: '', directives: '', conclusions: '', personal: '', followUp: '' };
    case 'directive':
      return { ...base, kind: 'chi_dao', content: '', by: '', date: new Date().toISOString(), meetingId: '', unit: '', deadline: '', docRef: '', status: 'moi', result: '', followUp: false };
    case 'task':
      return { ...base, content: '', source: 'ca_nhan', directiveId: '', meetingId: '', partners: '', due: '', priority: 'tb', status: 'chua', result: '', evidence: '', notes: '', followUp: false, completedAt: '' };
    case 'note':
      return { ...base, text: '', cat: '', inbox: true, processedTo: '' };
    case 'doc':
      return { ...base, number: '', date: '', issuer: '', summary: '', cat: 'cong_van', url: '', notes: '', study: false, template: false };
    case 'insight':
      return { ...base, cat: 'rut_kn', content: '', meetingId: '', docId: '', taskId: '', important: false };
    case 'journal':
      return { date: '', done: '', issues: '', tomorrow: '', units: '', reflect: '' };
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
  meeting: ['title', 'location', 'chair', 'attendees', 'units', 'agenda', 'notes', 'discussion', 'opinions', 'directives', 'conclusions', 'personal', 'followUp'],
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

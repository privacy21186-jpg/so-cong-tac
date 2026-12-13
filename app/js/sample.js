// DỮ LIỆU MẪU (hư cấu, chỉ để làm quen phần mềm – có thể xóa trong thùng rác/Cài đặt)
import * as store from './store.js';
import { dayKey, addDays } from './util.js';

const at = (dOff, h = 8, m = 0) => {
  const d = addDays(new Date(), dOff);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const day = (dOff) => dayKey(addDays(new Date(), dOff));

export function loadSampleData() {
  let n = 0;
  const c = (t, f) => (n++, store.create(t, f));
  const P = [
    ['DA-001', 'Xây dựng nhà làm việc Sở chỉ huy (mẫu)', 'Bộ Tư lệnh (mẫu)', 'Ban QLDA 1 (mẫu)', 'Thực hiện dự án – thi công', 'khan'],
    ['DA-002', 'Cải tạo, nâng cấp doanh trại đơn vị A (mẫu)', 'Bộ Tư lệnh (mẫu)', 'Ban QLDA 1 (mẫu)', 'Thẩm định thiết kế BVTC – dự toán', 'chu_y'],
    ['DA-003', 'Xây dựng kho vật tư kỹ thuật (mẫu)', 'Bộ Tư lệnh (mẫu)', 'Ban QLDA 2 (mẫu)', 'Lập báo cáo nghiên cứu khả thi', ''],
    ['DA-004', 'Hệ thống cấp nước sinh hoạt khu B (mẫu)', 'Bộ Tư lệnh (mẫu)', 'Ban QLDA 2 (mẫu)', 'Quyết toán dự án hoàn thành', ''],
    ['DA-005', 'Đường giao thông nội bộ khu C (mẫu)', 'Bộ Tư lệnh (mẫu)', 'Ban QLDA 1 (mẫu)', 'Lựa chọn nhà thầu', 'chu_y'],
  ].map(([code, name, owner, board, phase, attention]) =>
    c('project', { code, name, owner, board, phase, attention, watch: true, group: 'Nhóm C', location: 'Địa điểm (mẫu)', period: '2025–2027' })
  );
  const [p1, p2, p3, p4, p5] = P.map((p) => p.id);

  const doc1 = c('doc', { number: '125/TB-BTL (mẫu)', date: day(-12), issuer: 'Bộ Tư lệnh (mẫu)', cat: 'thong_bao', summary: 'Thông báo kết luận giao ban đầu tư xây dựng quý IV', projectIds: [p1, p2], notes: 'Yêu cầu đẩy nhanh giải ngân; DA-001 hoàn thành phần thô trước 31/12.', study: true });
  c('doc', { number: '58/2024/NĐ-CP (mẫu)', date: '2024-05-10', issuer: 'Chính phủ', cat: 'phap_ly', summary: 'Văn bản pháp luật tham khảo về quản lý dự án (ví dụ)', notes: 'Lưu ý: kiểm tra hiệu lực trước khi viện dẫn.', template: true });
  c('doc', { number: 'Mẫu BC-01', cat: 'bieu_mau', summary: 'Biểu mẫu báo cáo tình hình giải ngân hằng tháng', template: true });

  const m1 = c('meeting', {
    kind: 'giao_ban', title: 'Giao ban công tác đầu tư xây dựng tuần', start: at(-3, 7, 30), end: at(-3, 9, 0), location: 'Phòng họp số 1', chair: 'Thủ trưởng Bộ Tư lệnh (mẫu)', attendees: 'Phòng Tài chính, Phòng Hậu cần – Kỹ thuật, Ban QLDA 1, Ban QLDA 2',
    units: 'Ban QLDA 1, Ban QLDA 2', projectIds: [p1, p2],
    notes: 'Ban QLDA 1 báo cáo DA-001 chậm tiến độ phần mái khoảng 2 tuần do thời tiết.\nCĐ: Ban QLDA 1 lập kế hoạch bù tiến độ, báo cáo trước 20/12\nKL: Thống nhất điều chỉnh kế hoạch vốn giữa DA-002 và DA-005\nNV: Phòng Tài chính tổng hợp tình hình giải ngân toàn bộ dự án trước ngày 18/12\n? Hỏi lại Ban QLDA 2 về hồ sơ thẩm định DA-002',
    conclusions: 'Các Ban QLDA tập trung giải ngân, bảo đảm tỷ lệ theo kế hoạch.',
  });
  const m2 = c('meeting', { kind: 'lam_viec', title: 'Làm việc với Ban QLDA 1 về hồ sơ quyết toán', start: at(0, 14, 0), location: 'Ban QLDA 1', chair: 'Trưởng phòng Tài chính (mẫu)', units: 'Ban QLDA 1', projectIds: [p4], agenda: 'Rà soát hồ sơ quyết toán DA-004' });
  c('meeting', { kind: 'hop', title: 'Họp thẩm định dự toán DA-002', start: at(2, 8, 0), location: 'Phòng họp số 2', projectIds: [p2] });

  const d1 = c('directive', { kind: 'chi_dao', content: 'Ban QLDA 1 lập kế hoạch bù tiến độ DA-001, báo cáo trước 20/12', by: 'Thủ trưởng Bộ Tư lệnh (mẫu)', date: at(-3, 8), meetingId: m1.id, unit: 'Ban QLDA 1', deadline: day(5), status: 'dang', projectIds: [p1], followUp: true });
  c('directive', { kind: 'ket_luan', content: 'Thống nhất điều chỉnh kế hoạch vốn giữa DA-002 và DA-005', by: 'Hội nghị giao ban', date: at(-3, 8, 30), meetingId: m1.id, docId: doc1.id, status: 'cho_ho_so', projectIds: [p2, p5] });
  c('directive', { kind: 'tham_muu', content: 'Nghiên cứu, đề xuất phương án xử lý vướng mắc mặt bằng DA-005', by: 'Trưởng phòng (mẫu)', date: at(-6), deadline: day(-1), status: 'chua', projectIds: [p5] });

  c('task', { title: 'Tổng hợp tình hình giải ngân toàn bộ dự án', source: 'ket_luan', meetingId: m1.id, due: day(1), priority: 'cao', status: 'dang', projectIds: [] });
  c('task', { title: 'Đôn đốc Ban QLDA 1 nộp kế hoạch bù tiến độ DA-001', source: 'lanh_dao', directiveId: d1.id, due: day(5), status: 'chua', followUp: true, partners: 'Ban QLDA 1', projectIds: [p1] });
  c('task', { title: 'Rà soát dự toán DA-002 trước họp thẩm định', source: 'du_an', due: day(2), status: 'chua', projectIds: [p2] });
  c('task', { title: 'Nghiên cứu văn bản hướng dẫn mới về quyết toán', source: 'nghien_cuu', due: day(-2), status: 'chua', priority: 'tb' });
  c('task', { title: 'Chờ Ban QLDA 2 bổ sung hồ sơ thẩm định DA-002', source: 'du_an', status: 'cho_ho_so', projectIds: [p2], followUp: true });
  c('task', { title: 'Hoàn thiện báo cáo tháng 11', source: 'ca_nhan', status: 'xong', completedAt: at(-1, 16), due: day(-1) });

  c('plog', { projectIds: [p1], kind: 'vuong_mac', party: 'nha_thau', date: at(-4, 10), content: 'Nhà thầu báo cáo thiếu nhân công phần mái, đề nghị gia hạn 15 ngày.' });
  c('plog', { projectIds: [p1], kind: 'tinh_hinh', party: 'ban', date: at(-1, 15), content: 'Đã hoàn thành đổ bê tông sàn tầng 3; khối lượng đạt khoảng 65%.' });
  c('plog', { projectIds: [p5], kind: 'tham_muu', date: at(-2, 9), content: 'Cần tham mưu phương án điều chỉnh tuyến do vướng mặt bằng đoạn cuối tuyến.' });
  c('plog', { projectIds: [p2], kind: 'kiem_tra', date: at(-1, 11), content: 'Kiểm tra lại đơn giá vật liệu trong dự toán so với công bố giá quý gần nhất.' });

  c('insight', { cat: 'chat_luong_hs', title: 'Hồ sơ dự toán thường thiếu bảng tính chi tiết', content: 'Các hồ sơ dự toán gửi thẩm định thường thiếu bảng tính khối lượng chi tiết, phải trả lại nhiều lần. Đề xuất gửi danh mục kiểm tra hồ sơ cho Ban QLDA trước.', projectIds: [p2], important: true });
  c('insight', { cat: 'kn_tham_muu', title: 'Kinh nghiệm khi tham mưu điều chỉnh kế hoạch vốn', content: 'Cần đối chiếu số giải ngân thực tế tại Kho bạc, không chỉ dựa trên báo cáo của Ban QLDA.', important: true });

  c('note', { text: 'Hỏi lại Ban QLDA 2 về tiến độ bổ sung hồ sơ thẩm định DA-002', inbox: true });
  c('note', { text: 'Ý tưởng: lập bảng theo dõi tỷ lệ giải ngân theo tuần cho từng dự án', inbox: true, cat: 'y_tuong' });

  const j = store.create('journal', { id: 'journal-' + day(-1), date: day(-1), done: '- Hoàn thiện báo cáo tháng 11\n- Làm việc với Ban QLDA 1 về tiến độ DA-001', issues: 'DA-001 còn chậm phần mái', tomorrow: '- Tổng hợp giải ngân' });
  void j;
  void m2;
  void p3;
  return n + 1;
}

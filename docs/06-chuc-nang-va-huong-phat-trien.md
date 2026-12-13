# 6. Danh sách chức năng và hướng phát triển

## 6.1. Đã hoàn thành (phiên bản 1.0.0)

**8 phân hệ**
- [x] Trang chủ: giờ/ngày, lịch hôm nay, 7 ngày tới, việc đến hạn/quá hạn, chỉ đạo đang theo dõi, dự án cần chú ý, vấn đề cần tham mưu, ghi chép gần đây, lối tắt, bảng việc 5 cột.
- [x] Dự án: danh mục, tra cứu, nhập CSV từ Google Sheets (chỉ đọc), trang dự án 8 thẻ, nhật ký theo dõi (tình hình/vấn đề/kiểm tra/tham mưu/vướng mắc/ý kiến các bên/kết quả), đánh dấu đã giải quyết, mã DA-XXX.
- [x] Cuộc họp – Làm việc: tạo nhanh, ghi liên tục, quy ước CĐ:/KL:/NV:/?, tự gắn dự án theo mã, xử lý sau họp (trích xuất có xác nhận), xuất biên bản dự thảo / tổng hợp / kết luận / nhiệm vụ / báo cáo lãnh đạo (.doc, .md, in).
- [x] Giao ban – Chỉ đạo: phân biệt ý kiến chỉ đạo / kết luận chính thức / ghi chú cá nhân, 7 trạng thái, liên kết dự án, nhiệm vụ, đơn vị, hạn, văn bản, cuộc họp.
- [x] Ghi nhanh: nút luôn hiện, Alt+N, tự lưu, hộp thư chưa phân loại, chuyển thành 5 loại nội dung.
- [x] Kho tra cứu: số/ký hiệu, ngày, trích yếu, phân loại, đường dẫn Drive, cần nghiên cứu, biểu mẫu, tìm kiếm.
- [x] Nhận xét – Kinh nghiệm: 10 nhóm, liên kết, đánh dấu quan trọng.
- [x] Nhật ký công tác: trang mỗi ngày, tự tổng hợp, gợi ý; báo cáo tuần/tháng/quý/năm/tùy chọn.

**Dùng chung:** nhiệm vụ (nguồn, ưu tiên, trạng thái, được giao/tự đặt, đôn đốc, xem theo hạn/trạng thái/dự án/tuần/tháng); tìm kiếm toàn sổ không dấu; thùng rác; trợ lý AI 10 chức năng (cục bộ / sao chép lời nhắc / API) với bản nháp chờ chấp thuận.

**An toàn dữ liệu:** tự lưu từng trường, nhật ký ghi tức thời, phục hồi sau sập, chỉ báo đã lưu/ngoại tuyến/chưa đồng bộ, ngoại tuyến hoàn toàn, sao lưu tự động + thủ công + lịch sử + kiểm tra SHA-256, phục hồi thay thế/hợp nhất có bản an toàn, đồng bộ có phát hiện xung đột, mã hóa AES-256, khóa/tự khóa, khóa API lưu mã hóa, nhật ký thao tác, CSP.

## 6.1b. Bổ sung phiên bản 1.1.0 – tích hợp Google

- [x] Lịch công tác: 6 chế độ xem, 10 nhóm lịch bật/tắt, trạng thái, nhắc trước, tài liệu chuẩn bị, liên kết nhiệm vụ/chỉ đạo/văn bản/Drive; hạn nhiệm vụ/chỉ đạo, hạn báo cáo và mốc tiến độ trên Dashboard hiển thị cùng lịch.
- [x] Trang chủ: lịch hôm nay, cuộc họp sắp tới, 7 ngày tới, thống kê dự án, thông tin cần chú ý, truy cập nhanh.
- [x] Liên kết tài liệu (gốc / tham khảo / ghi chú cá nhân) ở cuộc họp, nhiệm vụ, nhật ký.
- [x] OAuth 2.0 trên trình duyệt (mã chỉ trong bộ nhớ, thu hồi được) – *chưa kiểm thử với tài khoản thật*.
- [x] Đọc Dashboard (Sheets API, chỉ đọc), thẻ *Chính thức* trong dự án, nhiệm vụ chính thức, đối chiếu danh mục dự án – *chưa kiểm thử thực tế*.
- [x] Drive: cây hồ sơ dự án, tìm tệp, chọn tệp đính kèm – *chưa kiểm thử thực tế*.
- [x] Đồng bộ Google Calendar hai chiều có kiểm soát – *đã kiểm thử với máy chủ giả lập, chưa kiểm thử thực tế*.
- [x] Đề xuất cập nhật Dashboard (duyệt → xuất CSV), không ghi trực tiếp.

## 6.2. Chưa hoàn thành / hạn chế đã biết

| Hạng mục | Tình trạng | Ghi chú |
|---|---|---|
| Đồng bộ đám mây **tự động** trên iPad/iPhone | Chưa | Hiện đồng bộ bằng xuất/nhập gói (thủ công, vài giây). Tự động cần Google Drive API hoặc OneDrive API với ứng dụng OAuth được cơ quan cho phép – **cần ý kiến của anh/chị** (quyền truy cập ngoài, tài khoản). |
| Kết nối Microsoft Planner | Chưa | Cần đăng ký ứng dụng Microsoft Graph (Entra ID). Đề xuất: bước đầu xuất CSV nhiệm vụ để đối chiếu, sau đó đọc Planner một chiều. |
| Đọc trực tiếp Google Sheets qua API | Đã lập trình (v1.1) | Cần người dùng tạo Client ID và cấp quyền để kiểm thử thực tế. |
| Ghi trực tiếp lên Dashboard | Chưa (theo thiết kế) | Cần phê duyệt; hiện dùng Đề xuất → duyệt → CSV. |
| Đồng bộ lịch khi ứng dụng đóng | Chưa | Cần máy chủ riêng giữ refresh token (chi phí, bảo mật) – chỉ làm khi được phê duyệt. |
| Giữ phiên Google qua lần tải lại | Chưa (theo thiết kế) | Mã chỉ trong bộ nhớ; mở lại phải bấm *Kết nối Google*. |
| Kiểm thử trên Safari iPad/iPhone thật | Chưa | Mới kiểm thử mô phỏng trên Chromium. |
| Gọi Claude API | Đã viết, **chưa kiểm thử** | Tắt mặc định; cần khóa API và sự cho phép về phạm vi dữ liệu. |
| Nhật ký ghi tức thời khi **bật mã hóa** | Hạn chế | Để không lộ bản rõ, khi bật mã hóa không ghi localStorage; vẫn ghi IndexedDB sau 250 ms và ngay khi ẩn ứng dụng. Rủi ro còn lại: mất tối đa ~0,25 giây gõ cuối nếu thiết bị sập tức thì. |
| Vẽ tay (ảnh phác thảo) bằng Apple Pencil | Chưa | Hiện dùng Scribble (viết tay → chữ) trong mọi ô nhập. |
| Đính kèm tệp/ảnh trong sổ | Chưa (theo thiết kế) | Ưu tiên lưu đường dẫn tới hồ sơ gốc trên Drive. |
| Nhắc việc bằng thông báo đẩy | Chưa | Hiển thị trên Trang chủ; thông báo đẩy trên iOS cần máy chủ đẩy. |

## 6.3. Hướng phát triển tiếp theo (đề xuất theo thứ tự)

1. **Đưa lên địa chỉ HTTPS và dùng thử thực tế 2–4 tuần** trên iPad, iPhone, máy tính; ghi nhận góp ý giao diện.
2. Kiểm tra trên Safari thật theo danh sách ở tài liệu 05; tinh chỉnh.
3. Đồng bộ tự động qua Google Drive (thư mục ứng dụng riêng, gói mã hóa) – khi được phép.
4. Đọc danh mục dự án trực tiếp từ Google Sheets (chỉ đọc, theo lịch).
5. Liên kết Microsoft Planner (một chiều, đối chiếu tiến độ).
6. Claude API: bật thử với dữ liệu không mật, đánh giá chất lượng tổng hợp.
7. Mẫu văn bản tham mưu theo thể thức nội bộ (thay mẫu dự thảo đơn giản hiện có).

## 6.4. Bảo trì mã nguồn

- `app/js/schema.js`: thêm loại bản ghi/trường/danh mục mới – không cần di chuyển dữ liệu (bản ghi cũ nhận giá trị mặc định).
- `app/js/views/*`: mỗi phân hệ một tệp.
- `app/js/google/`: kết nối Google (auth, sheets, drive, calendar). Tên sheet/cột Dashboard khai báo ở `SHEETS` trong `sheets.js`.
- Mọi thay đổi đều nên chạy lại `node --test tests/`.

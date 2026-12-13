# 5. Kết quả kiểm thử

Bộ kiểm thử tự động: `tests/acceptance.test.mjs` (Node.js + Playwright, trình duyệt Chromium). Chạy: `node --test tests/acceptance.test.mjs`. Nhật ký lần chạy gần nhất: `docs/ket-qua-kiem-thu.log`.

**Kết quả: 17/17 đạt** (ngày 13/12/2026).

| # | Tình huống (theo đề án) | Cách kiểm tra | Kết quả |
|---|---|---|---|
| 1 | Ghi nhanh và tự động lưu | Gõ vào Ghi nhanh, không bấm lưu, tải lại trang → nội dung còn, nằm trong hộp thư | Đạt |
| 2 | Nhập nội dung cuộc họp dài | ≈30.000 ký tự (400 dòng), tải lại → khớp từng ký tự | Đạt |
| 3 | Khóa màn hình và mở lại | Gõ → trang chuyển "ẩn" (như khóa iPad) → tiến trình bị hủy → mở lại → còn đủ | Đạt |
| 4 | Đóng ứng dụng đột ngột | Làm **sập** trình duyệt ngay sau phím cuối (chưa kịp ghi IndexedDB) → mở lại → nội dung được phục hồi từ nhật ký ghi tức thời, có ghi nhật ký thao tác | Đạt |
| 5 | Tắt Internet khi ghi chép | Ngắt mạng → ghi → chỉ báo "Ngoại tuyến" → **tải lại khi không có mạng** → ứng dụng vẫn mở, dữ liệu còn, tìm kiếm được | Đạt |
| 6 | Mở lại sau nhiều ngày | Đồng hồ giả lập +20 ngày → dữ liệu còn, việc quá hạn hiển thị "Quá hạn 18 ngày", trang nhật ký ngày mới được tạo | Đạt |
| 7 | Sửa cùng nội dung trên hai thiết bị | Hai kho độc lập cùng sửa một ghi chép → đồng bộ → phát hiện 1 xung đột, bản tại máy **không bị ghi đè**, bản kia được giữ → "Gộp cả hai" → đồng bộ ngược ổn định | Đạt |
| 8 | Tìm kiếm nội dung cũ | Tìm không dấu "thieu nhan cong", theo số văn bản "125/TB", theo "DA-005 mat bang" | Đạt |
| 9 | Liên kết nội dung với dự án | Gõ "DA-003" trong ghi chép họp → cuộc họp tự gắn dự án, hiện trong trang dự án | Đạt |
| 10 | Chuyển nội dung họp thành nhiệm vụ | Dòng NV:/CĐ:/KL: → "Xử lý sau họp" → tạo nhiệm vụ (hạn 25/12 nhận diện tự động), kết luận; chạy lại không tạo trùng | Đạt |
| 11 | Xuất nhật ký công tác | Báo cáo tháng → tải .doc → có tiêu đề, nội dung nhật ký, nhãn DỰ THẢO | Đạt |
| 12 | Sao lưu toàn bộ | Xuất tệp → đủ số bản ghi, có SHA-256 | Đạt |
| 13 | Phục hồi từ bản sao lưu | Thiết bị mới → phục hồi "Thay toàn bộ" → đủ bản ghi, còn sau khi tải lại; tệp bị sửa → **bị từ chối** | Đạt |
| 13b | Mã hóa | Bật mã hóa → trên đĩa không còn bản rõ → mở cần mật khẩu, sai bị từ chối → xuất sao lưu có mật khẩu → phục hồi ở thiết bị khác | Đạt |
| 14 | Windows | 1366×768: 12 màn hình, không tràn ngang, không lỗi JavaScript | Đạt |
| 15 | iPad 11 inch | Mô phỏng iPad Pro 11 ngang & dọc: như trên | Đạt (mô phỏng) |
| 16 | iPhone | Mô phỏng iPhone 13: như trên, thanh điều hướng dưới, nút ghi nhanh | Đạt (mô phỏng) |

Ảnh chụp: `docs/anh/windows.png`, `ipad-ngang.png`, `ipad-doc.png`, `iphone.png`.

## Kiểm thử tích hợp Google (v1.1) – `tests/integration.test.mjs`

Chạy với **máy chủ Google giả lập** (chặn mọi yêu cầu tới `*.googleapis.com`, ghi lại từng lệnh gọi). **Kết quả: 16/16 đạt** (13/12/2026). Chưa chạy với tài khoản Google thật (chưa có Client ID) → trạng thái: *ĐÃ LẬP TRÌNH NHƯNG CHƯA KIỂM THỬ THỰC TẾ*.

| # | Tình huống | Kết quả |
|---|---|---|
| G01 | Nhận mã OAuth từ địa chỉ trả về, xóa khỏi thanh địa chỉ, mã không ghi xuống localStorage/IndexedDB; state sai bị bỏ qua | Đạt |
| G02 | Dashboard chỉ đọc (0 lệnh ghi lên Sheets), đọc theo tên cột, tiêu đề dòng 4, báo sheet thiếu | Đạt |
| G03 | Tạo lịch → đúng 1 sự kiện; mô tả không chứa ghi chép/liên kết cá nhân; sửa → PATCH có If-Match | Đạt |
| G04 | Mất phản hồi khi tạo → lần sau nối lại theo mã ẩn, không tạo trùng | Đạt |
| G05 | Google sửa một phía → Sổ nhận thay đổi, không gửi ngược | Đạt |
| G06 | Hai bên cùng sửa → xung đột, không ghi đè; màn hình hiển thị hai phiên bản; chọn → gửi bằng If-Match | Đạt |
| G07 | Hủy → "[ĐÃ HỦY] …"; xóa vào thùng rác → 0 lệnh DELETE | Đạt |
| G08 | Mất mạng → báo rõ, ghi nhật ký đồng bộ; có mạng lại → gửi | Đạt |
| G09 | Sự kiện có sẵn trên Google hiển thị; gắn vào Sổ không tạo mới; sửa chờ xác nhận, chỉ gửi tên/giờ/địa điểm | Đạt |
| G10 | Drive 403 → báo "Không có quyền truy cập", không tạo kết quả thay thế | Đạt |
| G11 | Thiếu quyền Calendar → báo cần cấp quyền, 0 lệnh gọi lịch | Đạt |
| G12 | Ngắt kết nối → gọi thu hồi mã, trạng thái về chưa kết nối | Đạt |
| G13 | Windows 1366×768, iPad 11 dọc/ngang, iPhone 13: các trang Trang chủ, Lịch (6 chế độ), Kết nối Google, Dashboard, Tra cứu hồ sơ, Xung đột — không tràn ngang, không lỗi JavaScript | Đạt (mô phỏng) |

Bộ nghiệm thu cũ chạy lại sau khi tích hợp: **17/17 đạt**.

## Giới hạn của kiểm thử (cần kiểm tra trên thiết bị thật)

- Môi trường kiểm thử chỉ có **Chromium**. Mục 15–16 là mô phỏng kích thước/cảm ứng, **chưa chạy trên Safari thật của iPad/iPhone**. Cần kiểm tra trên thiết bị thật: cài lên Màn hình chính, khóa màn hình khi đang gõ, tắt Wi-Fi, Apple Pencil (Scribble), đồng bộ qua ứng dụng Tệp.
- Đồng bộ qua **thư mục** (Windows) dùng File System Access API – chưa kiểm tự động được (cần người chọn thư mục); logic hợp nhất bên dưới đã được kiểm ở mục 7.
- Gọi **Claude API** chưa được kiểm thử (chưa có khóa API và chưa được phép gửi dữ liệu ra ngoài). Trợ lý cục bộ và luồng chấp thuận bản nháp đã chạy qua kiểm tra giao diện.

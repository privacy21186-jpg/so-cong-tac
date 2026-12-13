# 7. Kết nối Google (Dashboard Sheets, Drive, Calendar)

> Từ phiên bản 1.1.0. Ứng dụng **không chứa** mật khẩu, khóa bí mật hay mã truy cập nào. Mọi mã định danh (Client ID, đường dẫn Dashboard, thư mục Drive) do người dùng nhập trong **Kết nối Google** và chỉ lưu trên thiết bị.

## 7.1. Kiến trúc kết nối

```
┌──────── Thiết bị (Windows / iPad / iPhone) – ứng dụng PWA ────────┐
│                                                                    │
│  Sổ công tác (IndexedDB, mã hóa nếu bật)                            │
│   ├─ Ghi chép cá nhân ............ KHÔNG BAO GIỜ gửi lên Google     │
│   ├─ Bản chụp Dashboard (chỉ đọc, có thời điểm tải, nguồn)          │
│   ├─ Bản đệm sự kiện Google (chỉ lưu trên máy này)                  │
│   └─ Lịch công tác (cuộc họp, kiểm tra, làm việc…)                  │
│                                                                    │
│  google/auth.js  ── OAuth 2.0 (luồng chính thức cho ứng dụng web)  │
│      mã truy cập chỉ trong phiên của TAB, hiệu lực ≤ 1 giờ          │
└─────┬───────────────────┬────────────────────┬─────────────────────┘
      │ HTTPS             │ HTTPS              │ HTTPS
      ▼                   ▼                    ▼
 Google Sheets API   Google Drive API v3   Google Calendar API v3
 (spreadsheets.      (drive.metadata.      (calendar.events: đọc/ghi
  readonly)           readonly)             sự kiện; calendarlist.readonly)
  ĐỌC Dashboard       Xem tên/thư mục/      Đồng bộ hai chiều có kiểm soát
  theo tên cột        đường dẫn tệp         (không xóa, không ghi đè)
```

Không có máy chủ trung gian: trình duyệt gọi thẳng API của Google bằng mã truy cập của chính người dùng. Vì vậy:

- Không phát sinh chi phí máy chủ; không có bên thứ ba nắm dữ liệu.
- Ứng dụng chỉ thấy những gì tài khoản Google của người dùng được phép thấy.
- Hạn chế: chỉ đồng bộ khi ứng dụng đang mở và đã kết nối (xem 7.7).

**Phương án đã cân nhắc và không chọn:** Google Apps Script làm trung gian (phải mở quyền "Bất kỳ ai" để ứng dụng gọi được – rủi ro lộ dữ liệu); máy chủ riêng (chi phí, phải bảo vệ refresh token; chỉ cần nếu muốn đồng bộ chạy nền khi ứng dụng đóng).

## 7.2. Quyền truy cập xin cấp (tối thiểu)

| Quyền | Dùng để | Ghi chú |
|---|---|---|
| `spreadsheets.readonly` | Đọc Dashboard quản lý đầu tư công | **Chỉ đọc** – ứng dụng không thể ghi lên bảng tính |
| `drive.metadata.readonly` | Tìm, liệt kê tên tệp/thư mục, mở đường dẫn hồ sơ | **Không đọc nội dung tệp**, không sửa/xóa/di chuyển |
| `calendar.events` | Xem và tạo/sửa sự kiện lịch | Không có thao tác xóa trong mã nguồn |
| `calendar.calendarlist.readonly` | Liệt kê các lịch để chọn lịch ghi | Chỉ đọc |

## 7.3. Tạo Client ID (làm một lần) – **CẦN NGƯỜI DÙNG CẤP QUYỀN**

1. Vào **console.cloud.google.com** bằng tài khoản Google dùng cho công việc → tạo dự án mới (ví dụ "So cong tac").
2. **APIs & Services › Library** → bật: *Google Sheets API*, *Google Drive API*, *Google Calendar API*.
3. **APIs & Services › OAuth consent screen** (Google Auth Platform):
   - User type: *External* (tài khoản Gmail) hoặc *Internal* (nếu là Google Workspace của đơn vị).
   - Tên ứng dụng, email hỗ trợ: tùy chọn.
   - **Data access / Scopes**: thêm đúng 4 quyền ở mục 7.2.
   - **Audience / Test users**: để trạng thái *Testing*, thêm chính tài khoản Google của mình (và người khác nếu cần, tối đa 100).
4. **Credentials › Create credentials › OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: địa chỉ gốc nơi đặt ứng dụng, ví dụ `https://<tên-tài-khoản>.github.io`.
   - **Authorized redirect URIs**: đúng địa chỉ mở ứng dụng, ví dụ `https://<tên-tài-khoản>.github.io/so-cong-tac/` (có dấu `/` cuối).
   - Tạo → sao chép **Client ID** (dạng `…apps.googleusercontent.com`). **Không cần** và **không dùng** Client secret.
5. Trong ứng dụng: **Kết nối Google** → dán Client ID, đường dẫn Dashboard, đường dẫn thư mục gốc hồ sơ trên Drive → Lưu → **Kết nối Google** → chọn tài khoản → đồng ý.

Khi ở trạng thái *Testing*, Google hiện cảnh báo "Google chưa xác minh ứng dụng này" – đây là ứng dụng do chính mình tạo, bấm *Tiếp tục*. Không cần gửi Google xác minh khi chỉ dùng nội bộ.

## 7.4. Thu hồi quyền

- Trong ứng dụng: **Kết nối Google › Ngắt kết nối** – thu hồi mã ngay trên máy chủ Google và xóa khỏi bộ nhớ.
- Thu hồi hẳn quyền của ứng dụng: **myaccount.google.com › Bảo mật › Ứng dụng và dịch vụ bên thứ ba** → chọn ứng dụng → *Xóa mọi quyền truy cập*.
- Vô hiệu hóa hoàn toàn: xóa OAuth client trong Google Cloud Console.
- Khóa ứng dụng (khi bật mã hóa) cũng xóa mã truy cập khỏi bộ nhớ.

## 7.5. Quy tắc với Dashboard và Drive

- Dashboard được **đọc** thành *bản chụp* (lưu trên máy, mã hóa nếu bật). Mỗi màn hình hiển thị dòng nguồn: *"Nguồn: Dashboard · tải lúc … · n dòng"*. Không tải được → báo rõ lỗi và giữ bản chụp cũ kèm thời điểm, **không** tự tạo số liệu thay thế.
- Đọc theo **tên cột** (không theo vị trí), nên chèn/đổi thứ tự cột trên Dashboard không làm sai dữ liệu. Thiếu sheet/cột sẽ được báo trong mục cảnh báo.
- Dữ liệu chính thức (Dashboard, Drive) và ghi chép cá nhân được **tách biệt** và ghi nhãn khác nhau.
- **Không ghi lên Dashboard.** Khi cần cập nhật chính thức: tạo *Đề xuất cập nhật Dashboard* từ nhiệm vụ → duyệt → xuất CSV các đề xuất đã duyệt để người có thẩm quyền nhập vào Dashboard thủ công.
- Nhiệm vụ chính thức (Sổ nhiệm vụ) có thể "Theo dõi trong Sổ" → tạo nhiệm vụ cá nhân mang mã chính thức (không tạo trùng nếu đã có).
- Drive: chỉ xem, tìm, mở đường dẫn và đính kèm đường dẫn vào cuộc họp/nhiệm vụ/nhật ký, gắn nhãn *Tài liệu gốc / Tham khảo / Ghi chú cá nhân*. Không tải lên, không tạo thư mục, không đổi tên, không di chuyển, không xóa.

## 7.6. Quy tắc đồng bộ Google Calendar

| Tình huống | Xử lý |
|---|---|
| Lịch tạo trong Sổ (bật *Đồng bộ Google*) | Tạo **một** sự kiện trên lịch ghi, gắn mã ẩn `sctId`. Trước khi tạo luôn tra theo mã này → mất mạng giữa chừng cũng không tạo trùng |
| Sửa trong Sổ | Gửi lên bằng `If-Match` (etag). Google đã đổi trong lúc đó → thành xung đột |
| Sửa trên Google | Lần đồng bộ sau Sổ nhận thay đổi (tên, giờ, địa điểm, trạng thái hủy) |
| **Cả hai cùng sửa** | Tạo bản ghi xung đột, **không ghi đè bên nào**. Màn hình *Xung đột lịch* hiển thị hai phiên bản để chọn |
| Hủy lịch | Trạng thái "Đã hủy"; trên Google tiêu đề đổi thành `[ĐÃ HỦY] …`, màu xám. **Không xóa** sự kiện |
| Xóa lịch trong Sổ (vào thùng rác) | Không động tới sự kiện trên Google |
| Sự kiện có sẵn trên Google | Hiển thị trong Lịch công tác (nhóm "Google"). Bấm *Ghi biên bản* để gắn vào Sổ – **không** tạo sự kiện mới |
| Sửa sự kiện gốc Google từ Sổ | Chờ **xác nhận** từng lần; chỉ gửi tên, giờ, địa điểm – không ghi đè mô tả, khách mời của sự kiện gốc |
| Ghi chép, ghi chú cá nhân, liên kết "ghi chú cá nhân" | **Không bao giờ** gửi lên Google |
| Mất mạng / hết phiên | Báo rõ trên màn hình và nhật ký đồng bộ; thay đổi giữ lại, gửi ở lần sau |

Khuyến nghị: tạo một lịch riêng **"Sổ công tác"** trên Google Calendar và chọn làm *lịch ghi* trong Kết nối Google, để lịch do Sổ tạo tách khỏi lịch chính (**CẦN NGƯỜI DÙNG PHÊ DUYỆT** – ứng dụng không tự tạo lịch).

Mỗi lần đồng bộ được ghi vào **Nhật ký đồng bộ** (Kết nối Google), kèm thời điểm, kết quả và lỗi.

## 7.7. Giới hạn đã biết

- Mã truy cập giữ trong bộ nhớ và sessionStorage **của tab** (từ v1.1.2), để iPhone/iPad tự tải lại tab khi chuyển ứng dụng không làm mất phiên. Không ghi localStorage/IndexedDB, không vào bản sao lưu. **Đóng tab, khóa ứng dụng, ngắt kết nối hoặc sau ~1 giờ** thì cần bấm *Kết nối Google* lại (Google thường không hỏi lại nếu đã đồng ý trước đó). Không dùng refresh token để không phải lưu thông tin xác thực dài hạn.
- Đồng bộ chỉ chạy khi ứng dụng mở (mỗi 5 phút và khi có mạng lại). Đồng bộ nền khi ứng dụng đóng cần máy chủ riêng – chưa triển khai.
- Cửa sổ đồng bộ: từ 60 ngày trước đến 180 ngày sau.
- Sự kiện lặp lại được đồng bộ theo từng lần (instance); sửa chuỗi lặp nên làm trên Google Calendar.
- Kiểm thử tự động dùng máy chủ Google **giả lập** (`tests/integration.test.mjs`); cần kiểm thử thực tế với tài khoản thật sau khi tạo Client ID.

## 7.8. Sao lưu và phục hồi khi dùng tích hợp

- Sao lưu của Sổ (Cài đặt › Sao lưu) bao gồm cuộc họp/nhiệm vụ cùng liên kết Google (mã sự kiện, đường dẫn Drive). Bản đệm sự kiện Google và bản chụp Dashboard **không** nằm trong gói đồng bộ giữa thiết bị (mỗi thiết bị tự tải từ Google).
- Dữ liệu gốc trên Google không bị ứng dụng thay đổi ngoài sự kiện lịch; nên bật *Thùng rác/Phiên bản* mặc định của Google và định kỳ *Tệp › Tạo bản sao* Dashboard theo quy định của đơn vị.
- Trước khi dùng chính thức: sao lưu Sổ, thử đồng bộ với một lịch thử nghiệm, kiểm tra nhật ký đồng bộ.

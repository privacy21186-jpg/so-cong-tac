# 3. Hướng dẫn sao lưu, phục hồi và đồng bộ

## 3.1. Các lớp bảo vệ dữ liệu

| Lớp | Tự động? | Bảo vệ trước |
|---|---|---|
| Tự lưu từng lần gõ + nhật ký ghi tức thời | Có | Khóa màn hình, chuyển ứng dụng, tắt đột ngột, hết pin |
| Thùng rác (xóa mềm) | Có | Xóa nhầm |
| Bản sao lưu nội bộ (mỗi 24 giờ, giữ 20 bản gần nhất) | Có | Sửa/xóa nhầm diện rộng, lỗi phục hồi |
| Bản an toàn trước mỗi lần phục hồi/bật mã hóa/xóa toàn bộ | Có | Phục hồi nhầm bản |
| Tệp sao lưu xuất ra ngoài (khuyến nghị mã hóa) | Thủ công (hoặc tự động ra thư mục trên Windows) | **Mất/hỏng thiết bị**, trình duyệt bị xóa dữ liệu |

**Khuyến nghị:** mỗi tuần xuất một tệp sao lưu có mật khẩu và cất ở nơi an toàn được phép (ổ đĩa cơ quan, USB). Bản sao lưu nội bộ nằm trên chính thiết bị nên không thay thế được tệp sao lưu ngoài.

## 3.2. Sao lưu

- **Sao lưu ngay (trong máy):** Cài đặt – Sao lưu → *Sao lưu ngay*.
- **Xuất tệp sao lưu:** *Xuất tệp sao lưu…* → nhập mật khẩu mã hóa tệp (khuyến nghị) → tệp `so-cong-tac_sao-luu_<ngày>_ma-hoa.json` được tải về. Trên iPad: tệp vào ứng dụng **Tệp** › Tải về.
- **Sao lưu tự động ra thư mục (Windows):** chọn *Thư mục sao lưu ngoài* một lần; mỗi lần sao lưu tự động sẽ ghi thêm một tệp vào thư mục đó.
- Mỗi bản sao lưu có **mã kiểm tra SHA-256** và số bản ghi. Nút *Kiểm tra* xác minh bản sao lưu còn nguyên vẹn.

## 3.3. Phục hồi

1. Cài đặt – Sao lưu → *Phục hồi từ tệp…* (hoặc nút *Phục hồi* trong Lịch sử sao lưu).
2. Nếu tệp được mã hóa, nhập mật khẩu tệp.
3. Phần mềm kiểm tra định dạng, số bản ghi, mã SHA-256. Tệp hỏng hoặc bị sửa **bị từ chối**.
4. Chọn cách phục hồi:
   - **Hợp nhất** (an toàn): thêm nội dung còn thiếu, giữ mọi thay đổi hiện có; nếu cùng nội dung bị sửa khác nhau sẽ tạo mục *Xung đột*.
   - **Thay toàn bộ**: đưa sổ về đúng trạng thái bản sao lưu. Trước đó phần mềm **tự tạo bản an toàn** (xem trong Lịch sử sao lưu, loại "Bản an toàn trước phục hồi").
5. Sau phục hồi, phần mềm đếm lại số bản ghi để xác nhận.

**Phục hồi khi đổi thiết bị mới:** cài ứng dụng trên thiết bị mới → Phục hồi từ tệp → chọn *Hợp nhất* hoặc *Thay toàn bộ*.

**Quên mật khẩu ứng dụng:** dữ liệu mã hóa không thể đọc được (đây là thiết kế bảo mật). Chỉ có thể phục hồi từ tệp sao lưu mà bạn nhớ mật khẩu tệp.

## 3.4. Đồng bộ giữa máy tính, iPad, iPhone

Mỗi thiết bị giữ bản đầy đủ của sổ và làm việc độc lập (kể cả không có mạng). Đồng bộ là việc trao đổi "gói đồng bộ" giữa các thiết bị:

**Trên iPad/iPhone (thủ công, vài giây):**
1. Thiết bị A: Cài đặt → *Xuất gói đồng bộ* → lưu vào iCloud Drive/OneDrive/Google Drive trong ứng dụng Tệp.
2. Thiết bị B: Cài đặt → *Nhập gói đồng bộ…* → chọn tệp đó. Kết quả hiển thị: số bản mới, cập nhật, xung đột.
3. Làm ngược lại B → A nếu B cũng có thay đổi.

**Trên Windows (tự động):** chọn *Thư mục đồng bộ* là thư mục OneDrive/Google Drive trên máy, bật *Tự động đồng bộ thư mục mỗi 5 phút*. Máy tính ghi gói của mình và đọc gói của các thiết bị khác đặt trong cùng thư mục. Trên iPad chỉ cần xuất gói vào cùng thư mục đó và nhập gói của máy tính.

**Mã hóa gói đồng bộ:** đặt *mật khẩu gói đồng bộ* (giống nhau trên mọi thiết bị). Mật khẩu chỉ giữ trong phiên làm việc, không lưu xuống đĩa.

**Xung đột:** nếu cùng một nội dung được sửa trên hai thiết bị giữa hai lần đồng bộ, phần mềm **không ghi đè** mà giữ cả hai, đưa vào mục *Xung đột* (cảnh báo trên Trang chủ). Mở mục đó, xem bảng so sánh từng trường và chọn: *Giữ bản trên máy này*, *Dùng bản thiết bị khác* hoặc *Gộp cả hai* (văn bản được nối, có dòng phân cách).

## 3.5. Kiểm tra định kỳ khả năng phục hồi (khuyến nghị mỗi quý)

1. Xuất tệp sao lưu có mật khẩu.
2. Trên một trình duyệt khác (hoặc cửa sổ riêng tư), mở ứng dụng → Phục hồi từ tệp → Thay toàn bộ.
3. Đối chiếu số bản ghi và mở thử vài cuộc họp, dự án gần đây.
4. Đóng cửa sổ riêng tư (dữ liệu thử sẽ tự xóa).

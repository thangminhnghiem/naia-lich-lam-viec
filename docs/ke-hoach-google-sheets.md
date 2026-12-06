# Kế hoạch kết nối Google Sheets (bước sau)

Mục tiêu: lịch làm việc và đơn nghỉ trong app tự chép sang một file Google Sheets để xem, in, hoặc tính lương.

## Cách làm dự kiến
Dùng **Google Apps Script** (công cụ có sẵn trong Google Sheets, miễn phí):

1. Tạo một file Google Sheets, ví dụ "Lịch Naia – dữ liệu".
2. Vào **Tiện ích mở rộng → Apps Script**, dán đoạn script sẽ được viết sẵn.
3. Script dùng chính tài khoản Google của anh (chủ dự án Firebase) để đọc dữ liệu Firestore qua API, rồi ghi vào các tab:
   - `Lich_YYYY-MM`: mỗi nhân viên một hàng, mỗi ngày một cột, ghi giờ ca.
   - `Nghi_phep`: danh sách đơn nghỉ và trạng thái.
   - `Nhan_su`: danh sách nhân viên theo team.
4. Đặt lịch chạy tự động (ví dụ mỗi giờ một lần) bằng **Triggers** trong Apps Script.

Chiều ngược lại (sửa trên Sheets rồi cập nhật vào app) làm được nhưng dễ ghi đè dữ liệu, nên chỉ làm khi thật cần.

## Thông báo đẩy khi app đang đóng (tuỳ chọn)
Hiện tại app báo thông báo khi app đang mở. Muốn điện thoại nhận thông báo cả khi đã đóng app, cần **Firebase Cloud Messaging** và một đoạn code chạy trên máy chủ (Cloud Functions). Cloud Functions yêu cầu chuyển Firebase sang gói **Blaze** (trả theo mức dùng, phải gắn thẻ; với quy mô nhỏ thường gần như 0 đồng). Có thể thay bằng gửi tin qua Zalo OA hoặc email từ Apps Script.

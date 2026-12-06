# Kết nối Firebase

Firebase là dịch vụ của Google để lưu dữ liệu chung và đăng nhập. Gói **Spark** miễn phí là đủ cho app này (không cần thẻ thanh toán).

Toàn bộ làm trên trình duyệt, mất khoảng 15 phút.

## Bước 1. Tạo dự án Firebase
1. Mở https://console.firebase.google.com và đăng nhập bằng Gmail của anh (nên dùng Gmail công việc của Naia).
2. Bấm **Create a project** (hoặc **Add project**).
3. Đặt tên, ví dụ `naia-lich`. Bấm **Continue**.
4. Màn hình Google Analytics: tắt đi (không cần), bấm **Create project**. Chờ xong thì bấm **Continue**.

## Bước 2. Thêm app web và lấy cấu hình
1. Ở trang tổng quan dự án, bấm biểu tượng **</>** (Web).
2. **App nickname**: gõ `naia-lich-web`. **Không** tick Firebase Hosting. Bấm **Register app**.
3. Firebase hiện một đoạn code có `const firebaseConfig = { ... }`. Sao chép **phần trong dấu ngoặc nhọn** (từ `apiKey` đến `appId`).
4. Mở kho GitHub, vào file `js/config.js`, bấm biểu tượng bút chì (**Edit this file**).
5. Thay dòng `export const firebaseConfig = null;` bằng:
   ```js
   export const firebaseConfig = {
     apiKey: "...",
     authDomain: "...",
     projectId: "...",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```
   (dán đúng các giá trị vừa sao chép)
6. Bấm **Commit changes** → **Commit changes**.

> Các giá trị này không phải mật khẩu, để công khai trên GitHub là bình thường. Dữ liệu được bảo vệ bằng quy tắc bảo mật ở Bước 5.

## Bước 3. Bật đăng nhập bằng Google
1. Trong Firebase Console, cột trái: **Build** → **Authentication** → **Get started**.
2. Tab **Sign-in method** → chọn **Google** → bật **Enable** → chọn email hỗ trợ → **Save**.
3. Tab **Settings** → **Authorized domains** → **Add domain** → gõ `thangminhnghiem.github.io` → **Add**.

## Bước 4. Tạo cơ sở dữ liệu Firestore
1. Cột trái: **Build** → **Firestore Database** → **Create database**.
2. **Location**: chọn `asia-southeast1 (Singapore)` (gần Việt Nam nhất). Lưu ý: chọn rồi không đổi được.
3. Chọn **Start in production mode** → **Create**.

## Bước 5. Dán quy tắc bảo mật
1. Trong Firestore Database, bấm tab **Rules**.
2. Xoá hết nội dung cũ, dán toàn bộ nội dung file `firestore.rules` trong kho GitHub.
3. Bấm **Publish**.

## Bước 6. Đăng nhập lần đầu
1. Mở trang app (địa chỉ GitHub Pages). Bấm **Đăng nhập bằng Google**.
2. Người đăng nhập **đầu tiên** sẽ thấy màn hình **Thiết lập lần đầu** và trở thành quản lý. App tự tạo 6 team.
3. Vào tab **Nhân sự**, thêm từng nhân viên kèm **Gmail** của họ. Chỉ những Gmail có trong danh sách mới vào được app.
4. Muốn ai cũng là quản lý (được xếp lịch, duyệt đơn): sửa người đó và tick **Là quản lý**.

## Gặp lỗi thường gặp
| Hiện tượng | Cách xử lý |
|---|---|
| Bấm đăng nhập báo `auth/unauthorized-domain` | Làm lại Bước 3, mục Authorized domains. |
| Báo "Chưa có quyền vào app" | Quản lý chưa thêm Gmail đó vào tab Nhân sự, hoặc gõ sai email. |
| Báo "Không đọc được dữ liệu" | Kiểm tra đã làm Bước 4 và Bước 5 chưa. |

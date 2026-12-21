// ===================================================================
//  CẤU HÌNH FIREBASE
//  Dán đoạn firebaseConfig lấy từ Firebase Console vào đây
//  (xem hướng dẫn trong docs/huong-dan-firebase.md).
//  Khi để null, app chạy ở CHẾ ĐỘ DÙNG THỬ: dữ liệu chỉ lưu trên trình duyệt này.
// ===================================================================
// Máy chủ kiểm tra PIN của nhân viên = Apps Script của file Sheet "Lịch làm việc Naia" (apps_script/Code.gs).
// Dán link Web app (…/exec) vào đây sau khi Deploy. Để trống = nhân viên chưa đăng nhập bằng PIN được.
export const pinApi = "https://script.google.com/macros/s/AKfycbw25uwuWMHyTOCx0nv5pUzPboUaBbKE-Q0bM34WcXm6DSgp600JhplRmldMY-_PgbEiAg/exec";

// Dùng chung dự án Firebase "naia-van-hanh" với app Naia Retreat (09/12/2026) để Owner xem lịch từ app Retreat.
export const firebaseConfig = {
  apiKey: "AIzaSyDiUEtmZjyCXlsk3E6CK__DZxnfqiBK9eE",
  authDomain: "naia-van-hanh.firebaseapp.com",
  projectId: "naia-van-hanh",
  storageBucket: "naia-van-hanh.firebasestorage.app",
  messagingSenderId: "313907098115",
  appId: "1:313907098115:web:d3d7e7dcaef7da74029436"
};

// Khoá Web Push (VAPID) của dự án naia-van-hanh (Cloud Messaging → Web Push certificates), dùng chung app Retreat.
// Khoá công khai, để nhận thông báo việc khi app đóng.
export const vapidKey = "BFwf5goVuB2Zr2cGfi90UlTPiB5f8nl2WQEKLDdAw6j5K3wv09mEn-pU9ujtMpjHwGyic4I6AtEJaOCO_lYiQFo";

// Ví dụ sau khi dán (các giá trị dưới đây chỉ là mẫu):
// export const firebaseConfig = {
//   apiKey: "AIza...",
//   authDomain: "naia-lich.firebaseapp.com",
//   projectId: "naia-lich",
//   storageBucket: "naia-lich.appspot.com",
//   messagingSenderId: "1234567890",
//   appId: "1:1234567890:web:abc123"
// };

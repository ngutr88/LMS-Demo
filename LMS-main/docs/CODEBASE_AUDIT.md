# Báo cáo Rà soát Mã nguồn & Đối chiếu Thiết kế (Codebase Audit)
## Dự án Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Ngày rà soát lần đầu:** 10/12/2026
- **Ngày cập nhật nghiệm thu Phase 0:** 10/12/2026 (**Đã hoàn thành 100% nâng cấp UI/UX & xử lý dứt điểm 6/6 vấn đề kỹ thuật**)
- **Phạm vi rà soát:** Toàn bộ mã nguồn `webapp/`, `mobile/`, tài nguyên nội bộ `public/` & `vendor/`, bộ ảnh thiết kế `mockups/` đối chiếu với `docs/PRD.md`, `docs/PLAN.md` và `AGENT.md`.

---

## 1. Tóm tắt Hiện trạng Kỹ thuật sau Nghiệm thu Phase 0 (Executive Summary)

Kho mã nguồn hiện tại là **bộ Prototype giao diện chuẩn hóa hoàn chỉnh (Self-hosted Static UI/UX Prototype)** viết bằng HTML5, CSS3 và Vanilla JavaScript, tự chủ **100% tài nguyên offline** cho mạng Intranet cách ly của TKV (chuẩn ATTT Cấp độ 2), sẵn sàng làm bản mẫu đối chiếu 1-1 để khởi tạo kiến trúc Monorepo ở **Phase 1 (MVP)**.

| Hạng mục | Quy mô sau Phase 0 | Mức độ hoàn thiện Prototype | Trạng thái chuyển tiếp Production (MVP) |
| :--- | :--- | :--- | :--- |
| **Web App (`webapp/`)** | **39 file HTML**, **15 file CSS**, **2 file JS**, **10 ảnh `public/`**, **23 file tự chủ `vendor/`** | **100%** luồng 39 màn hình đa vai trò; **100%** màn hình có thiết kế mới đã nâng cấp khớp Mockup (**14/14 nhóm mockup** = 19/19 ảnh); `0` URL ngoài Internet | Đã chuẩn hóa Design Tokens & tài nguyên tự chủ, sẵn sàng chuyển sang Next.js (`apps/web`) ở Sprint 1 |
| **Mobile App (`mobile/`)** | **1 file HTML** (16 màn hình & hộp thoại), **1 file CSS**, **2 file JS** (`data.js`, `app.js`), **1 README**, 15 ảnh `mockup/` | **100%** luồng Học viên trên khung `430px`: đủ **5 tab `.bottom-nav`** & **16 hash routes** khớp toàn bộ 15 ảnh `mobile/mockup/`, 49 SVG icons nội bộ, vùng chạm `>= 40×40px` | Thư mục `mobile/lms-native/` sẵn sàng khởi tạo Expo / React Native ở Phase 2 |
| **Backend, DB & Tích hợp** | Hồ sơ kiến trúc & biên bản tích hợp hoàn chỉnh tại `docs/` | Đang dùng dữ liệu mẫu chuẩn nghiệp vụ VBS–TKV (`HR-TKV`, `VBS-YYYY-XXXX`, RBAC `A/T/O/S`) | Đã chốt cấu hình tích hợp CNTT VBS/TKV tại `INTEGRATION_SIGNOFF_P0_4.md`, sẵn sàng khởi tạo `apps/api` |

---

## 2. Kiểm kê Chi tiết Phân hệ Web (`webapp/`)

### 2.1. Thống kê 39 màn hình theo 4 không gian vai trò

| Phân hệ (`data-role`) | Số trang | Danh sách file HTML | Đã Redesign (Mockup mới) | Có JS tương tác & tự chủ Offline |
| :--- | :---: | :--- | :---: | :--- |
| **Học viên (`hv`)** | **14** | `index.html`, `khoa-hoc-cua-toi.html`, `chi-tiet-khoa-hoc.html`, `hoc-bai-giang.html`, `bai-tu-luan.html`, `lich-hoc-thi.html`, `lam-bai-thi.html`, `ket-qua-thi.html`, `thao-luan.html`, `khao-sat.html`, `chung-chi-hoc-vien.html`, `xep-hang.html`, `thong-bao.html`, `thong-tin-ca-nhan.html` | **10/10 trang có mockup:** `khoa-hoc-cua-toi`, `chi-tiet-khoa-hoc` (+ popup ĐK), `hoc-bai-giang`, `bai-tu-luan`, `lich-hoc-thi`, `lam-bai-thi`, `ket-qua-thi`, `thao-luan`, `khao-sat`, `chung-chi-hoc-vien` | 10 trang Redesign tương tác đầy đủ + `app.js` dùng chung (100% offline) |
| **Giảng viên / CBQL (`gv`)** | **16** | `dashboard-giang-vien.html`, `quan-ly-lop-hoc.html`, `them-lop-hoc.html`, `quan-ly-hoc-lieu.html`, `ngan-hang-de-thi.html`, `ca-thi.html`, `giam-sat-thi.html`, `diem-danh-cham-diem.html`, `quan-ly-chung-chi.html`, `ke-hoach-dao-tao.html`, `khao-sat-nhu-cau.html`, `xet-hoan-thanh.html`, `chi-phi-dao-tao.html`, `quan-ly-giang-vien.html`, `khung-nang-luc.html`, `chu-de-chuong-trinh.html` | Đồng bộ khung chuẩn `main.css` & nhận diện VBS (nhóm `gv` không có mockup tách riêng) | Điều hướng chung, `#bellBtn`, `#roleSwitch`, Font/Icon nội bộ (`app.js`) |
| **Quản trị HT (`ad`)** | **6** | `quan-ly-nguoi-dung.html`, `phan-quyen.html`, `danh-muc-he-thong.html`, `thiet-lap-he-thong.html`, `nhat-ky-he-thong.html`, `bao-cao.html` | **4/4 trang có mockup:** `bao-cao.html` (3 tab Chart.js), `quan-ly-nguoi-dung.html`, `phan-quyen.html`, `nhat-ky-he-thong.html` | `bao-cao.js` (local Chart.js), JS quản trị người dùng, ma trận RBAC `A/T/O/S/—` & Audit Log bất biến |
| **Lãnh đạo (`ld`)** | **3** | `dashboard-lanh-dao.html`, `bao-cao-kpi.html`, `bao-cao-don-vi.html` | Đồng bộ khung chuẩn `main.css` & biểu đồ SVG nội bộ | Điều hướng chung, `#bellBtn`, `#roleSwitch`, Font/Icon nội bộ (`app.js`) |

### 2.2. Đối chiếu Bộ ảnh `webapp/mockups/` với HTML sau Phase 0 (`14/14` nhóm đạt 100%)

| Nhóm | Thư mục / File Mockup | Màn hình HTML & CSS tương ứng | Trạng thái nghiệm thu Phase 0 |
| :--- | :--- | :--- | :--- |
| `hv` | `khoahoc/KhoaHoc.png` | `html/hv/khoa-hoc-cua-toi.html` (`khoa-hoc-cua-toi.css`) | **Đã hoàn thiện & nghiệm thu 100%** (dọn khối v0.2 cũ, bổ sung Empty state) |
| `hv` | `khoahoc/KhoaHoc_ChiTietKhoaHoc*.png` (2 ảnh) | `html/hv/chi-tiet-khoa-hoc.html` (`chi-tiet-khoa-hoc.css`) | **Đã hoàn thiện & nghiệm thu 100%** (đồng bộ khung + Popup xác nhận đăng ký khớp ảnh thứ 2) |
| `hv` | `baituluan/BaiTuLuan.png` | `html/hv/bai-tu-luan.html` (`bai-tu-luan.css`) | **Đã hoàn thiện & nghiệm thu 100%** (dọn sạch khối `#hv-essay` v0.2 cũ) |
| `hv` | `lambaithi/LamBaiThi.png` | `html/hv/lam-bai-thi.html` (`lam-bai-thi.css`) | **Đã hoàn thiện & nghiệm thu 100%** (dọn sạch khối `#hv-exam` v0.2 cũ) |
| `hv` | `lambaithi/LamBaiThi_KetQuaBaiThi.png` & `tiendovaketqua/*KetQua*.png` | `html/hv/ket-qua-thi.html` (`ket-qua-bai-thi.css`) | **Đã hoàn thiện & nghiệm thu 100%** (dọn sạch khối `#hv-result` v0.2 cũ) |
| `hv` | `hoctructuyen/HocTrucTuyen.png` | `html/hv/hoc-bai-giang.html` (`hoc-bai-giang.css`) | **Đã nâng cấp & nghiệm thu 100%** (Video chống tua ATLĐ, PDF, SCORM 2004, 4 tab & ghi chú) |
| `hv` | `lichhocvathi/LichHocvaThi.png` | `html/hv/lich-hoc-thi.html` (`lich-hoc-thi.css`) | **Đã nâng cấp & nghiệm thu 100%** (Lịch Tháng/Tuần/Danh sách, lọc sự kiện, modal phòng/ca thi) |
| `hv` | `thaoluanvahoidap/ThaoLuanvaHoiDap.png` | `html/hv/thao-luan.html` (`thao-luan.css`) | **Đã nâng cấp & nghiệm thu 100%** (Thảo luận & Hỏi đáp, lọc chủ đề, nổi bật Giảng viên, tạo câu hỏi) |
| `hv` | `khaosat/KhaoSat.png` | `html/hv/khao-sat.html` (`khao-sat.css`) | **Đã nâng cấp & nghiệm thu 100%** (Thang Likert, đánh giá sao, 5 thẻ biểu cảm SVG, ẩn danh) |
| `hv` | `tiendovaketqua/TienDovaKetQua_ChungChi.png` | `html/hv/chung-chi-hoc-vien.html` (`chung-chi-hoc-vien.css`) | **Đã nâng cấp & nghiệm thu 100%** (4 tab Tiến độ & Chứng chỉ `VBS-YYYY-XXXX`, phôi bằng & QR) |
| `ad` | `baocaodonvi/BaoCao_*.png` (3 ảnh) | `html/ad/bao-cao.html` (`bao-cao.css` + `bao-cao.js`) | **Đã hoàn thiện & nghiệm thu 100%** (đồng bộ Topbar/Sidebar chuẩn, 3 tab Chart.js nội bộ) |
| `ad` | `nguoidung/NguoiDung.png` | `html/ad/quan-ly-nguoi-dung.html` (`quan-ly-nguoi-dung.css`) | **Đã nâng cấp & nghiệm thu 100%** (`5.024` tài khoản TKV, khóa trường `HR-TKV`, `AD` vs `MFA`) |
| `ad` | `vaitro/VaiTro.png` | `html/ad/phan-quyen.html` (`phan-quyen.css`) | **Đã nâng cấp & nghiệm thu 100%** (5 vai trò × Quyền chức năng & Phạm vi dữ liệu `A/T/O/S/—`) |
| `ad` | `nhatky/NhatKy.png` | `html/ad/nhat-ky-he-thong.html` (`nhat-ky-he-thong.css`) | **Đã nâng cấp & nghiệm thu 100%** (Audit Log bất biến ATTT Cấp độ 2, JSON Diff, SHA-256, CSV) |

---

## 3. Trạng thái Xử lý 6 Vấn đề Kỹ thuật sau Phase 0 (`6/6` Đã Khắc phục Triệt để)

Toàn bộ 6 vấn đề kỹ thuật và khoảng trống phát hiện ở đợt rà soát đầu tiên đã được khắc phục và kiểm định độc lập:

### 3.1. [ĐÃ KHẮC PHỤC] Nút Chuông thông báo (`#bellBtn`) hoạt động trên toàn bộ 39 trang
- **Giải pháp đã triển khai:** Lưu `const scriptUrl = document.currentScript?.src || window.location.href;` ngay đầu IIFE trong `webapp/js/app.js` và điều hướng `#bellBtn` tới `new URL('../html/hv/thong-bao.html', scriptUrl).href`. Đồng thời chuẩn hóa đóng/mở menu mobile hamburger (`.hamb`, `.scrim`, phím `Escape`, `aria-expanded`) hoạt động mượt trên mọi trang từ cả thư mục gốc lẫn `html/<role>/*.html`.

### 3.2. [ĐÃ KHẮC PHỤC] Chuẩn hóa Layout và Sidebar tại `webapp/html/ad/bao-cao.html`
- **Giải pháp đã triển khai:** Đồng bộ đầy đủ `body[data-role="ad"][data-page="ad-report"]`, `#loginScreen`, `<header class="topbar">` (`#roleSwitch`, thanh tìm kiếm, `#bellBtn`, nút đăng xuất, logo nội bộ) và `<aside class="sidebar">` 4 vai trò khớp 38 trang còn lại. Gắn `data-target="ad-report"` và class `active` vào mục Báo cáo để `app.js` không chèn lặp mục thứ hai; loại bỏ hoàn toàn liên kết Tổng quan trỏ nhầm sang `../../index.html` của Học viên; khắc phục tràn ngang lưới biểu đồ trên màn hình nhỏ.

### 3.3. [ĐÃ KIỂM SOÁT & LÊN LỘ TRÌNH COMPONENT HÓA] Lặp lại HTML khung (Shell Duplication)
- **Hiện trạng sau Phase 0:** Toàn bộ **39/39 file HTML** đã đồng bộ cùng một cấu trúc khung Topbar/Sidebar chuẩn xác, điều khiển thống nhất qua `webapp/js/app.js` và `webapp/css/main.css` mà không phụ thuộc vào script `tools/split_prototype.py` cũ. Khi khởi tạo Next.js ở **Phase 1 — Sprint 1**, phần khung này sẽ được gom duy nhất vào `AppShellLayout` (`Topbar` + `RoleSidebar` + `AuthModal`).

### 3.4. [ĐÃ KHẮC PHỤC] Dọn sạch khối giao diện v0.2 ẩn thừa trên toàn bộ 14 trang Redesign
- **Giải pháp đã triển khai:** Đã xóa bỏ hoàn toàn khối `<section class="screen active" id="hv-...">` v0.2 cũ và các rule `#hv-... { display: none !important }` trên cả 4 trang Redesign trước đó (`khoa-hoc-cua-toi`, `bai-tu-luan`, `lam-bai-thi`, `ket-qua-thi`) cũng như toàn bộ 8 trang Redesign mới của `P0.2`. DOM gọn sạch, không trùng lặp ID và không phát sinh lỗi null selector.

### 3.5. [ĐÃ KHẮC PHỤC] Tự chủ 100% Tài nguyên Offline cho mạng Intranet TKV (`webapp/vendor/`)
- **Giải pháp đã triển khai:**
  1. Thay thế toàn bộ ảnh logo ngoài (`encrypted-tbn0.gstatic.com`) trên cả 39 trang bằng tài nguyên nội bộ `public/logo-school-round.png`.
  2. Đóng gói cục bộ trọn bộ font tiếng Việt `Be Vietnam Pro` (`400/500/600/700`, 12 file `.woff2` + `be-vietnam-pro.css`) vào `webapp/vendor/fonts/` và nạp trực tiếp từ `webapp/css/main.css`, gỡ bỏ hoàn toàn thẻ `<link>` Google Fonts ngoài.
  3. Đóng gói cục bộ `Font Awesome 6.7.2` (`all.min.css` + 8 file `webfonts/*`) vào `webapp/vendor/fontawesome/`, nạp nội bộ từ `webapp/js/app.js`.
  4. Đóng gói cục bộ `Chart.js v4.4.8` vào `webapp/vendor/chartjs/chart.umd.min.js` cho `bao-cao.html`.
- **Kết quả kiểm định:** Quét tĩnh và kiểm thử trình duyệt khi chặn hoàn toàn Internet xác nhận **`0` URL/request ra ngoài mạng** trên toàn bộ `webapp/` và `mobile/`.

### 3.6. [ĐÃ KHẮC PHỤC] Hoàn thiện 100% Phân hệ Mobile (`mobile/` — 5 Tab & 16 Màn hình)
- **Giải pháp đã triển khai:** Hiện thực hóa đầy đủ toàn bộ luồng nghiệp vụ theo bộ **15 ảnh `mobile/mockup/`** trên khung `--shell-w: min(100vw, 430px)` với 5 tab `.bottom-nav` (*Trang chủ, Khóa học, Lịch, Thảo luận, Cá nhân*), Hash Router 16 màn hình/hộp thoại (`mobile/index.html`, `styles.css`, `data.js`, `app.js`), 49 SVG icons nội bộ, vùng chạm cảm ứng `>= 40×40px`, đồng bộ đầy đủ thuộc tính ARIA và `0px` lệch/tràn ngang.

---

## 4. Những Tài sản Giá trị Tái sử dụng Trực tiếp sang Phase 1 (Production MVP)

1. **Hệ thống Design Tokens & Gói Vendor Offline (`webapp/css/main.css` & `webapp/vendor/`):** Bộ màu thương hiệu VBS (`--brand: #1c498c`, `--accent: #D99A2B`), thang màu ngữ nghĩa, bố cục Sidebar `248px` × Topbar `62px` cùng bộ font `Be Vietnam Pro` `.woff2` và icon tự chủ có thể đưa thẳng vào `apps/web` (Next.js) để chạy trong mạng Intranet TKV ngay từ Sprint 1.
2. **Bản mẫu Giao diện Nghiệm thu 100% (39 màn Web + 16 màn Mobile):** Đầy đủ trạng thái lọc, tìm kiếm tiếng Việt, modal, empty state và bất biến nghiệp vụ (`HR-TKV` chỉ xem, chứng chỉ `VBS-YYYY-XXXX`, video chống tua ATLĐ, phòng thi đếm ngược, Audit Log bất biến), làm chuẩn đối chiếu E2E cho đội Frontend & QA.
3. **Ma trận RBAC 5 vai trò × Phạm vi dữ liệu `A/T/O/S/—`:** Đã kiểm chứng trực quan trên cả `app.js` và giao diện cấu hình `phan-quyen.html`, chuyển hóa trực tiếp thành `DataScopeGuard` ở tầng NestJS API (`BE.md`).
4. **Bộ ảnh bìa, Logo nội bộ (`webapp/public/`) & Dữ liệu mẫu chuẩn ngành Than – Khoáng sản (`mobile/data.js`):** Phục vụ trực tiếp cho Seed Data môi trường Staging và kịch bản Demo UAT với Trường VBS — Tập đoàn TKV.

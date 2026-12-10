# Kế hoạch Triển khai Tổng thể & Lộ trình Kỹ thuật (Master Implementation Plan)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Phiên bản:** 1.2 (Cập nhật ngày `10/12/2026` — **Đã hoàn thành & nghiệm thu 100% Phase 0 và Phase 1 — Sprint 1**)
- **Tham chiếu:** `docs/PRD.md`, `docs/CODEBASE_AUDIT.md`, `docs/INTEGRATION_SIGNOFF_P0_4.md`, `docs/BE.md`, `docs/FE.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/SECURITY_DEPLOYMENT.md`.

---

## 1. Sơ đồ Lộ trình Phát triển Tổng thể (4 Giai đoạn)

```mermaid
flowchart LR
    P0["Phase 0 (2 Tuần)<br/>Chuẩn hóa Prototype<br/>& Chốt SRS/UI"] --> P1["Phase 1 (8–10 Tuần)<br/>MVP Core LMS & Khảo thí<br/>(Web + BE + ATTT Cấp 2)"]
    P1 --> P2["Phase 2 (6–8 Tuần)<br/>Kế hoạch năm, Khung năng lực,<br/>LMS Mobile & KPI Lãnh đạo"]
    P2 --> P3["Phase 3 (4–6 Tuần)<br/>Gamification, Học Offline Mỏ<br/>& AI Trợ giảng"]
```

---

## 2. Phân rã Công việc Chi tiết theo Giai đoạn (WBS)

### 2.1. Phase 0 — Chuẩn hóa UI/UX Prototype & Chốt Nghiệp vụ (Tuần 1–2) — [ĐÃ HOÀN THÀNH 100% · 10/12/2026]
**Mục tiêu:** Giải quyết toàn bộ 6 vấn đề trong `CODEBASE_AUDIT.md`, hoàn thiện 100% màn hình theo Mockup để trình diễn nghiệm thu giao diện với Trường VBS — TKV và chốt 5 câu hỏi mở ở Mục 9 `PRD.md`. *(Xem nhật ký nghiệm thu chi tiết tại [`../timelines/10-12-2026.md`](../timelines/10-12-2026.md)).*

| Hạng mục công việc | Đầu ra bàn giao (Deliverables) | Tiêu chí hoàn thành (DoD) | Trạng thái |
| :--- | :--- | :--- | :---: |
| **P0.1. Sửa lỗi & Chuẩn hóa khung Web Prototype** | - Sửa sự kiện chuông thông báo `#bellBtn` trong `webapp/js/app.js` bằng `scriptUrl`.<br>- Đồng bộ Topbar/Sidebar của `bao-cao.html` khớp 38 trang còn lại & bổ sung Popup xác nhận đăng ký `chi-tiet-khoa-hoc.html`.<br>- Nội bộ hóa ảnh logo từ `webapp/public/`, đóng gói `webapp/vendor/` (`Chart.js`, `Font Awesome 6.7.2`, font `Be Vietnam Pro`) & dọn sạch khối HTML v0.2 ẩn thừa ở 4 trang Redesign. | Chạy local port `5501` `0` lỗi console, `0` URL ngoài, không vỡ ảnh/icon/biểu đồ khi ngắt mạng Internet. | **Hoàn thành 100%**<br>*(10/12/2026)* |
| **P0.2. Redesign nốt 8 màn hình Web có Mockup** | - Nhóm `hv`: `hoc-bai-giang`, `lich-hoc-thi`, `thao-luan`, `khao-sat`, `chung-chi-hoc-vien`.<br>- Nhóm `ad`: `quan-ly-nguoi-dung`, `phan-quyen`, `nhat-ky-he-thong`. | Giao diện khớp 100% với 19 ảnh trong `webapp/mockups/` (`14/14` nhóm), responsive Desktop (`1366px+`) & Mobile (`<= 768px`). | **Hoàn thành 100%**<br>*(10/12/2026)* |
| **P0.3. Hoàn thiện Prototype Mobile (15 ảnh Mockup)** | - Dựng đầy đủ 16 màn hình/hộp thoại Xem tài liệu, Lịch, Bài tập, Bài thi, Thảo luận, Trang chủ & Cá nhân trong `mobile/` và nối điều hướng 5 tab `bottom-nav`. | Thao tác mượt trên khung `430px` tại port `4173`, khớp 15 ảnh `mobile/mockup/`, vùng chạm `>= 40×40px`, chuẩn ARIA, `0` CDN ngoài. | **Hoàn thành 100%**<br>*(10/12/2026)* |
| **P0.4. Chốt tích hợp kỹ thuật với CNTT VBS/TKV** | - Ban hành [`docs/INTEGRATION_SIGNOFF_P0_4.md`](./INTEGRATION_SIGNOFF_P0_4.md) thống nhất kết nối `AD-Domain`, `HR-TKV` (kèm Plug-in Adapter), hạ tầng 4 vùng mạng ATTT Cấp độ 2, quy chuẩn chữ ký số chứng chỉ `VBS-YYYY-XXXX`, chống tua video ATLĐ và Proctoring. | Giải quyết trọn vẹn 5/5 điểm mở Mục 9 `PRD.md`; chốt xong cấu hình môi trường Staging/Production. | **Hoàn thành 100%**<br>*(10/12/2026)* |

---

### 2.2. Phase 1 — Xây dựng MVP Core LMS & Khảo thí (`P0` — Tuần 3–12)
**Mục tiêu:** Đưa hệ thống Web chính thức đi vào vận hành thực tế với luồng đào tạo – học tập – thi trực tuyến – cấp chứng chỉ đạt chuẩn ATTT Cấp độ 2. *(Xem biên bản nghiệm thu Sprint 1 tại [`../timelines/10-12-2026.md`](../timelines/10-12-2026.md)).*

| Sprint (2 tuần/sprint) | Backend & Database (`apps/api`) | Frontend Web (`apps/web`) | Hạ tầng & QA | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **Sprint 1**<br>*Nền tảng, IAM & Tổ chức* | - Khởi tạo Monorepo, PostgreSQL migrations nhóm bảng `IAM & Org`.<br>- Xây dựng Auth (`AD-SSO` + `Local/MFA` + Lockout), `DataScopeGuard (A/T/O/S)` & `AuditLogInterceptor`.<br>- API Người dùng, Cây đơn vị 42+ công ty, Import Excel & đồng bộ `HR-TKV`. | - Khởi tạo Next.js + Design Tokens từ `main.css` (self-host font & icons).<br>- Xây dựng `AppShellLayout`, màn Đăng nhập/MFA, Quản lý người dùng, Danh mục, RBAC Matrix, Nhật ký hệ thống & Hồ sơ cá nhân. | - Dựng Docker Compose (PG, Redis, MinIO, Nginx TLS).<br>- Kiểm thử phân quyền chéo đơn vị (anti-IDOR). | **Hoàn thành 100%**<br>*(10/12/2026)* |
| **Sprint 2**<br>*Học liệu, Khóa học & Lớp học* | - Tích hợp MinIO Presigned Upload.<br>- Worker FFmpeg chuyển mã Video HLS & bộ giải nén/kiểm tra an toàn gói SCORM 1.2/2004.<br>- API Chủ đề/Chương trình, Khóa học, Mở lớp (Tiên quyết, Waitlist, Trọng số) & Ghi danh/Duyệt ĐK. | - Màn hình Thư viện học liệu, Chủ đề/Chương trình.<br>- Màn Quản lý lớp học, Form thêm lớp học, Danh mục khóa học, Chi tiết khóa học & luồng Đăng ký / Duyệt ghi danh. | - Kiểm thử bảo mật file upload & cô lập Subdomain chạy SCORM. | **Sẵn sàng khởi công**<br>*(Sprint kế tiếp)* |
| **Sprint 3**<br>*Học tập & Bài tự luận* | - API Dashboard Học viên, Đề cương mở khóa tuần tự.<br>- Heartbeat tiến độ Video chống tua nhanh (`watched_intervals`) & SCORM CMI Runtime API.<br>- API Bài tự luận (Auto-save nháp, nộp file `<= 20MB`, chấm điểm) & Lịch học/thi. | - Dashboard Học viên & Dashboard Giảng viên/CBQL.<br>- **Course Player** (HLS Anti-Skip + SCORM Bridge + Ghi chú + Tài liệu).<br>- Màn Làm bài tự luận (TipTap + Kéo thả file) & Lịch học/thi. | - Kiểm thử tương thích gói SCORM 1.2 / 2004 thực tế của VBS. | **Theo lộ trình** |
| **Sprint 4**<br>*Ngân hàng đề & Phòng thi* | - API Ngân hàng 5 loại câu hỏi & Thuật toán sinh mã đề tự động theo ma trận.<br>- API Ca thi, Phòng thi (Redis Answer Buffer + Write-Behind DB + BullMQ Auto-Submit đúng giây hết giờ).<br>- Chấm điểm tự động & công bố kết quả. | - Màn Ngân hàng câu hỏi & đề thi, Quản lý chuyên đề & ca thi.<br>- **Phòng thi trực tuyến** (Đồng bộ giờ server, `IndexedDB` chống rớt mạng, đánh dấu câu, báo lỗi câu hỏi) & Trang Kết quả thi. | - **Load Test `k6`:** Mô phỏng `1.000` thí sinh lưu đáp án & nộp bài đồng thời (`p95 < 300ms`). | **Theo lộ trình** |
| **Sprint 5**<br>*Chứng chỉ, Báo cáo & Hardening* | - Engine tự động xét hoàn thành theo tiêu chí lớp & luồng `CBQL` phê duyệt.<br>- Worker sinh PDF chứng chỉ (`VBS-YYYY-XXXX` + QR xác thực) & thu hồi chứng chỉ.<br>- API Báo cáo đơn vị/học viên & Xuất Excel/PDF. | - Màn Xét hoàn thành khóa học, Quản lý mẫu & danh sách chứng chỉ, Chứng chỉ học viên.<br>- Trang Báo cáo quản trị (`Chart.js`) & Trung tâm thông báo. | - Kiểm thử xâm nhập (Pentest) ATTT Cấp độ 2, UAT & Go-Live MVP. | **Theo lộ trình** |

---

### 2.3. Phase 2 — Quản trị Chiến lược, Giám sát Thi & Mobile App (`P1` — Tuần 13–20)
**Mục tiêu:** Số hóa toàn diện nghiệp vụ kế hoạch/ngân sách của Phòng Đào tạo VBS, phát hành ứng dụng **LMS Mobile** lên App Store / Google Play (hoặc MDM nội bộ) và cung cấp Dashboard chiến lược cho Ban Lãnh đạo.

1. **Nghiệp vụ Kế hoạch & Năng lực (Tuần 13–15):**
   - Triển khai **Khung năng lực theo chức danh** (`FR-PLN-02`) và tính tự động % đạt chuẩn chức danh trên Dashboard Học viên.
   - Xây dựng **Khảo sát nhu cầu đào tạo** gửi 42+ đơn vị, **Kế hoạch đào tạo năm** theo Quý, **Quản lý chi phí đào tạo** & **Quản lý đội ngũ giảng viên** (`FR-PLN-03..06`).
2. **Tương tác, Điểm danh QR & Giám sát Thi Live (Tuần 15–17):**
   - WebSocket `/ws/proctoring` và màn hình **Giám sát thi trực tuyến** thời gian thực (`FR-EXM-04`).
   - Điểm danh buổi học Offline/Blended bằng **Mã QR động** (`FR-CLS-04`), Diễn đàn **Thảo luận & Hỏi đáp**, **Khảo sát ẩn danh sau đào tạo** (`FR-LRN-06`) và Thiết lập cấu hình hệ thống (`FR-ADM-05`).
3. **Ứng dụng Di động LMS Mobile & Dashboard Lãnh đạo (Tuần 16–20):**
   - Phát triển ứng dụng **Expo / React Native** tại `apps/mobile` (`mobile/lms-native`) bao phủ đủ 5 tab & 15 màn hình thiết kế, tích hợp Push Notification (FCM/APNs) và Camera quét QR điểm danh.
   - Xây dựng Materialized Views & giao diện **Dashboard Lãnh đạo**, **Báo cáo KPI & ROI đào tạo**, **Báo cáo so sánh đơn vị** (`FR-RPT-01..02`).

---

### 2.4. Phase 3 — Gamification, Học Offline Vùng Mỏ & AI (`P2` — Tuần 21–25)
- **Hệ thống Gamification (`FR-LRN-07`):** Sổ cái điểm kinh nghiệm (`XP`), Bảng xếp hạng đơn vị Tháng/Quý/Năm, Huy hiệu thành tích và đổi điểm nhận học liệu/voucher.
- **Chế độ Học Ngoại tuyến trên Mobile (`FR-MOB`):** Tải mã hóa Video HLS / PDF về thiết bị di động cho công nhân khu vực hầm lò/công trường sóng yếu, đồng bộ tiến độ tự động khi có mạng.
- **Nhắc hạn tái sát hạch ATLĐ & AI Trợ giảng:** Cronjob quét chứng chỉ an toàn sắp hết hạn trước 30/60 ngày để gợi ý danh sách tái đào tạo; tích hợp RAG Chatbot hỏi đáp quy chuẩn an toàn mỏ & hỗ trợ giảng viên sinh câu hỏi trắc nghiệm từ PDF giáo trình.

---

## 3. Chiến lược Kiểm thử & Nghiệm thu Chất lượng (QA Strategy)

| Cấp độ kiểm thử | Công cụ đề xuất | Chỉ tiêu nghiệm thu bắt buộc |
| :--- | :--- | :--- |
| **Unit & Domain Logic** | `Vitest` / `Jest` | Độ phủ `>= 85%` trên các hàm tính điểm thi (chấm từng phần), xét hoàn thành theo trọng số và lọc Data Scope `A/T/O/S`. |
| **API & RBAC Security Test** | `Supertest` | Bộ test tự động ma trận `5 vai trò × 12 nhóm quyền`: đảm bảo 100% truy cập vượt phạm vi đơn vị bị chặn `403`. |
| **End-to-End (E2E) UI** | `Playwright` | Tự động hóa kịch bản trọn luồng: *CBQL mở lớp → HV đăng ký → CBQL duyệt → HV học bài & làm bài thi → CBQL xét hoàn thành → HV tải chứng chỉ PDF*. |
| **Kiểm thử chịu tải (Load Test)** | `k6` | `1.000` Virtual Users vào phòng thi cùng lúc, gửi đáp án mỗi 15 giây trong 45 phút: tỷ lệ lỗi `0%`, `p95 < 300ms`, không mất bất kỳ đáp án nào. |
| **Đánh giá ATTT Cấp độ 2** | `OWASP ZAP`, `Semgrep`, Kiểm định độc lập | `0` lỗ hổng mức Critical/High; Audit Log ghi nhận đầy đủ và không thể xóa sửa từ tầng ứng dụng. |

---

## 4. Quản trị Rủi ro Trọng yếu & Phương án Giảm thiểu

| Rủi ro | Mức độ | Phương án phòng ngừa & xử lý |
| :--- | :---: | :--- |
| **Chậm kết nối trực tiếp vào AD-Domain / HR-TKV do quy trình an ninh mạng Tập đoàn** | Cao | Thiết kế `AuthProvider` và `HrSyncAdapter` theo chuẩn Plug-in: chạy trước bằng chế độ Import Excel chuẩn hóa + Local Auth/MFA hoặc Mock LDAP trên Staging, cắm cấu hình AD thật ngay khi thông tuyến VPN. |
| **Mất kết nối mạng 4G đột ngột khi công nhân đang làm bài thi cuối khóa** | Cao | Lưu nháp đáp án kép tại `IndexedDB` trên trình duyệt/điện thoại + cơ chế đồng bộ bù hàng loạt; đồng hồ tính giờ đặt ở Server và BullMQ tự động thu những câu đã lưu trên Redis khi hết giờ. |
| **Gói học liệu SCORM cũ của bên thứ ba chứa mã JS không chuẩn hoặc lỗi hiển thị trên Mobile** | Trung bình | Cô lập SCORM trong `<iframe sandbox>` trên Subdomain riêng; khuyến nghị biên tập các học liệu dành cho Mobile ở định dạng Video HLS + PDF + Native Quiz. |
| **Mạng nội bộ đơn vị chặn toàn bộ truy cập ra Internet công cộng** | Cao | Cấm sử dụng CDN ngoài (Google Fonts, cdnjs, jsdelivr, ảnh ngoại); đóng gói 100% font, icon, JS/CSS và lưu trữ MinIO ngay trong mạng nội bộ. |

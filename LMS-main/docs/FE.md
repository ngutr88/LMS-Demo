# Tài liệu Kiến trúc Frontend Web & Mobile App (FE Architecture)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Phiên bản:** 1.0
- **Tham chiếu:** `docs/PRD.md`, `AGENT.md`, `docs/CODEBASE_AUDIT.md`, `docs/BE.md`
- **Phạm vi:** Ứng dụng Web đa vai trò (39 màn hình nghiệp vụ) và Ứng dụng Di động Học viên iOS/Android (15 màn hình nghiệp vụ).

---

## 1. Chiến lược Kiến trúc & Chia sẻ Mã nguồn (Monorepo)

Để đồng bộ tuyệt đối kiểu dữ liệu, logic kiểm tra form, định dạng tiếng Việt và API client giữa Web, Mobile và Backend, hệ thống sử dụng kiến trúc **TypeScript Monorepo** (`pnpm workspaces` + `Turborepo`):

```text
lms-vbs/
├── apps/
│   ├── api/                      # NestJS Backend & BullMQ Workers (xem BE.md)
│   ├── web/                      # Next.js Web Application (4 không gian vai trò)
│   └── mobile/                   # Expo / React Native App (tương ứng mobile/lms-native)
├── packages/
│   ├── shared-types/             # DTOs, Enums, RBAC Permission Codes, Zod Schemas
│   ├── api-client/               # Typed HTTP Client + TanStack Query Hooks dùng chung Web & Mobile
│   └── design-tokens/            # Hệ màu thương hiệu VBS, spacing, typography chuẩn hóa từ main.css
├── webapp/                       # [Giữ lại ở Phase 0] Bộ UI Prototype Web đối chiếu trực quan
└── mobile/                       # [Giữ lại ở Phase 0] Bộ UI Prototype & Mockups Mobile
```

---

## 2. Kiến trúc Ứng dụng Web (`apps/web`)

### 2.1. Công nghệ chủ đạo (Web Tech Stack)
- **Framework:** **Next.js (App Router) + React + TypeScript** — hỗ trợ tốt cả SSR và CSR dashboard, phân tách bundle tự động theo từng nhóm vai trò.
- **Styling & Design System:** **Tailwind CSS** kết hợp trực tiếp bộ biến **CSS Variables** kế thừa nguyên bản từ `webapp/css/main.css` (`--brand: #1c498c`, `--accent: #D99A2B`, `--bg: #F4F6FB`, `--surface: #FFFFFF`) cùng bộ thành phần cơ sở (Radix UI / shadcn-style primitives).
- **Quản lý trạng thái:**
  - *Server State:* **TanStack Query v5** (caching, phân trang, optimistic updates, tự động retry).
  - *Client State:* **Zustand** (trạng thái giao diện, vai trò đang chọn trên Role Switcher, tiến độ phòng thi kết hợp `IndexedDB`).
- **Biểu mẫu & Kiểm dữ liệu:** **React Hook Form + Zod** (dùng chung schema tiếng Việt với Backend).
- **Trình phát & Trực quan hóa:** **HLS.js** (phát video bài giảng adaptive bitrate), **Chart.js / Recharts** (biểu đồ báo cáo quản trị & KPI Lãnh đạo), **TipTap** (soạn thảo Rich Text cho bài tự luận & đề bài).
- **Tự chủ tài nguyên Offline/Intranet:** Đóng gói cục bộ font `Be Vietnam Pro` (`next/font/local`), bộ icon SVG/Lucide và thư viện biểu đồ ngay trong bundle — **không gọi bất kỳ CDN công cộng nào** để vận hành 100% trong mạng nội bộ TKV cách ly Internet.

### 2.2. Hệ thống Design Tokens Chuẩn hóa từ Prototype
Kế thừa trực tiếp từ `webapp/css/main.css`:

```css
:root {
  --brand: #1c498c;       --brand-700: #163A70;   --brand-050: #E9EFF8;
  --accent: #D99A2B;      --accent-050: #FBF3E3;
  --bg: #F4F6FB;          --surface: #FFFFFF;     --surface-2: #FAFBFD;
  --text: #1A2233;        --muted: #5A6579;       --faint: #8A94A6;
  --border: #E4E9F2;      --border-strong: #CDD5E4;
  --success: #1F9D57;     --warning: #E0A030;     --danger: #D64545;     --info: #2563B0;
  --side-w: 248px;        --top-h: 62px;          --radius: 12px;
}
```

### 2.3. Ánh xạ 39 Màn hình Prototype sang Cấu trúc Route Next.js

Giải quyết triệt để vấn đề lặp ~145 dòng HTML khung ở 39 file Prototype: Toàn bộ Topbar, Sidebar, Role Switcher và Notification Bell chỉ định nghĩa **duy nhất 1 lần** tại `AppShellLayout`.

| Phân hệ | Route chuẩn (`apps/web/src/app/...`) | Màn hình Prototype nguồn | Phân quyền truy cập |
| :--- | :--- | :--- | :--- |
| **Xác thực** | `/login`, `/login/mfa` | `#loginScreen` (`index.html`) | Public (SSO AD-Domain & Local + MFA) |
| **Học viên** `(learner)` | `/learner/dashboard` | `index.html` (`hv-dash`) | `HV` (Scope `S`) |
| | `/learner/courses` | `html/hv/khoa-hoc-cua-toi.html` | `HV` |
| | `/learner/courses/[courseId]` | `html/hv/chi-tiet-khoa-hoc.html` | `HV` |
| | `/learner/classes/[classId]/learn/[lessonId]` | `html/hv/hoc-bai-giang.html` | `HV` (đã ghi danh `ACTIVE`) |
| | `/learner/classes/[classId]/assignments/[id]` | `html/hv/bai-tu-luan.html` | `HV` |
| | `/learner/schedule` | `html/hv/lich-hoc-thi.html` | `HV` |
| | `/learner/exams/[sessionId]/room` | `html/hv/lam-bai-thi.html` | `HV` (Focus Layout ẩn Sidebar) |
| | `/learner/exams/attempts/[attemptId]/result` | `html/hv/ket-qua-thi.html` | `HV` |
| | `/learner/discussions` | `html/hv/thao-luan.html` | `HV` |
| | `/learner/surveys/[surveyId]` | `html/hv/khao-sat.html` | `HV` |
| | `/learner/certificates` | `html/hv/chung-chi-hoc-vien.html` | `HV` |
| | `/learner/leaderboard` | `html/hv/xep-hang.html` | `HV` (Phase 3 - P2) |
| | `/notifications` | `html/hv/thong-bao.html` | Mọi vai trò đã đăng nhập |
| | `/profile` | `html/hv/thong-tin-ca-nhan.html` | Mọi vai trò (khóa trường HR-TKV) |
| **Nghiệp vụ ĐT** `(training-ops)` | `/ops/dashboard` | `html/gv/dashboard-giang-vien.html` | `GV`, `CBQL` (`O` / `T`) |
| | `/ops/classes` & `/ops/classes/new` | `quan-ly-lop-hoc.html`, `them-lop-hoc.html` | `GV` (`O`), `CBQL` (`T`) |
| | `/ops/materials` | `html/gv/quan-ly-hoc-lieu.html` | `GV`, `CBQL` |
| | `/ops/question-bank` | `html/gv/ngan-hang-de-thi.html` | `GV`, `CBQL` |
| | `/ops/exam-sessions` | `html/gv/ca-thi.html` | `GV`, `CBQL` |
| | `/ops/exam-sessions/[id]/proctoring` | `html/gv/giam-sat-thi.html` | `GV`, `CBQL` (WebSocket Live) |
| | `/ops/classes/[id]/attendance-grading` | `html/gv/diem-danh-cham-diem.html` | `GV`, `CBQL` |
| | `/ops/completion-reviews` | `html/gv/xet-hoan-thanh.html` | Chỉ **`CBQL`**, `AD` |
| | `/ops/certificates` | `html/gv/quan-ly-chung-chi.html` | Chỉ **`CBQL`**, `AD` |
| | `/ops/annual-plans` | `html/gv/ke-hoach-dao-tao.html` | Chỉ **`CBQL`**, `LD`, `AD` |
| | `/ops/need-surveys` | `html/gv/khao-sat-nhu-cau.html` | Chỉ **`CBQL`**, `AD` |
| | `/ops/costs` | `html/gv/chi-phi-dao-tao.html` | Chỉ **`CBQL`**, `AD` |
| | `/ops/instructors` | `html/gv/quan-ly-giang-vien.html` | Chỉ **`CBQL`**, `AD` |
| | `/ops/competencies` | `html/gv/khung-nang-luc.html` | Chỉ **`CBQL`**, `AD` |
| | `/ops/programs` | `html/gv/chu-de-chuong-trinh.html` | Chỉ **`CBQL`**, `AD` |
| **Quản trị HT** `(admin)` | `/admin/users` | `html/ad/quan-ly-nguoi-dung.html` | `AD` (`A`) |
| | `/admin/rbac` | `html/ad/phan-quyen.html` | `AD` (`A`) |
| | `/admin/catalogs` | `html/ad/danh-muc-he-thong.html` | `AD` (`A`) |
| | `/admin/settings` | `html/ad/thiet-lap-he-thong.html` | `AD` (`A`) |
| | `/admin/audit-logs` | `html/ad/nhat-ky-he-thong.html` | `AD` (`A`) |
| | `/admin/reports` | `html/ad/bao-cao.html` | `AD`, `CBQL` (`A` / `T`) |
| **Lãnh đạo** `(executive)` | `/executive/dashboard` | `html/ld/dashboard-lanh-dao.html` | `LD` (`T` / `A`) |
| | `/executive/kpis` | `html/ld/bao-cao-kpi.html` | `LD` (`T` / `A`) |
| | `/executive/unit-comparison` | `html/ld/bao-cao-don-vi.html` | `LD` (`T` / `A`) |

> **Lưu ý phân tách `GV` và `CBQL` trên Sidebar:** Không gian `(training-ops)` dùng chung layout nhưng nhóm menu **Kế hoạch**, **Chi phí**, **Xét hoàn thành**, **Quản lý chứng chỉ**, **Khung năng lực** được bọc trong `<PermissionGate permission="PLAN_VIEW">` để chỉ hiển thị cho `CBQL` (ẩn với `GV` thuần túy). Tương tự, thanh `#roleSwitch` trên Topbar chỉ hiển thị các vai trò mà tài khoản đăng nhập thực sự sở hữu.

---

### 2.4. Thiết kế Chi tiết các Component Nghiệp vụ Phức tạp

#### 1. Trình Học Bài giảng (`CoursePlayer`: Video HLS chống tua + SCORM Runtime)
- **HLS Anti-Skip Player:**
  - Lưu mốc xa nhất học viên từng xem (`maxWatchedSecond`). Khi khóa học bật `prevent_fast_forward = true`, sự kiện `seeking` trên thẻ `<video>` sẽ tự động kéo `currentTime` về `maxWatchedSecond` nếu học viên cố tua vượt quá phần đã học (vẫn cho phép tua ngược lại để ôn bài).
  - Gửi heartbeat mỗi `10 giây` (và khi `pause` / `ended`) lên `POST /api/v1/learning/progress/heartbeat`.
- **SCORM 1.2 & 2004 Bridge:**
  - Khi học liệu có kiểu `SCORM_12` hoặc `SCORM_2004`, trang học gắn đối tượng `window.API` (chuẩn 1.2) và `window.API_1484_11` (chuẩn 2004) ở cửa sổ cha trước khi nạp gói bài giảng vào `<iframe sandbox="allow-scripts allow-same-origin">`.
  - Gom các lệnh `LMSSetValue` / `SetValue` vào bộ đệm bộ nhớ và đẩy về Server khi gói SCORM gọi `LMSCommit` hoặc định kỳ mỗi `15 giây`.

#### 2. Phòng Thi Chống Mất Kết nối & Giám sát Quy chế (`ExamRoom`)
- **Đồng bộ đồng hồ chuẩn từ Server:** Khi tải đề, Client tính `clockOffset = serverNow - Date.now()` để đồng hồ đếm ngược hoàn toàn độc lập với đồng hồ hệ thống trên máy thí sinh.
- **Cơ chế Offline-Resilient Answer Queue:**
  - Khi thí sinh chọn đáp án, UI cập nhật tức thời (`0ms`), đồng thời ghi vào `IndexedDB` cục bộ và gọi `PUT /api/v1/exams/attempts/:id/answers`.
  - Nếu rớt mạng, thanh trạng thái hiện cảnh báo *"Đang mất kết nối mạng — Đáp án vẫn được lưu an toàn trên máy (3 câu chờ đồng bộ)"* và tự động đẩy bù lên Server ngay khi có sự kiện `window.ononline`, tuyệt đối không làm gián đoạn quá trình làm bài.
- **Hook Giám sát Thi (`useExamProctoring`):**
  - Lắng nghe `document.visibilitychange`, `window.blur`, `fullscreenchange` và ngăn thao tác copy/contextmenu trên đề thi.
  - Gửi sự kiện tức thời qua WebSocket tới giám thị, hiển thị hộp thoại cảnh báo rõ số lần vi phạm (`1/3`, `2/3`), và tự động khóa giao diện sang màn hình *"Bài thi đã bị đình chỉ"* khi nhận lệnh `attempt:suspended` từ Server.

---

## 3. Kiến trúc Ứng dụng Di động (`apps/mobile` / `mobile/lms-native`)

### 3.1. Công nghệ chủ đạo (Mobile Tech Stack)
- **Framework:** **React Native + Expo (Managed Workflow với Development Builds) + Expo Router + TypeScript**.
- **Lưu trữ cục bộ & Offline:** **MMKV** (token/settings tốc độ cao), **Expo SecureStore** (lưu Refresh Token mã hóa phần cứng Keychain/Keystore), **Expo SQLite + Expo FileSystem** (lưu đề cương, PDF và bài giảng tải về học ngoại tuyến tại khu vực mỏ sóng yếu).
- **Tương tác phần cứng:**
  - **Expo Notifications** (FCM/APNs Push nhắc lịch thi, duyệt đăng ký lớp, phản hồi thảo luận).
  - **Expo Camera** (Học viên quét **Mã QR điểm danh** tại phòng học Offline/Blended).
  - **Expo DocumentPicker / ImagePicker** (đính kèm file/ảnh chụp bài làm nộp bài tập trên điện thoại).

### 3.2. Cấu trúc Điều hướng & Ánh xạ Đầy đủ 15 Mockup Mobile

Khớp 100% với 5 tab điều hướng tại `mobile/app.js` và 15 file thiết kế trong `mobile/mockup/`:

```text
apps/mobile/src/app/
├── (auth)/
│   ├── login.tsx                         # Đăng nhập SSO WebView/ASWebAuthenticationSession & Local
│   └── mfa.tsx                           # Xác thực OTP 6 số
├── (tabs)/                               # Bottom Navigation 5 phân mục cố định
│   ├── home.tsx                          # Tab 1: Trang chủ Học viên (Tiếp tục học, nhắc lịch thi, XP)
│   ├── courses/
│   │   └── index.tsx                     # Tab 2: Danh sách & Lọc khóa học [KhoaHoc.png]
│   ├── schedule/
│   │   └── index.tsx                     # Tab 3: Lịch học & thi trên di động [LichHoc.png]
│   ├── discussions/
│   │   └── index.tsx                     # Tab 4: Danh sách thảo luận lớp học [ThaoLuan.png]
│   └── profile/
│       └── index.tsx                     # Tab 5: Cá nhân, Chứng chỉ, Quét QR điểm danh, Tải offline
├── courses/[id]/
│   ├── index.tsx                         # Chi tiết khóa học & cây chương bài [KhoaHoc_ChiTietKhoaHoc.png]
│   └── material/[materialId].tsx         # Xem Video HLS / PDF / Slide [XemTaiLieu.png]
├── schedule/[eventId].tsx                # Chi tiết buổi học / ca thi [LichHoc_ChiTietLich.png]
├── assignments/[id]/
│   ├── index.tsx                         # Chi tiết & nộp bài tập [BaiTap_ChiTietBaiTap.png]
│   └── result.tsx                        # Kết quả & nhận xét bài tập [BaiTap_KetQuaBaiTap.png]
├── exams/[sessionId]/
│   ├── index.tsx                         # Thông tin trước giờ vào thi [BaiThi_ChiTietBaiThi.png]
│   ├── room.tsx                          # Làm bài thi cảm ứng [BaiThi_ChiTietBaiThi_LamBai.png]
│   └── result.tsx                        # Kết quả bài thi chi tiết [Bai Thi_KetQuaBaiThi.png]
└── discussions/
    ├── new.tsx                           # Tạo câu hỏi thảo luận mới [ThaoLuan_TaoCauHoi.png]
    └── [threadId].tsx                    # Chi tiết chủ đề & trả lời [ThaoLuan_ChiTietThaoLuan.png]
```

### 3.3. Tiêu chuẩn UX & Trợ năng (Accessibility) trên Thiết bị Di động
- Vùng chạm tối thiểu đạt **`44×44pt`** (iOS) / **`48×48dp`** (Android) cho toàn bộ nút điều hướng câu hỏi thi, nút đóng/mở chương và bộ lọc trạng thái.
- Xử lý chuẩn `SafeAreaView` (tai thỏ, Dynamic Island, thanh cử chỉ đáy) và `KeyboardAvoidingView` khi gõ bài tự luận hoặc bình luận thảo luận.
- Hiển thị Skeleton Loading mượt mà và Banner trạng thái mạng (*Offline Mode*) khi công nhân di chuyển vào vùng mất sóng 4G, cho phép mở trực tiếp các tài liệu PDF/Video đã tải sẵn trong máy.

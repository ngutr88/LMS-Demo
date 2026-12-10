# Tài liệu Kiến trúc & Thiết kế Backend (BE Architecture)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Phiên bản:** 1.0
- **Tham chiếu nghiệp vụ:** `docs/PRD.md`, `AGENT.md`
- **Mục tiêu thiết kế:** Đáp ứng quy mô `5.000–15.000+` người dùng toàn Tập đoàn TKV, chịu tải `500–1.000` thí sinh thi đồng thời, vận hành tốt trên hạ tầng On-Premise hoặc Private Cloud trong nước đạt chuẩn **An toàn thông tin Cấp độ 2**.

---

## 1. Lựa chọn Công nghệ Backend (Tech Stack)

Kiến trúc đề xuất theo mô hình **Modular Monolith kết hợp Background Worker tách rời** — vừa đơn giản hóa triển khai/bảo trì cho đội CNTT nội bộ VBS–TKV (không phát sinh độ phức tạp vận hành Microservices quá sớm), vừa đảm bảo tách biệt tải nặng (chuyển mã Video, trộn/thu bài thi, xuất báo cáo/chứng chỉ PDF).

| Thành phần | Công nghệ đề xuất | Lý do lựa chọn cho bài toán VBS — TKV |
| :--- | :--- | :--- |
| **Runtime & Framework** | **Node.js 22 LTS + NestJS (TypeScript)** | Kiến trúc Module/DI chặt chẽ, dùng chung 100% TypeScript types & Zod schema với Web (Next.js) và Mobile (React Native); hỗ trợ tốt cả REST API và WebSocket (Proctoring). *(Ghi chú: Có thể ánh xạ 1-1 sang .NET 8 Web API nếu TKV yêu cầu chuẩn Microsoft stack).* |
| **Cơ sở dữ liệu chính** | **PostgreSQL 16+** (kèm Prisma hoặc TypeORM) | Mạnh về truy vấn cây tổ chức đệ quy (`ltree` / Materialized Path), JSONB linh hoạt cho cấu trúc câu hỏi 5 dạng & dữ liệu SCORM CMI, hỗ trợ Table Partitioning cho Audit Log. |
| **In-Memory Cache & State** | **Redis 7+** | Lưu phiên đăng nhập/Refresh Token blacklist, bộ đệm lưu đáp án thi thời gian thực (`< 50ms`), Rate Limiting chống brute-force và Redis Adapter cho WebSocket đa tiến trình. |
| **Hàng đợi tác vụ nền** | **BullMQ** (trên nền Redis) | Xử lý bất đồng bộ: chuyển mã Video HLS, giải nén SCORM, tự động thu bài khi hết giờ ca thi, render PDF chứng chỉ hàng loạt, đồng bộ HR-TKV, gửi Email/Push Notification. |
| **Lưu trữ tệp & Học liệu** | **MinIO** (S3-Compatible Object Storage) | Triển khai hoàn toàn On-Premise trong Data Center TKV (không phụ thuộc Cloud nước ngoài), hỗ trợ Presigned URL ngắn hạn cho Video HLS, gói SCORM, PDF giáo trình và file bài tự luận. |
| **Xử lý đa phương tiện & PDF** | **FFmpeg** + **Playwright/PDFKit** | FFmpeg băm nhỏ video bài giảng sang chuẩn HLS (`.m3u8` + `.ts`) chống tải lậu/học mượt qua 4G; render mẫu chứng chỉ động của VBS ra PDF sắc nét kèm mã QR. |
| **Reverse Proxy & Gateway** | **Nginx** (hoặc Kong / APISIX) | Kết thúc TLS 1.2/1.3, nén Brotli/Gzip, giới hạn kích thước upload (`20MB` cho bài nộp, `2GB` cho video giảng viên), bảo vệ lớp ngoài cùng kết hợp WAF. |

---

## 2. Sơ đồ Kiến trúc Tổng thể Hệ thống

```mermaid
flowchart TB
    subgraph Clients["Tầng Giao diện Người dùng"]
        WEB["Web App (Next.js / React)<br/>4 Không gian: HV, GV/CBQL, AD, LD"]
        MOB["LMS Mobile (Expo / React Native)<br/>iOS & Android cho Học viên"]
    end

    subgraph External["Hệ thống Nội bộ TKV"]
        AD["Active Directory / LDAP / OIDC<br/>(AD-Domain TKV)"]
        HR["Hệ thống Nhân sự HR-TKV<br/>(Cây đơn vị, Chức danh, Hồ sơ)"]
        SMTP["Mail Server VBS / SMS-OTP<br/>& FCM/APNs Push"]
    end

    subgraph Edge["Vùng DMZ"]
        NGINX["Nginx Reverse Proxy + WAF<br/>(TLS 1.2/1.3, Rate Limit)"]
    end

    subgraph AppZone["Vùng Ứng dụng (Application Zone)"]
        API["NestJS Core API Server<br/>(REST v1 + WebSocket Proctoring)"]
        WORKER["NestJS Background Workers<br/>(FFmpeg HLS, SCORM, Auto-Submit, PDF Cert)"]
    end

    subgraph DataZone["Vùng Dữ liệu Nội bộ (Data Zone)"]
        PG[("PostgreSQL 16<br/>Primary + Read Replica")]
        REDIS[("Redis 7<br/>Cache, Queue, Exam Buffer")]
        MINIO[("MinIO Object Storage<br/>SCORM, Video HLS, PDF, Submissions")]
    end

    WEB & MOB -->|HTTPS / WSS| NGINX
    NGINX --> API
    API <--> AD
    WORKER <--> HR
    WORKER --> SMTP
    API <--> PG
    API <--> REDIS
    API <--> MINIO
    WORKER <--> PG
    WORKER <--> REDIS
    WORKER <--> MINIO
```

---

## 3. Phân rã Module Nghiệp vụ (Bounded Modules)

Mã nguồn Backend (`apps/api/src/modules/`) được chia thành **8 module độc lập**, giao tiếp qua Service Interface và Domain Events:

```text
apps/api/src/
├── common/                   # Guards (Auth, RBAC, DataScope), Interceptors (AuditLog, Transform), Filters
├── modules/
│   ├── auth/                 # FR-ADM-01: AD-SSO (LDAP/OIDC), Local Login, TOTP/OTP MFA, Session/Lockout
│   ├── iam-org/              # FR-ADM-02..05: Users, HR-TKV Sync, Cây đơn vị (42+ công ty), Chức danh, RBAC, Config
│   ├── planning/             # FR-PLN-01..06: Chương trình/Chủ đề, Khung năng lực, Khảo sát nhu cầu, KH năm, Chi phí, Giảng viên
│   ├── content/              # FR-CLS-01: Thư viện học liệu, Upload MinIO, Video HLS pipeline, SCORM parser & runtime
│   ├── classes/              # FR-CLS-02..04: Quản lý lớp (Online/Offline/Blended), Tiên quyết, Waitlist, Duyệt ĐK, Điểm danh QR
│   ├── learning/             # FR-LRN-01..07: Tiến độ bài học, Chống tua video, Bài tự luận (auto-save), Thảo luận, Khảo sát, XP/Rank
│   ├── exam/                 # FR-EXM-01..06: Ngân hàng 5 loại câu hỏi, Sinh đề, Ca thi, Phòng thi, WebSocket Proctoring, Xét HT, Chứng chỉ
│   └── reporting-audit/      # FR-RPT-01..03 & FR-ADM-06: Dashboard Lãnh đạo, KPI/ROI, Báo cáo đơn vị, Xuất Excel/PDF, Audit Log
└── workers/                  # Tiến trình xử lý hàng đợi BullMQ tách rời khỏi HTTP Server
```

---

## 4. Thiết kế Kỹ thuật các Cơ chế Trọng yếu

### 4.1. Cơ chế Xác thực Kép (`AD-Domain SSO` + `Local Account kèm MFA`)

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant FE as Web / Mobile
    participant API as Auth Module
    participant AD as TKV AD-Domain (LDAP/OIDC)
    participant DB as PostgreSQL & Redis

    alt Đăng nhập mạng nội bộ (AD-Domain SSO)
        U->>FE: Chọn "Đăng nhập AD-Domain (SSO)"
        FE->>API: Bắt đầu luồng OIDC / LDAP Bind
        API->>AD: Xác thực thông tin miền TKV
        AD-->>API: Trả về định danh + Mã NV + Đơn vị
        API->>DB: Đồng bộ/kiểm tra trạng thái User (Active) & ghi Audit Log
        API-->>FE: Cấp Access Token (15p) + HttpOnly Refresh Token
    else Tài khoản cục bộ (Ngoài AD — Đối tác / Thỉnh giảng)
        U->>FE: Nhập Email/Username + Mật khẩu
        FE->>API: POST /api/v1/auth/login
        API->>DB: Kiểm tra bộ đếm sai mật khẩu (Lockout sau 5 lần sai / 15 phút)
        API-->>FE: Yêu cầu bước 2 (mfa_required = true, temp_token)
        U->>FE: Nhập mã OTP 6 số (Authenticator TOTP / Email OTP)
        FE->>API: POST /api/v1/auth/mfa/verify
        API->>DB: Xác thực OTP, lưu phiên & ghi Audit Log
        API-->>FE: Cấp Access Token + Refresh Token
    end
```

### 4.2. Thực thi RBAC & Phạm vi Dữ liệu Đa cấp (`A / T / O / S`) chống IDOR
Để xử lý cây tổ chức Tập đoàn → Trường/Công ty thành viên (Than Hà Lầm, Than Núi Béo...) → Phòng ban/Công trường với tốc độ cao:
1. Mỗi bản ghi trong bảng `organizations` lưu cột **`materialized_path`** (ví dụ: `/TKV/`, `/TKV/VBS/`, `/TKV/HL/KT1/`).
2. Khi người dùng đăng nhập, `DataScopeGuard` nạp quyền của vai trò đối với `permission_code` hiện tại (ví dụ: `CLASS_VIEW`, `REPORT_VIEW`, `CERT_ISSUE`) và trả về `ScopeContext` gắn vào `req.scope`:
   - **`A` (All):** Không giới hạn `org_id`.
   - **`T` (Tree):** Tự động gắn điều kiện truy vấn `target_org.materialized_path LIKE CONCAT(user_org.materialized_path, '%')`.
   - **`O` (Own):** Giới hạn `target_org_id = user.org_id` (hoặc với Giảng viên là `class.instructor_id = user.id`).
   - **`S` (Self):** Giới hạn `learner_id = user.id`.
   - **`—` (None):** Trả mã lỗi `403 Forbidden` ngay tại Guard và ghi cảnh báo vào Audit Log.

### 4.3. Kiến trúc Phòng thi Chịu tải Cao & Giám sát Trực tuyến (`500–1.000` thí sinh đồng thời)
Để đảm bảo thời gian lưu đáp án `< 300ms` (p95) và **tuyệt đối không mất bài thi** khi mạng mỏ/4G chập chờn:
1. **Bắt đầu làm bài (`POST /exams/sessions/:id/start`):**
   - Kiểm tra thí sinh thuộc danh sách ca thi, ca thi đang mở, chưa bị đình chỉ.
   - Sinh bản ghi `exam_attempts` với `expires_at = MIN(now + duration, session.end_time)`, lưu cố định thứ tự câu hỏi & phương án đã xáo trộn vào đề thi của lượt làm bài (không lộ trường `is_correct` xuống Client!).
   - Khởi tạo **Delayed Job trong BullMQ** hẹn giờ đúng thời điểm `expires_at` để tự động thu và chấm bài nếu thí sinh chưa bấm nộp.
2. **Lưu đáp án tức thời (`PUT /exams/attempts/:attemptId/answers`):**
   - Ghi nguyên tử vào **Redis Hash** `exam:attempt:{attemptId}:answers` (`O(1)`, tốn `< 5ms`), đồng thời đẩy sự kiện vào luồng **Write-Behind Worker** để gom nhóm (`batch upsert`) xuống bảng `exam_answers` trong PostgreSQL mỗi 3–5 giây.
   - Hỗ trợ nhận mảng nhiều câu trả lời trong 1 request để khi máy thí sinh vừa có mạng trở lại có thể đồng bộ bù toàn bộ đáp án đã chọn lúc mất mạng.
3. **Giám sát thi thời gian thực (`WebSocket /ws/proctoring`):**
   - Client thí sinh gửi heartbeat mỗi `10s` và gửi tức thời sự kiện khi trình duyệt kích hoạt `visibilitychange`, `window.blur`, thoát `Fullscreen` hoặc mở nhiều tab.
   - Server tăng bộ đếm `violation_count` trên `exam_attempts`, ghi vào `proctor_events` và đẩy sự kiện thời gian thực tới màn hình **Giám sát thi (`gv-proctor`)** của giám thị.
   - Nếu `violation_count >= session.max_violations` (hoặc giám thị bấm **Đình chỉ**), Server chuyển trạng thái `SUSPENDED`, khóa quyền gửi đáp án mới và phát sự kiện `attempt:suspended` khóa màn hình làm bài của thí sinh ngay lập tức.

### 4.4. Xử lý Học liệu Video HLS (Chống tua nhanh) & Gói SCORM
1. **Video HLS & Kiểm soát tiến độ thực (`FR-LRN-03`):**
   - Khi giảng viên tải video gốc lên MinIO, Worker `video-transcoder` dùng FFmpeg chuyển sang HLS đa chất lượng (`360p`, `720p`) để học mượt trên mạng di động.
   - Đối với khóa học đánh dấu `prevent_fast_forward = true` (các khóa *An toàn lao động bắt buộc*), Client gửi heartbeat vị trí xem mỗi `10s`; Backend hợp nhất các đoạn thời gian thực xem (`watched_intervals`, ví dụ `[[0, 180], [180, 320]]`) và kiểm tra tốc độ phát tối đa (`<= 1.25x` hoặc `1.0x`), chỉ đánh dấu `100%` khi tổng độ dài các khoảng đã xem đạt ngưỡng cấu hình (ví dụ `>= 95%` thời lượng video).
2. **SCORM 1.2 / 2004 Runtime Engine (`FR-CLS-01`):**
   - Khi upload gói `.zip` SCORM, Backend kiểm tra bảo mật (chống Zip Slip, quét file thực thi độc hại, chỉ cho phép tài nguyên tĩnh HTML/JS/CSS/Media/XML), đọc `imsmanifest.xml` để lấy `launch_url` và đẩy lên bucket riêng trên MinIO.
   - Cung cấp API lưu/đọc đối tượng CMI (`LMSInitialize`, `LMSGetValue`, `LMSSetValue`, `LMSCommit`, `LMSFinish`) vào bảng `scorm_attempts` để học viên tắt máy mở lại vẫn học tiếp đúng slide đang dở (`cmi.core.lesson_location` / `cmi.suspend_data`).

### 4.5. Tự động Xét Hoàn thành & Cấp Chứng chỉ Điện tử (`FR-EXM-06`)
1. **Công thức xét hoàn thành tự động:**
   - Dựa trên cấu hình lớp học `completion_criteria` (ví dụ: `content_min_pct = 100`, `attendance_min_pct = 80`, `exam_min_score = 7.0`, hoặc tính điểm tổng kết theo trọng số `40% nội dung + 20% điểm danh + 40% thi cuối khóa`).
   - Hệ thống tự động chạy job tính toán và gán trạng thái đề xuất: `PROPOSED_PASS` (*Đạt*), `PROPOSED_FAIL` (*Chưa đạt*), hoặc `NEEDS_REVIEW` (*Xem xét* — ví dụ học đủ 100% nhưng điểm thi sát ngưỡng hoặc vắng có phép).
2. **Phê duyệt & Phát hành chứng chỉ:**
   - Sau khi `CBQL` bấm **Phê duyệt kết quả**, hệ thống sinh mã chứng chỉ duy nhất theo chuẩn `VBS-{YYYY}-{SEQUENCE}` (ví dụ: `VBS-2026-0912`), tính ngày hết hạn `expires_at = issued_at + validity_months` (ví dụ 24 tháng).
   - Worker sinh file PDF từ mẫu chứng chỉ động, nhúng mã QR trỏ về trang tra cứu xác thực chứng chỉ nội bộ/công khai của VBS, lưu lên MinIO (sẵn sàng cắm thêm adapter ký số PKCS#11/HSM của Trường VBS) và gửi thông báo cho học viên.

### 4.6. Nhật ký Hệ thống Bất biến (`Immutable Audit Log`)
- Sử dụng `AuditLogInterceptor` gắn với decorator `@Auditable({ category, action, entityType })` trên tất cả các Controller ghi dữ liệu và Auth events.
- Tài khoản kết nối CSDL của ứng dụng (`lms_app_user`) chỉ được cấp quyền `INSERT, SELECT` trên bảng `audit_logs` (thu hồi hoàn toàn quyền `UPDATE, DELETE, TRUNCATE` ở tầng PostgreSQL Role) để đáp ứng yêu cầu kiểm toán **ATTT Cấp độ 2**.

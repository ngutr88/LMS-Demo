# Biên bản & Hồ sơ Thống nhất Tích hợp Kỹ thuật (`P0.4`)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Mã tài liệu:** `VBS-LMS-P0.4-SIGNOFF`
- **Phiên bản:** `1.0` (Chốt kết thúc Phase 0 — Sẵn sàng khởi tạo Phase 1 MVP)
- **Ngày ban hành:** `10/12/2026`
- **Đơn vị phối hợp:** Phòng Đào tạo & Bộ phận CNTT Trường Quản trị Kinh doanh Vinacomin (VBS) · Ban CNTT Tập đoàn TKV · Đội Phát triển Dự án E-Learning VBS
- **Tài liệu tham chiếu:** [`PRD.md`](./PRD.md) (§5, §7, §9), [`BE.md`](./BE.md), [`SECURITY_DEPLOYMENT.md`](./SECURITY_DEPLOYMENT.md), [`PLAN.md`](./PLAN.md) (§2.1 `P0.4`).

---

## 1. Mục đích Tài liệu

Tài liệu này ghi nhận phương án kỹ thuật thống nhất cho hạng mục **`P0.4 — Chốt tích hợp kỹ thuật với CNTT VBS/TKV`**, giải quyết dứt điểm **5 điểm mở tại Mục 9 `docs/PRD.md`**, đồng thời quy định kiến trúc **Plug-in Adapter dự phòng** và **Bảng thông số cấu hình môi trường Staging / Production** làm cơ sở triển khai ngay **Phase 1 (MVP Core LMS & Khảo thí)** không bị nghẽn tiến độ phụ thuộc bên ngoài.

---

## 2. Quyết nghị Kỹ thuật cho 5 Điểm Mở tại Mục 9 `PRD.md`

### 2.1. Điểm mở #1: Tích hợp Xác thực `AD-Domain` & Đồng bộ Nhân sự `HR-TKV` (`FR-ADM-01`, `FR-ADM-02`)

1. **Phương thức kết nối chính thức (Production):**
   - **Đăng nhập SSO nội bộ (`AD-Domain`):** Kết nối trực tiếp từ `App Zone` tới máy chủ Domain Controller / Identity Provider của Tập đoàn TKV qua kênh riêng mạng WAN nội bộ (hoặc Site-to-Site IPsec VPN) sử dụng giao thức **`OIDC / SAML 2.0` (ưu tiên qua ADFS / Entra Connect nội bộ)** hoặc **`LDAPS` (cổng `636`, TLS 1.2+)**.
   - **Tài khoản ngoài miền AD (Giảng viên thỉnh giảng, học viên đối tác):** Sử dụng tài khoản `Cục bộ` mật khẩu băm `Argon2id` (tối thiểu 10 ký tự) **bắt buộc kèm xác thực 2 lớp (`MFA`: TOTP ứng dụng Authenticator hoặc Email/SMS OTP)**; khóa tạm thời `15 phút` sau `5 lần` nhập sai liên tiếp.
   - **Đồng bộ hồ sơ & cây tổ chức `HR-TKV`:** Đồng bộ định kỳ hàng đêm (`02:00` sáng qua BullMQ Cron Worker) và hỗ trợ nút *"Đồng bộ ngay"* theo yêu cầu của Quản trị viên qua **REST API nội bộ của `HR-TKV`** (hoặc gói CSV chuẩn ký băm đặt qua SFTP nội bộ).
   - **Bất biến dữ liệu nhân sự gốc:** Các trường đồng bộ từ `HR-TKV` gồm **`Mã nhân viên`, `Họ và tên`, `Đơn vị thành viên` (42+ công ty), `Chức danh`** được gắn cờ `hr_synced = true` — phía Học viên chỉ được phép xem (`readonly`), tuyệt đối không cho phép tự ý chỉnh sửa.

2. **Kiến trúc Plug-in Adapter dự phòng (Chống nghẽn tiến độ Sprint 1):**
   Để đội phát triển khởi chạy kiểm thử UAT ngay trên môi trường Staging trước khi hoàn tất thủ tục mở tường lửa VPN Tập đoàn, Backend (`apps/api`) đóng gói 2 giao diện trừu tượng chuyển đổi nóng qua biến môi trường:

```mermaid
flowchart LR
    subgraph AuthLayer["AuthProvider Interface (AUTH_AD_DRIVER)"]
        A1["oidc / ldaps<br/>(AD-Domain TKV thật)"]
        A2["mock-ldap<br/>(OpenLDAP Container trên Staging)"]
        A3["local-mfa<br/>(Tài khoản cục bộ + TOTP MFA)"]
    end

    subgraph HrLayer["HrSyncAdapter Interface (HR_SYNC_DRIVER)"]
        H1["hr-rest-api<br/>(API cổng trung gian HR-TKV)"]
        H2["sftp-csv<br/>(Đồng bộ file xuất chuẩn SFTP)"]
        H3["excel-import<br/>(Nhập Excel/CSV chuẩn hóa từ UI Quản trị)"]
    end

    IAM["IAM & Org Module<br/>(apps/api)"] --> AuthLayer & HrLayer
```

---

### 2.2. Điểm mở #2: Hạ tầng Triển khai & Phân vùng 4 Lớp Mạng ATTT Cấp độ 2 (`TCVN 11930:2017`)

1. **Mô hình hạ tầng thống nhất:**
   - Triển khai trên **Hạ tầng Máy chủ Nội bộ (On-Premise Data Center TKV/VBS)** hoặc **Private Cloud trong nước đạt chứng nhận ATTT Cấp độ 2** (tuyệt đối không đặt cơ sở dữ liệu nhân sự, đề thi và học liệu trên Public Cloud nước ngoài).
   - **Tự chủ 100% tài nguyên tĩnh (Zero External CDN):** Toàn bộ phông chữ (`Be Vietnam Pro`), bộ biểu tượng (`Font Awesome`, SVG nội bộ), thư viện biểu đồ (`Chart.js`) và tệp đa phương tiện được đóng gói và phân phối trực tiếp từ máy chủ nội bộ + Object Storage `MinIO`, đảm bảo máy trạm trong mạng WAN/Intranet cách ly không có Internet vẫn vận hành 100% tính năng.

2. **Phân vùng mạng bắt buộc 4 lớp (VLAN / Firewall Isolation):**
   - **Vùng 1 — `DMZ Zone` (`VLAN 10`):** Đặt `Nginx Reverse Proxy + WAF (ModSecurity/Coraza)`. Chỉ mở duy nhất cổng `443 (HTTPS / WSS)` từ mạng WAN TKV và Internet (cho ứng dụng di động 4G).
   - **Vùng 2 — `Application Zone` (`VLAN 20`):** Đặt cụm máy chủ `Next.js Web`, `NestJS Core API` và `BullMQ/FFmpeg Media Workers`. Không gắn IP Public; chỉ nhận lưu lượng từ `DMZ Zone` qua Internal Firewall.
   - **Vùng 3 — `Data Zone` (`VLAN 30`):** Đặt `PostgreSQL 16 (Primary + Standby)`, `Redis 7` và `MinIO Object Storage`. Cấm hoàn toàn kết nối trực tiếp từ Internet và từ `DMZ Zone`; chỉ chấp nhận kết nối nội bộ từ `App Zone` và `Mgmt Zone`.
   - **Vùng 4 — `Management Zone` (`VLAN 99`):** Kênh quản trị hệ thống dành riêng cho Quản trị viên CNTT VBS/TKV đi qua **VPN Quản trị + Bastion Host có MFA**, đồng bộ giờ toàn cụm qua máy chủ **NTP nội bộ** để đảm bảo tính chính xác tuyệt đối cho đồng hồ phòng thi và `Audit Log` (lưu trữ tối thiểu `24 tháng`, thu hồi quyền `UPDATE/DELETE` của DB User ứng dụng).

---

### 2.3. Điểm mở #3: Quy chuẩn Mã định danh, QR Xác thực & Chữ ký số Chứng chỉ `VBS-YYYY-XXXX` (`FR-EXM-06`)

1. **Quy chuẩn cấp mã và hiệu lực chứng chỉ:**
   - Mọi chứng chỉ chỉ được phát hành sau khi hệ thống đối chiếu tự động tiêu chí lớp học (*Tiến độ + Điểm danh + Điểm thi*) và được **`CBQL` phê duyệt chính thức**.
   - **Định dạng mã chứng chỉ duy nhất:** `VBS-{YYYY}-{SEQUENCE}` (ví dụ: `VBS-2026-0148`), kèm thời hạn hiệu lực cấu hình theo nhóm chương trình:
     - *Huấn luyện An toàn vệ sinh lao động / Kỹ thuật mỏ bắt buộc:* Có thời hạn (mặc định **`24 tháng`**), hệ thống tự động cảnh báo tái sát hạch trước `30/60 ngày`.
     - *Bồi dưỡng Quản trị / Kỹ năng lãnh đạo / Chuyển đổi số:* `36–60 tháng` hoặc `Không thời hạn` tùy quyết định đào tạo.
   - Hỗ trợ nghiệp vụ **Thu hồi chứng chỉ** (ghi rõ lý do, người thu hồi vào Audit Log bất biến; khi quét QR sẽ hiển thị cảnh báo *Chứng chỉ đã thu hồi*).

2. **Cơ chế xác thực QR & Kiến trúc `CertificateSignatureAdapter`:**
   - Mỗi tệp PDF chứng chỉ nhúng **Mã QR xác thực** trỏ tới đường dẫn tra cứu `https://lms.vbs.edu.vn/xac-thuc/VBS-YYYY-XXXX` cùng mã băm toàn vẹn `SHA-256` của tệp PDF.
   - Tích hợp chữ ký số tổ chức theo mô hình **Plug-in 2 chế độ (`CERT_SIGN_DRIVER`)**:
     - **`qr-seal` (Mặc định vận hành ngay ở Phase 1 MVP):** Xuất PDF chuẩn A4 chất lượng in ấn, đóng dấu mẫu hiển thị của Trường VBS + mã QR xác thực trực tuyến + mã băm `SHA-256` chống chỉnh sửa tệp, phục vụ tra cứu nội bộ toàn Tập đoàn TKV.
     - **`pkcs11-hsm` / `remote-ca` (Kích hoạt khi gắn HSM / Chứng thư số tổ chức VBS):** Ký số chuẩn **PAdES (PDF Advanced Electronic Signatures - ISO 32000)** thông qua giao thức PKCS#11 HSM nội bộ hoặc cổng ký số từ xa được cấp phép, mang đầy đủ giá trị pháp lý chứng từ điện tử ngoài Tập đoàn.

---

### 2.4. Điểm mở #4: Quy tắc Khóa Chống Tua Video & SCORM đối với Khóa An toàn Lao động (`FR-LRN-03`)

Hệ thống áp dụng chính sách kiểm soát tiến độ phân tầng theo thuộc tính cấu hình khóa học `prevent_fast_forward`:

| Thuộc tính kiểm soát | Khóa An toàn lao động & Sát hạch bắt buộc (`prevent_fast_forward = true`) | Khóa Bồi dưỡng kỹ năng & Tự học mở rộng (`prevent_fast_forward = false`) |
| :--- | :--- | :--- |
| **Thanh tua Video (Seekbar)** | **Khóa chống tua vượt trước:** Chỉ cho phép tua lùi về các đoạn nằm trong mốc xa nhất đã xem (`<= maxWatchedSeconds`), chặn kéo thanh tua vượt tới đoạn chưa học. | Cho phép tua tiến / tua lùi tự do để tra cứu lại kiến thức. |
| **Tốc độ phát (Playback Rate)** | Cố định tối đa **`1.0x`** (khóa nút tăng tốc độ `1.25x / 1.5x / 2.0x`). | Cho phép tùy chỉnh tốc độ `0.75x – 2.0x`. |
| **Ghi nhận tiến độ thực ở Server** | Client gửi heartbeat mỗi `10 giây`; Backend hợp nhất mảng đoạn thời gian thực xem **`watched_intervals`** (ví dụ `[[0, 180], [180, 420]]`), chống gian lận gọi API nhảy cóc tới giây cuối. | Ghi nhận theo mốc vị trí xem và tổng thời gian học. |
| **Ngưỡng hoàn thành & Mở khóa tuần tự** | Bắt buộc tổng thời lượng thực xem đạt **`>= 95%`** mỗi bài Video (và trạng thái `completed / passed` với gói SCORM 1.2/2004) theo đúng thứ tự chương/bài mới mở khóa **Ca thi cuối khóa**. | Hoàn thành theo cấu hình tỷ trọng linh hoạt của Giảng viên / CBQL. |

---

### 2.5. Điểm mở #5: Phạm vi Giám sát Thi Trực tuyến — Proctoring (`FR-EXM-04`)

Để đảm bảo tính nghiêm túc của kỳ thi sát hạch nhưng vẫn phù hợp với điều kiện thiết bị thực tế (máy tính phòng máy đơn vị và điện thoại 4G của công nhân mỏ không phải lúc nào cũng có băng thông lớn cho luồng video liên tục), phạm vi Proctoring được chốt theo **2 cấp độ cấu hình trên từng Ca thi (`proctoring_mode`)**:

1. **Cấp độ Chuẩn — Giám sát Hành vi Trình duyệt Thời gian thực (`BROWSER_GUARD` — Triển khai ngay Phase 1/2 cho 100% ca thi):**
   - Bắt buộc chế độ làm bài tập trung, đồng bộ đồng hồ đếm ngược từ máy chủ NTP và lưu đáp án kép tức thời (`IndexedDB` cục bộ + `Redis Hash` `< 50ms` + tự động thu bài bằng `BullMQ` đúng giây hết giờ).
   - Tự động phát hiện và đẩy cảnh báo thời gian thực qua `WebSocket /ws/proctoring` về màn hình giám thị khi thí sinh: **chuyển tab (`visibilitychange`)**, **rời tiêu điểm cửa sổ (`window.blur`)**, **thoát toàn màn hình (`fullscreenchange`)** hoặc đăng nhập trùng phiên.
   - Cấu hình ngưỡng vi phạm tối đa `max_violations` (mặc định **`3 lần`**): lần 1–2 hiển thị hộp cảnh báo đỏ trên màn hình thí sinh và ghi `proctor_events`; chạm ngưỡng lần 3 hệ thống tự động (hoặc giám thị bấm nút) **Đình chỉ bài thi (`SUSPENDED`)** và khóa gửi đáp án.
2. **Cấp độ Nâng cao — Chụp ảnh Đối chiếu Định kỳ (`WEBCAM_SNAPSHOT` — Tùy chọn bật ở Phase 3 cho các kỳ thi cấp chứng chỉ quan trọng):**
   - Yêu cầu quyền Camera trước khi vào phòng thi, chụp ảnh tĩnh nén nhẹ (`JPEG ~40KB` mỗi `45–60 giây` và ngay tại thời điểm phát sinh cảnh báo chuyển tab) đẩy lên bucket riêng tư trên `MinIO` để hậu kiểm, **không dùng WebRTC video streaming liên tục** nhằm tránh nghẽn băng thông mạng tại các đơn vị vùng mỏ.

---

## 3. Bảng Thông số Cấu hình Môi trường Staging & Production Chuẩn

Bảng dưới đây quy định bộ thông số kỹ thuật chuẩn để đội DevOps & CNTT VBS/TKV khởi tạo môi trường cho **Phase 1**:

| Nhóm cấu hình | Biến cấu hình mẫu (`.env`) | Giá trị Môi trường `Staging / UAT` | Giá trị Môi trường `Production (VBS - TKV)` |
| :--- | :--- | :--- | :--- |
| **Tên miền & Giao thức** | `PUBLIC_WEB_URL`<br>`SCORM_SANDBOX_URL` | `https://uat-lms.vbs.edu.vn`<br>`https://uat-scorm.vbs.edu.vn` | `https://lms.vbs.edu.vn`<br>`https://scorm-content.vbs.edu.vn` |
| **Xác thực AD & MFA** | `AUTH_AD_DRIVER`<br>`AD_LDAP_URL` / `OIDC_ISSUER`<br>`LOCAL_MFA_REQUIRED`<br>`AUTH_LOCKOUT_THRESHOLD` | `mock-ldap` (hoặc `local-mfa`)<br>`ldaps://mock-ad.internal:636`<br>`true`<br>`5` lần sai / khóa `15` phút | `oidc` (hoặc `ldaps`)<br>`ldaps://dc01.tkv.local:636`<br>`true` (bắt buộc với tài khoản ngoài AD)<br>`5` lần sai / khóa `15` phút |
| **Đồng bộ Nhân sự HR-TKV** | `HR_SYNC_DRIVER`<br>`HR_SYNC_CRON`<br>`HR_READONLY_FIELDS` | `excel-import` + `sftp-csv`<br>`0 2 * * *` (02:00 hàng ngày)<br>`employee_code,full_name,org_id,title_id` | `hr-rest-api` (dự phòng `excel-import`)<br>`0 2 * * *` (02:00 hàng ngày)<br>`employee_code,full_name,org_id,title_id` |
| **CSDL & Bộ đệm Phòng thi** | `DATABASE_URL` (VLAN 30)<br>`REDIS_URL` (VLAN 30)<br>`EXAM_ANSWER_FLUSH_MS` | PostgreSQL 16 (1 node · 4 vCPU / 8GB)<br>Redis 7 AOF (1 node · 4GB)<br>`3000` ms (Write-Behind batch) | PostgreSQL 16 HA Primary/Standby (8 vCPU / 32GB)<br>Redis 7 Sentinel/AOF (16GB)<br>`3000` ms (`p95 < 300ms` cho 1.000 thí sinh) |
| **Lưu trữ Học liệu & SCORM** | `S3_ENDPOINT` (MinIO)<br>`MAX_ESSAY_UPLOAD_MB`<br>`PRESIGNED_URL_TTL_SEC` | `http://minio.uat.internal:9000` (500 GB)<br>`20` MB (`.pdf,.doc,.docx`)<br>`600` giây (10 phút) | `http://minio.data.internal:9000` (2–5 TB)<br>`20` MB (`.pdf,.doc,.docx`)<br>`600` giây (10 phút) |
| **Chống tua & Khảo thí** | `MANDATORY_VIDEO_MIN_PCT`<br>`MANDATORY_MAX_RATE`<br>`DEFAULT_PROCTOR_MODE`<br>`DEFAULT_MAX_VIOLATIONS` | `95` (%)<br>`1.0` (x)<br>`BROWSER_GUARD`<br>`3` lần | `95` (%)<br>`1.0` (x)<br>`BROWSER_GUARD`<br>`3` lần |
| **Chứng chỉ & Nhật ký ATTT** | `CERT_CODE_PREFIX`<br>`CERT_SIGN_DRIVER`<br>`AUDIT_LOG_RETENTION_MONTHS`<br>`NTP_SERVER` | `VBS`<br>`qr-seal`<br>`24` tháng (DB Role cấm `UPDATE/DELETE`)<br>`ntp.uat.internal` | `VBS` (`VBS-YYYY-XXXX`)<br>`qr-seal` (sẵn sàng bật `pkcs11-hsm`)<br>`24` tháng (DB Role cấm `UPDATE/DELETE`)<br>`ntp.tkv.local` |

---

## 4. Xác nhận Hoàn tất Phase 0 & Điều kiện Khởi công Phase 1

Với việc hoàn thành và nghiệm thu 100% các hạng mục **`P0.1`, `P0.2`, `P0.3`** (Prototype Web 39 trang & Mobile 16 màn hình tự chủ 100% offline) cùng hồ sơ kỹ thuật **`P0.4`** này:
- Toàn bộ **5/5 câu hỏi mở tại Mục 9 `docs/PRD.md`** đã có quyết nghị kỹ thuật rõ ràng và cơ chế Adapter không phụ thuộc cứng.
- Đội dự án chính thức đủ điều kiện chuyển sang **Phase 1 — Sprint 1**: Khởi tạo Monorepo (`apps/api`, `apps/web`), dựng hạ tầng Docker/Staging 4 lớp mạng, hiện thực hóa `IAM & Org`, `DataScopeGuard (A/T/O/S)` và `AuditLogInterceptor` bất biến.

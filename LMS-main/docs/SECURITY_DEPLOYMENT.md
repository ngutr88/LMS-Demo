# Tài liệu An toàn Thông tin Cấp độ 2 & Hạ tầng Triển khai
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Phiên bản:** 1.0
- **Cơ sở pháp lý & tiêu chuẩn:** Nghị định 85/2016/NĐ-CP, Thông tư 12/2022/TT-BTTTT và Tiêu chuẩn Quốc gia **TCVN 11930:2017** (Hệ thống thông tin **Cấp độ 2**).
- **Tham chiếu:** `docs/PRD.md`, `docs/BE.md`, `docs/DATABASE.md`.

---

## 1. Thiết kế Tuân thủ An toàn Thông tin Cấp độ 2

### 1.1. Phân vùng Mạng & Bảo vệ Biên (Network Security)
Hệ thống bắt buộc tách biệt tối thiểu thành **4 vùng mạng logic (VLAN/Subnet)** kiểm soát bằng tường lửa (Firewall):

```mermaid
flowchart LR
    INTERNET["Người dùng ngoài mạng<br/>(4G Mobile / Đối tác)"] --> FW1["Firewall Biên + WAF"]
    WAN_TKV["Mạng WAN Nội bộ TKV<br/>(42+ Đơn vị thành viên)"] --> FW1
    FW1 --> DMZ["Vùng DMZ<br/>Nginx Reverse Proxy / TLS"]
    DMZ --> FW2["Internal Firewall"]
    FW2 --> APP["Vùng Ứng dụng (App Zone)<br/>Next.js Web, NestJS API, Workers"]
    APP --> DATA["Vùng Dữ liệu (Data Zone)<br/>PostgreSQL, Redis, MinIO<br/>(Cấm kết nối trực tiếp từ Internet/DMZ)"]
    ADMIN["Vùng Quản trị (Mgmt Zone)<br/>VPN / Bastion Host + MFA"] --> APP & DATA
```

- Chỉ mở cổng `443 (HTTPS/WSS)` từ bên ngoài vào vùng DMZ; toàn bộ máy chủ ở `App Zone` và `Data Zone` không gắn IP Public và không cho phép truy cập trực tiếp từ Internet.
- Kết nối tới `AD-Domain` và `HR-TKV` đi qua đường truyền riêng (Site-to-Site VPN hoặc kênh riêng WAN nội bộ Tập đoàn TKV).

### 1.2. Ma trận Kiểm soát Bảo mật Ứng dụng (Application Security)

| Nhóm yêu cầu (TCVN 11930) | Biện pháp kỹ thuật áp dụng trong E-Learning VBS |
| :--- | :--- |
| **Quản lý định danh & xác thực** | - Máy trong mạng nội bộ ưu tiên **SSO AD-Domain**.<br>- Tài khoản cục bộ bắt buộc **MFA 2 lớp** (TOTP/OTP), mật khẩu tối thiểu 10 ký tự (hoa, thường, số, ký tự đặc biệt), băm bằng **Argon2id**.<br>- Tự động khóa tài khoản 15 phút sau **5 lần** đăng nhập sai liên tiếp; hết hạn phiên không hoạt động sau 30 phút. |
| **Kiểm soát truy cập đa đơn vị** | - Mọi API kiểm tra kép `Permission Code` + `Data Scope (A/T/O/S)` dựa trên `materialized_path` của cây tổ chức.<br>- Chặn hoàn toàn sửa đổi các trường nhân sự có cờ `hr_synced = true` từ phía Học viên. |
| **An toàn gói SCORM & File Upload** | - Cô lập trình chạy SCORM trên **Subdomain riêng** (ví dụ `scorm-content.vbs.edu.vn`) kết hợp `<iframe sandbox>` và CSP chặt chẽ để ngăn XSS đọc trộm Cookie/Token của trang chính.<br>- Kiểm tra chữ ký byte thực tế (Magic Bytes), giới hạn dung lượng (`20MB` cho bài tự luận), chặn phần mở rộng thực thi (`.exe`, `.bat`, `.sh`, `.php`, `.jsp`), giải nén `.zip` chống lỗ hổng **Zip Slip**. |
| **Bảo mật đề thi & học liệu** | - Tuyệt đối không trả trường `is_correct` hoặc `explanation` trong payload đề thi khi `exam_attempts.status = 'IN_PROGRESS'`.<br>- Học liệu Video HLS và PDF trên MinIO đặt ở chế độ `Private`, chỉ truy cập qua **Presigned URL** có thời hạn ngắn (`5–15 phút`) gắn với phiên học viên. |
| **Nhật ký kiểm toán (Audit Log)** | - Lưu vết tập trung tối thiểu **24 tháng**; DB User của ứng dụng bị thu hồi quyền `UPDATE/DELETE` trên bảng `audit_logs`.<br>- Đồng bộ thời gian toàn bộ máy chủ qua **NTP nội bộ** để dấu thời gian ca thi và log kiểm toán chính xác tuyệt đối. |

---

## 2. Cấu hình Hạ tầng & Khuyến nghị Tài nguyên (Sizing)

Thiết kế cho quy mô **5.000–10.000 tài khoản** và cao điểm **500–1.000 thí sinh làm bài thi đồng thời**:

| Máy chủ / Cụm dịch vụ | Cấu hình khuyến nghị (Production) | Vai trò vận hành |
| :--- | :--- | :--- |
| **Reverse Proxy & WAF** (×1–2 VM) | 4 vCPU · 8 GB RAM · 80 GB SSD | Nginx, SSL/TLS Termination, Rate Limiting, ModSecurity/Coraza WAF |
| **App Server** (×2 VM Active-Active) | 8 vCPU · 16 GB RAM · 100 GB SSD | Chạy container `apps/web` (Next.js) và `apps/api` (NestJS REST + WebSocket) |
| **Worker & Media Server** (×1–2 VM) | 8 vCPU · 16 GB RAM · 200 GB NVMe | Chạy tiến trình `BullMQ Workers`, `FFmpeg` chuyển mã HLS, sinh PDF chứng chỉ |
| **Database & Cache** (×2 VM Primary/Standby) | 8 vCPU · 32 GB RAM · 500 GB NVMe IOPS cao | PostgreSQL 16 (Streaming Replication) + Redis 7 (AOF Persistence) |
| **Object Storage (MinIO)** | 4 vCPU · 16 GB RAM · **2 TB – 5 TB** Storage | Lưu trữ Video bài giảng HLS, gói SCORM, PDF giáo trình, bài nộp & chứng chỉ |

---

## 3. Chiến lược Sao lưu, Dự phòng & Khôi phục (Backup & DR)

- **Mục tiêu khôi phục:** **RPO ≤ 1 giờ** (không mất dữ liệu bài thi/chứng chỉ quá 1 giờ; riêng CSDL dùng WAL Archiving đạt RPO vài phút), **RTO ≤ 4 giờ**.
- **Quy tắc Backup 3-2-1:**
  1. **PostgreSQL:** `pgBackRest` tự động Full Backup hàng tuần, Differential hàng ngày lúc `01:00` sáng và đẩy Continuous WAL Archive sang phân vùng lưu trữ độc lập.
  2. **MinIO Storage:** Đồng bộ Mirror sang cụm NAS/SAN dự phòng hàng đêm.
  3. **Diễn tập khôi phục:** Thực hiện kiểm tra restore bản sao lưu sang môi trường Staging định kỳ hàng quý và lập biên bản nghiệm thu ATTT.

---

## 4. Quy trình CI/CD & Giám sát Vận hành (DevSecOps & Observability)

1. **Pipeline CI/CD tự động (GitLab CI nội bộ hoặc GitHub Actions):**
   - `Lint & Typecheck` (`tsc --noEmit`, ESLint) → `Security Scan` (kiểm tra lỗ hổng thư viện `pnpm audit`, SAST Semgrep, quét rò rỉ secret) → `Unit & Integration Tests` → `Build Docker Images` → `Deploy Staging` → `Manual Approval` → `Zero-downtime Rolling Deploy Production`.
2. **Giám sát sức khỏe hệ thống (Monitoring):**
   - Endpoint `/api/v1/health` kiểm tra kết nối PostgreSQL, Redis, MinIO và độ trễ hàng đợi BullMQ.
   - **Prometheus + Grafana:** Cảnh báo tức thời qua Email/Telegram vận hành khi CPU/RAM `> 80%`, dung lượng ổ chứa học liệu MinIO `> 85%`, tỷ lệ lỗi HTTP `5xx > 1%` hoặc hàng đợi chấm bài/sinh chứng chỉ bị dồn ứ.

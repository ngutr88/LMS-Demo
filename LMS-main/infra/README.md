# Hạ tầng Triển khai ATTT Cấp độ 2 & CSDL PostgreSQL 16 — E-Learning VBS (TKV)

Thư mục `infra/` và tệp `docker-compose.yml` ở thư mục gốc đóng gói trọn bộ kiến trúc hạ tầng triển khai cho hệ thống **E-Learning VBS** (*Trường Quản trị Kinh doanh Vinacomin — Tập đoàn TKV*), tuân thủ chặt chẽ **Nghị định 85/2016/NĐ-CP**, **Thông tư 12/2022/TT-BTTTT** và tiêu chuẩn **TCVN 11930:2017 (Hệ thống thông tin Cấp độ 2)**.

---

## 1. Cấu trúc Thư mục `infra/`

```text
infra/
├── README.md                                 # Tài liệu hướng dẫn vận hành hạ tầng (file này)
├── docker/
│   ├── api.Dockerfile                        # Multi-stage Dockerfile (Node 22 Alpine, non-root) cho @lms/api
│   └── web.Dockerfile                        # Multi-stage Dockerfile (Node 22 Alpine, non-root) cho @lms/web
├── nginx/
│   ├── nginx.conf                            # Reverse Proxy vùng DMZ: TLS 1.2/1.3, HSTS, Zero-CDN CSP, Rate Limit
│   ├── generate-dev-certs.ps1                # Script PowerShell 5.1 sinh chứng chỉ TLS tự ký kèm SAN nội bộ
│   └── certs/
│       └── .gitignore                        # Chặn commit khóa bí mật TLS (*.pem, *.key) lên kho mã nguồn
└── postgres/
    ├── 01-extensions-and-schema.sql          # DDL PostgreSQL 16+: UUIDv7, IAM & Org, Partitioned Audit Logs
    ├── 02-attt-level2-hardening.sql          # Role lms_app_user ít đặc quyền + REVOKE & Trigger bất biến audit_logs
    └── 03-seed-vbs-tkv.sql                   # Cây tổ chức TKV + VBS + 43 đơn vị thành viên, ma trận RBAC 5×12, cấu hình gốc
```

---

## 2. Kiến trúc Phân tách 3 Vùng Mạng Nội bộ (`docker-compose.yml`)

Mô phỏng trực tiếp kiến trúc tường lửa phân vùng tại Trung tâm dữ liệu nội bộ VBS/TKV (`docs/SECURITY_DEPLOYMENT.md` §1.1 & `docs/INTEGRATION_SIGNOFF_P0_4.md` §2.2):

| Mạng Docker | Ánh xạ Phân vùng ATTT | Container được phép gắn | Chính sách cô lập bảo mật |
| :--- | :--- | :--- | :--- |
| **`dmz_net`** | **Vùng DMZ (`VLAN 10`)** | `nginx` | Điểm tiếp nhận lưu lượng duy nhất từ bên ngoài qua cổng `443 (HTTPS/WSS)` (cổng `80` tự động `301` sang `443`). |
| **`app_net`** | **Vùng Ứng dụng (`VLAN 20`)** | `nginx`, `web`, `api` | Mạng trung chuyển nội bộ; `web` (Next.js) hoàn toàn **không có đường mạng** chạm trực tiếp vào CSDL hay Redis. |
| **`data_net`** | **Vùng Dữ liệu (`VLAN 30`)** | `api`, `postgres`, `redis`, `minio`, `minio-init` | Đặt cờ **`internal: true`** và **không publish bất kỳ cổng host nào**. Cấm tuyệt đối truy cập trực tiếp từ Internet hoặc từ `nginx` vùng DMZ. |

---

## 3. Các Chốt Chặn Bảo mật ATTT Cấp độ 2 Đã Hiện thực hóa

1. **Nhật ký kiểm toán bất biến 2 lớp (`audit_logs`):**
   - Bảng `audit_logs` được phân vùng theo tháng (`PARTITION BY RANGE (created_at)`) với 25 phân vùng định sẵn (`audit_logs_2026_12` → `audit_logs_2028_12` + `audit_logs_default`) phục vụ lưu trữ nóng tối thiểu **24 tháng**.
   - **Lớp 1 (PostgreSQL Role):** Backend `api` kết nối bằng tài khoản `lms_app_user` chỉ có quyền `SELECT, INSERT` và bị thu hồi hoàn toàn `REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM lms_app_user;` trên cả bảng cha lẫn toàn bộ bảng phân vùng con.
   - **Lớp 2 (Database Trigger):** Trigger `prevent_audit_log_mutation()` chặn mọi thao tác `UPDATE`, `DELETE` và `TRUNCATE` ngay ở tầng Engine PostgreSQL kể cả từ tài khoản chủ sở hữu bảng.
2. **Tối ưu lọc Phạm vi Dữ liệu Cây tổ chức (`Data Scope T`):**
   - Trang bị chỉ mục `CREATE INDEX idx_org_path_pattern ON organizations (materialized_path varchar_pattern_ops);` và `idx_users_org_status ON users (org_id, status)` giúp truy vấn `materialized_path LIKE '/TKV/HL/%'` đạt độ trễ dưới mili-giây và ngăn chặn triệt để lỗ hổng IDOR chéo giữa 42+ công ty thành viên TKV.
3. **Bảo vệ Biên Nginx DMZ & Tự chủ 100% Tài nguyên (`Zero External CDN`):**
   - Bắt buộc `TLSv1.2` / `TLSv1.3`, bật `HSTS` (`max-age=63072000`), ẩn phiên bản máy chủ (`server_tokens off`).
   - Header `Content-Security-Policy` khóa chặt về `'self'`, không cho phép trình duyệt gọi ra bất kỳ CDN công cộng nào ngoài Internet.
   - Chống dò mật khẩu/OTP với `limit_req_zone` riêng (`15 req/phút/IP`) trên `/api/v1/auth/`; phân tách `client_max_body_size` (`20m` mặc định cho bài tự luận, `2048m` riêng cho endpoint upload học liệu `/api/v1/materials`).
   - Cấu hình sẵn Virtual Host cô lập gói học liệu SCORM trên Subdomain riêng (`scorm-content.vbs.edu.vn` / `uat-scorm.vbs.edu.vn`).
4. **Cô lập Object Storage MinIO:**
   - Tiến trình `minio-init` tự động tạo 4 bucket (`lms-materials`, `lms-scorm`, `lms-submissions`, `lms-certificates`) và khóa chế độ `mc anonymous set none` (chỉ truy cập qua Presigned URL ngắn hạn).

---

## 4. Hướng dẫn Khởi chạy Môi trường Staging / Production bằng Docker

### Bước 1: Chuẩn bị biến môi trường & chứng chỉ TLS
Từ thư mục gốc `d:\LMS-main\LMS-main` trên Windows PowerShell 5.1:

```powershell
# 1. Tạo file .env từ mẫu chuẩn P0.4 (nếu chưa có)
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }

# 2. Sinh chứng chỉ TLS 1.2/1.3 tự ký cho môi trường Dev / Staging UAT
powershell -ExecutionPolicy Bypass -File .\infra\nginx\generate-dev-certs.ps1
```
*(Trên môi trường Production chính thức của Trường VBS, thay cặp `fullchain.pem` và `privkey.pem` trong `infra/nginx/certs/` bằng chứng chỉ số do CA cấp cho `lms.vbs.edu.vn` và `scorm-content.vbs.edu.vn`).*

### Bước 2: Kiểm tra cấu hình & Khởi chạy toàn cụm
```powershell
# Kiểm tra tính hợp lệ của cấu hình Docker Compose
docker compose config

# Build image đa tầng và khởi động toàn bộ 7 dịch vụ ở chế độ nền
docker compose up -d --build

# Kiểm tra trạng thái sức khỏe (healthy) của các dịch vụ
docker compose ps
```

Sau khi tất cả container chuyển sang trạng thái `healthy`:
- **Cổng giao diện Web & API qua vùng DMZ:** `https://localhost` (hoặc `https://uat-lms.vbs.edu.vn`)
- **REST API qua Reverse Proxy:** `https://localhost/api/v1/health`
- **WebSocket Giám sát thi trực tuyến:** `wss://localhost/ws/proctoring`

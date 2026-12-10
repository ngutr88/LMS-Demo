# Đặc tả Giao diện Lập trình Ứng dụng (API Specification)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Phiên bản API:** `v1` (`/api/v1`)
- **Giao thức:** HTTPS RESTful (`application/json`) & Secure WebSocket (`wss://<host>/ws/proctoring`)
- **Chuẩn đặc tả tự động:** Tích hợp OpenAPI 3.1 (`/api/docs` — chỉ bật trên môi trường Dev/Staging nội bộ).

---

## 1. Quy ước Chung (Global API Conventions)

### 1.1. Xác thực & Headers chuẩn
Mọi request (trừ các endpoint đăng nhập và tra cứu mã QR chứng chỉ công khai) phải đính kèm:
```http
Authorization: Bearer <jwt_access_token>
X-Active-Role: HV | GV | CBQL | AD | LD
X-Client-Platform: web | mobile-ios | mobile-android
Content-Type: application/json
```
- **Access Token:** JWT ký bằng `RS256`, thời hạn ngắn (`15 phút`), chứa `sub` (userId), `orgId`, `orgPath` (`/TKV/HL/`), `roles`.
- **Refresh Token:** Lưu trong `HttpOnly, Secure, SameSite=Strict` Cookie (trên Web) hoặc `Expo SecureStore` (trên Mobile), hỗ trợ cơ chế **Refresh Token Rotation**.

### 1.2. Cấu trúc Phản hồi Chuẩn (Response Envelope)

**Thành công (Danh sách có phân trang — HTTP `200`):**
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 20,
    "totalItems": 5024,
    "totalPages": 252
  }
}
```

**Lỗi nghiệp vụ / xác thực (HTTP `4xx` / `5xx`):**
```json
{
  "success": false,
  "error": {
    "code": "CLASS_PREREQ_NOT_MET",
    "message": "Bạn cần hoàn thành khóa học tiên quyết 'Nhập môn an toàn mỏ' trước khi đăng ký lớp này.",
    "details": {
      "requiredCourseCode": "ATLD-BASE-01"
    },
    "traceId": "req_01JEV8K9Z2M"
  }
}
```

### 1.3. Bảng Mã Lỗi Nghiệp vụ Tiêu chuẩn
| HTTP | Mã lỗi (`error.code`) | Ý nghĩa xử lý ở Frontend |
| :---: | :--- | :--- |
| `401` | `AUTH_TOKEN_EXPIRED` | Gọi `/auth/refresh` tự động để lấy Access Token mới |
| `401` | `AUTH_MFA_REQUIRED` | Chuyển hướng sang bước nhập OTP 6 số với `mfaChallengeToken` |
| `423` | `AUTH_ACCOUNT_LOCKED` | Tài khoản bị khóa tạm thời do nhập sai mật khẩu quá ngưỡng |
| `403` | `RBAC_PERMISSION_DENIED` | Vai trò hiện tại không có quyền thực hiện thao tác |
| `403` | `DATA_SCOPE_FORBIDDEN` | Đối tượng truy cập nằm ngoài phạm vi đơn vị (`A/T/O/S`) được cấp |
| `403` | `HR_SYNCED_FIELD_READONLY` | Cố gắng chỉnh sửa trường dữ liệu gốc do `HR-TKV` quản lý |
| `409` | `CLASS_CAPACITY_WAITLIST` | Lớp đã đủ sĩ số, hệ thống gợi ý đưa vào Danh sách chờ (Waitlist) |
| `409` | `CLASS_PREREQ_NOT_MET` | Học viên chưa đạt khóa học hoặc cấp độ năng lực tiên quyết |
| `410` | `EXAM_TIME_EXPIRED` | Đã hết thời gian làm bài (hệ thống đã tự động thu bài) |
| `423` | `EXAM_ATTEMPT_SUSPENDED` | Bài thi đã bị đình chỉ do vượt ngưỡng vi phạm quy chế |

---

## 2. Danh mục Endpoints Chi tiết theo Phân hệ

### 2.1. Xác thực & Hồ sơ Cá nhân (`/api/v1/auth`, `/api/v1/me`) — `FR-ADM-01`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền |
| :---: | :--- | :--- | :---: |
| `GET` | `/auth/sso/initiate` | Khởi tạo luồng đăng nhập SSO qua AD-Domain (OIDC/SAML) | Public |
| `POST` | `/auth/sso/callback` | Nhận mã xác thực từ AD-Domain TKV, cấp phiên LMS | Public |
| `POST` | `/auth/login` | Đăng nhập tài khoản cục bộ (trả về `mfaChallengeToken` nếu bật MFA) | Public |
| `POST` | `/auth/mfa/verify` | Xác thực mã TOTP / Email OTP 6 số để hoàn tất đăng nhập | Public |
| `POST` | `/auth/refresh` | Làm mới Access Token bằng Refresh Token hợp lệ | Public |
| `POST` | `/auth/logout` | Đăng xuất, thu hồi Refresh Token & ghi Audit Log | Auth |
| `GET` | `/me` | Lấy hồ sơ người dùng, cây đơn vị, danh sách vai trò & ma trận quyền hiệu lực | Auth |
| `PATCH` | `/me/profile` | Cập nhật ảnh đại diện, SĐT (chặn các trường `hr_synced = true`) | Auth |
| `POST` | `/me/change-password` | Đổi mật khẩu (chỉ áp dụng với `auth_source = 'LOCAL'`) | Auth |

---

### 2.2. Quản trị Người dùng, Tổ chức & Hệ thống (`/api/v1/admin`) — `FR-ADM-02..06`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền (`Scope`) |
| :---: | :--- | :--- | :---: |
| `GET` | `/admin/users` | Danh sách người dùng (lọc theo `orgId`, `role`, `authSource`, `status`, `search`) | `AD` (`A`) |
| `POST` | `/admin/users` | Tạo tài khoản cục bộ mới (gắn đơn vị, chức danh, vai trò) | `AD` (`A`) |
| `PATCH` | `/admin/users/:id` | Cập nhật vai trò, khóa/mở khóa tài khoản, reset MFA | `AD` (`A`) |
| `POST` | `/admin/users/import` | Nhập danh sách người dùng hàng loạt từ file Excel | `AD` (`A`) |
| `POST` | `/admin/hr-sync/trigger` | Kích hoạt tác vụ nền đồng bộ nhân sự & cây tổ chức từ `HR-TKV` | `AD` (`A`) |
| `GET` | `/admin/organizations/tree` | Lấy toàn bộ cây tổ chức Tập đoàn → Công ty thành viên → Phòng/Phân xưởng | Auth (`A/T/O`) |
| `POST` | `/admin/catalogs/:type` | Thêm/cập nhật danh mục dùng chung (`organizations`, `positions`, `topics`, `cost-types`) | `AD` (`A`) |
| `GET` | `/admin/rbac/matrix` | Lấy ma trận phân quyền `5 vai trò × chức năng × phạm vi A/T/O/S/—` | `AD` (`A`) |
| `PUT` | `/admin/rbac/matrix` | Lưu cập nhật ma trận phân quyền & xóa cache quyền trên Redis | `AD` (`A`) |
| `GET/PUT` | `/admin/settings` | Đọc / cập nhật nhận diện thương hiệu, thang điểm, mẫu thông báo email | `AD` (`A`) |
| `GET` | `/admin/audit-logs` | Tra cứu nhật ký hệ thống theo danh mục, người dùng, IP, khoảng thời gian | `AD` (`A`) |
| `GET` | `/admin/audit-logs/export` | Xuất nhật ký kiểm toán ra CSV/Excel (bản thân hành động xuất cũng được ghi log) | `AD` (`A`) |

---

### 2.3. Chương trình, Khung năng lực & Kế hoạch Năm (`/api/v1/planning`) — `FR-PLN-01..06`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền (`Scope`) |
| :---: | :--- | :--- | :---: |
| `GET/POST` | `/planning/programs` | Danh sách & tạo mới phân nhóm Chủ đề – Chương trình – Chuyên đề | `CBQL`, `AD` (`T/A`) |
| `GET` | `/planning/competency-frameworks` | Lấy khung năng lực & lộ trình khóa học theo từng Chức danh | `CBQL`, `AD`, `HV` |
| `PUT` | `/planning/positions/:posId/competencies` | Gán danh sách năng lực yêu cầu (cấp `1..5`) & khóa học cho chức danh | `CBQL`, `AD` (`A`) |
| `GET/POST` | `/planning/need-surveys` | Danh sách & phát hành bộ khảo sát nhu cầu đào tạo gửi 42+ đơn vị | `CBQL`, `AD` (`A`) |
| `POST` | `/planning/need-surveys/:id/respond` | Đơn vị thành viên gửi phản hồi nhu cầu đào tạo | `CBQL` (`O`) |
| `GET/POST` | `/planning/annual-plans` | Xem & lập Kế hoạch đào tạo năm / dòng kế hoạch theo Quý & Ngân sách | `CBQL`, `LD`, `AD` |
| `POST` | `/planning/annual-plans/:id/approve` | Trình duyệt / Phê duyệt kế hoạch đào tạo năm | `LD`, `AD` (`A`) |
| `POST` | `/planning/need-requests/:id/decision` | Duyệt hoặc từ chối đề xuất mở lớp phát sinh từ đơn vị thành viên | `CBQL`, `AD` (`T/A`) |
| `GET/POST` | `/planning/costs` | Thống kê & ghi nhận chi phí đào tạo theo lớp (`INSTRUCTOR`, `MATERIAL_EQUIP`, `VENUE_OTHER`) | `CBQL`, `AD` (`T/A`) |
| `GET/POST` | `/planning/instructors` | Danh sách hồ sơ giảng viên nội bộ & thỉnh giảng, lịch giảng & đánh giá | `CBQL`, `AD` (`T/A`) |

---

### 2.4. Học liệu, Khóa học & Quản lý Lớp học (`/api/v1/materials`, `/courses`, `/classes`) — `FR-CLS`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền (`Scope`) |
| :---: | :--- | :--- | :---: |
| `POST` | `/materials/upload-url` | Xin Presigned URL tải học liệu trực tiếp lên MinIO (Video, SCORM `.zip`, PDF, Slide) | `GV`, `CBQL`, `AD` |
| `POST` | `/materials/:id/finalize` | Hoàn tất upload, kích hoạt Worker chuyển mã HLS hoặc giải nén SCORM | `GV`, `CBQL`, `AD` |
| `GET` | `/materials` | Thư viện học liệu của đơn vị & học liệu chia sẻ chung | `GV`, `CBQL` (`O/T`) |
| `GET` | `/courses` | Danh mục khóa học (hỗ trợ lọc trạng thái, hình thức, tìm kiếm tiếng Việt) | Auth |
| `GET` | `/courses/:id` | Chi tiết khóa học, đề cương Chương/Bài, điều kiện tiên quyết & giảng viên | Auth |
| `POST/PATCH` | `/courses` / `/courses/:id` | Tạo & cập nhật khóa học, cấu trúc chương/bài và gắn học liệu | `GV`, `CBQL` (`O/T`) |
| `GET/POST` | `/classes` | Danh sách lớp học & Mở lớp học mới (cấu hình sĩ số, waitlist, trọng số hoàn thành) | `GV` (`O`), `CBQL` (`T`) |
| `POST` | `/classes/:id/enroll` | Học viên tự đăng ký vào lớp (kiểm tra tiên quyết, đẩy vào chờ duyệt hoặc waitlist) | `HV` (`S`) |
| `POST` | `/classes/:id/enrollments/import` | Ghi danh hàng loạt học viên theo file Excel / phân công bắt buộc | `CBQL`, `AD` (`T/A`) |
| `POST` | `/classes/:id/enrollments/approve` | Duyệt / từ chối danh sách đăng ký chờ duyệt | `CBQL`, `AD` (`T/A`) |
| `POST` | `/classes/:id/attendance-sessions` | Tạo buổi điểm danh và sinh **Mã QR động** có thời hạn cho lớp Offline/Blended | `GV`, `CBQL` (`O/T`) |
| `POST` | `/attendance/qr-checkin` | Học viên quét mã QR trên Mobile App để điểm danh có mặt | `HV` (`S`) |
| `PUT` | `/attendance-sessions/:id/records` | Giảng viên điểm danh hoặc chỉnh sửa thủ công (*Có mặt, Đi muộn, Vắng*) | `GV`, `CBQL` (`O/T`) |

---

### 2.5. Học tập, Bài tự luận & Tương tác (`/api/v1/learning`) — `FR-LRN` & `FR-MOB`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền (`Scope`) |
| :---: | :--- | :--- | :---: |
| `GET` | `/learning/dashboard` | Dữ liệu tổng hợp Dashboard Học viên (KPI cá nhân, Tiếp tục học, Lịch sắp tới, % Lộ trình chức danh) | `HV` (`S`) |
| `GET` | `/learning/classes/:classId/curriculum` | Đề cương chi tiết kèm trạng thái mở khóa tuần tự & tiến độ từng học liệu | `HV` (`S`) |
| `GET` | `/learning/materials/:id/stream-token` | Cấp Signed URL ngắn hạn để phát HLS Video / mở gói SCORM / tải PDF | `HV`, `GV` |
| `POST` | `/learning/progress/heartbeat` | Cập nhật tiến độ xem Video/PDF mỗi 10s (kiểm tra `watched_intervals` chống tua) | `HV` (`S`) |
| `GET/PUT` | `/learning/scorm/:materialId/cmi` | Đọc và lưu (`LMSCommit`) dữ liệu trạng thái SCORM 1.2 / 2004 | `HV` (`S`) |
| `PUT` | `/learning/assignments/:id/draft` | Tự động lưu nháp (*Auto-save*) nội dung Rich Text & file đính kèm bài tự luận | `HV` (`S`) |
| `POST` | `/learning/assignments/:id/submit` | Nộp chính thức bài tự luận trước hạn nộp | `HV` (`S`) |
| `POST` | `/learning/submissions/:id/grade` | Giảng viên chấm điểm & ghi nhận xét bài tự luận | `GV`, `CBQL` (`O/T`) |
| `GET` | `/learning/schedule` | Lịch học trực tiếp, lịch ca thi và hạn nộp bài theo Tháng / Tuần / Danh sách | `HV` (`S`) |
| `GET/POST` | `/classes/:classId/discussions` | Danh sách câu hỏi thảo luận theo lớp/bài giảng & tạo chủ đề hỏi đáp mới | `HV`, `GV` |
| `POST` | `/discussions/:threadId/replies` | Trả lời thảo luận (tự động gắn cờ `isInstructorAnswer` nếu là Giảng viên lớp) | `HV`, `GV` |
| `POST` | `/classes/:classId/feedback-survey` | Gửi khảo sát đánh giá chất lượng sau đào tạo (ẩn danh qua `enrollment_hash`) | `HV` (`S`) |
| `GET/PATCH` | `/notifications` / `/notifications/read-all` | Danh sách thông báo & đánh dấu đã đọc tất cả; đăng ký FCM Push Token cho Mobile | Auth (`S`) |
| `GET` | `/learning/leaderboard` | Bảng xếp hạng XP trong đơn vị (Tháng/Quý/Năm), danh sách huy hiệu & quà đổi điểm | `HV` (`S`) |

---

### 2.6. Khảo thí, Giám sát Thi & Chứng chỉ (`/api/v1/exams`, `/certificates`) — `FR-EXM`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền (`Scope`) |
| :---: | :--- | :--- | :---: |
| `GET/POST` | `/exams/questions` | Quản lý ngân hàng câu hỏi 5 dạng (*Single, Multiple, True/False, Matching, Essay*) | `GV`, `CBQL` (`O/T`) |
| `POST` | `/exams/papers/generate` | Sinh mã đề thi tự động theo ma trận chuyên đề × độ khó | `GV`, `CBQL` (`O/T`) |
| `GET/POST` | `/exams/sessions` | Danh sách & tổ chức ca thi, phân bổ danh sách thí sinh dự thi | `GV`, `CBQL` (`O/T`) |
| `POST` | `/exams/sessions/:id/start` | Thí sinh vào phòng thi: trả về đề đã trộn (ẩn đáp án đúng) & `serverNow` / `expiresAt` | `HV` (`S`) |
| `PUT` | `/exams/attempts/:attemptId/answers` | Lưu tức thời 1 hoặc nhiều đáp án vào Redis + Write-Behind DB (hỗ trợ đồng bộ bù khi rớt mạng) | `HV` (`S`) |
| `POST` | `/exams/attempts/:attemptId/report-issue` | Thí sinh báo lỗi nội dung câu hỏi ngay trong ca thi | `HV` (`S`) |
| `POST` | `/exams/attempts/:attemptId/submit` | Thí sinh nộp bài thi sớm & nhận kết quả phần câu hỏi tự động chấm | `HV` (`S`) |
| `GET` | `/exams/attempts/:attemptId/result` | Xem tổng điểm, xếp loại và giải thích từng câu (nếu ca thi bật `allowReviewAnswers`) | `HV`, `GV` |
| `POST` | `/exams/attempts/:attemptId/suspend` | Giám thị đình chỉ bài thi của thí sinh vi phạm quy chế | `GV`, `CBQL` (`O/T`) |
| `POST` | `/classes/:id/completion/evaluate` | Chạy đối chiếu tiêu chí hoàn thành tự động cho toàn bộ học viên trong lớp | `CBQL`, `AD` (`T/A`) |
| `POST` | `/classes/:id/completion/approve` | `CBQL` phê duyệt kết quả xét hoàn thành & kích hoạt cấp chứng chỉ hàng loạt | `CBQL`, `AD` (`T/A`) |
| `GET` | `/certificates` | Học viên xem danh sách chứng chỉ của mình (`HV`) hoặc CBQL quản lý toàn bộ chứng chỉ đã cấp | `HV` (`S`), `CBQL` (`T`) |
| `GET` | `/certificates/:id/download` | Tải tệp PDF chứng chỉ điện tử (`VBS-YYYY-XXXX`) | `HV`, `CBQL`, `AD` |
| `POST` | `/certificates/:id/revoke` | Thu hồi chứng chỉ kèm lý do thu hồi (ghi Audit Log) | `CBQL`, `AD` (`T/A`) |
| `GET` | `/certificates/verify/:certCode` | Tra cứu xác thực tính hợp lệ & thời hạn của chứng chỉ qua mã QR | Public |

---

### 2.7. Báo cáo Thống kê & Dashboard Lãnh đạo (`/api/v1/reports`) — `FR-RPT`
| Method | Endpoint | Mô tả nghiệp vụ | Quyền (`Scope`) |
| :---: | :--- | :--- | :---: |
| `GET` | `/reports/executive/overview` | Dashboard tổng hợp Lãnh đạo (Số lớp, Lượt HV, Chứng chỉ, Chi phí, KH vs Thực hiện, Cơ cấu hình thức) | `LD`, `AD` (`T/A`) |
| `GET` | `/reports/executive/kpis` | Báo cáo KPI trọng yếu (Giờ ĐT/người, % đạt chuẩn chức danh, Chi phí/giờ học, Hài lòng, ROI) | `LD`, `AD` (`T/A`) |
| `GET` | `/reports/units/comparison` | Bảng so sánh kết quả & chi phí đào tạo giữa 42+ công ty thành viên TKV | `LD`, `CBQL`, `AD` (`T/A`) |
| `GET` | `/reports/analytics` | Dữ liệu 3 góc nhìn (*Học viên / Đơn vị / Tổng quan*) cho biểu đồ phổ điểm, tiến độ, hoạt động theo ngày | `AD`, `CBQL`, `LD` (`T/A`) |
| `POST` | `/reports/export` | Khởi tạo xuất báo cáo định dạng `PDF` hoặc `XLSX` theo bộ lọc hiện tại | `LD`, `CBQL`, `AD` |

---

## 3. Hợp đồng Payload Mẫu cho các Luồng Trọng yếu

### 3.1. Lưu đáp án phòng thi chống rớt mạng (`PUT /api/v1/exams/attempts/:attemptId/answers`)
**Request:**
```json
{
  "clientTimestamp": "2026-07-09T02:15:43.120Z",
  "answers": [
    {
      "questionId": "01909a10-4c11-7000-8000-000000000019",
      "selectedOptions": ["B"],
      "isFlaggedReview": false
    },
    {
      "questionId": "01909a10-4c11-7000-8000-000000000008",
      "selectedOptions": ["A", "D"],
      "isFlaggedReview": true
    }
  ]
}
```
**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "attemptId": "01909a22-9f00-7000-8000-111111111111",
    "answeredCount": 18,
    "totalQuestions": 30,
    "serverNow": "2026-07-09T02:15:43.250Z",
    "remainingSeconds": 1457
  }
}
```

### 3.2. Sự kiện WebSocket Giám sát Thi (`wss://<host>/ws/proctoring`)

- **Thí sinh → Server (`exam:violation`):**
  ```json
  {
    "event": "exam:violation",
    "data": {
      "attemptId": "01909a22-9f00-7000-8000-111111111111",
      "type": "TAB_SWITCH",
      "occurredAt": "2026-07-09T02:18:10.000Z"
    }
  }
  ```
- **Server → Màn hình Giám thị (`proctor:session-update`):**
  ```json
  {
    "event": "proctor:session-update",
    "data": {
      "sessionId": "01909900-0000-7000-8000-000000000001",
      "counters": { "inProgress": 40, "submitted": 2, "warned": 3, "suspended": 1 },
      "candidateEvent": {
        "attemptId": "01909a22-9f00-7000-8000-111111111111",
        "learnerName": "Trần Thị Bình",
        "unitName": "Công ty Than Núi Béo",
        "answeredCount": 14,
        "violationCount": 2,
        "maxViolations": 3,
        "lastViolationType": "TAB_SWITCH",
        "status": "IN_PROGRESS"
      }
    }
  }
  ```
- **Server → Máy Thí sinh bị đình chỉ (`attempt:suspended`):**
  ```json
  {
    "event": "attempt:suspended",
    "data": {
      "attemptId": "01909a22-9f00-7000-8000-111111111111",
      "reason": "Vượt ngưỡng số lần chuyển tab quy định (3/3 lần).",
      "suspendedBy": "SYSTEM_AUTO"
    }
  }
  ```

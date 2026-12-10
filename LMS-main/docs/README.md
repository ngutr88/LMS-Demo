# Trung tâm Tài liệu Dự án — E-Learning VBS (TKV)

Thư mục `docs/` lưu trữ trọn bộ hồ sơ đặc tả nghiệp vụ, báo cáo rà soát mã nguồn, thiết kế kiến trúc kỹ thuật, bảo mật ATTT Cấp độ 2, lộ trình triển khai và bộ Master Prompt dành cho dự án **Hệ thống Quản lý Đào tạo Trực tuyến (E-Learning VBS)** của **Trường Quản trị Kinh doanh Vinacomin — Tập đoàn TKV**.

---

## Danh mục & Thứ tự Đọc Tài liệu

| STT | Tài liệu | Nội dung cốt lõi | Đối tượng đọc chính |
| :-: | :--- | :--- | :--- |
| **0** | [`../AGENT.md`](../AGENT.md) | Quy chuẩn làm việc bắt buộc cho AI Agent & Developer: cấu trúc repo, lệnh chạy local, bất biến nghiệp vụ và quy ước UI/code. | Mọi thành viên & AI Agent |
| **1** | [`PRD.md`](./PRD.md) | **Tài liệu Yêu cầu Sản phẩm:** Bối cảnh VBS–TKV, KPIs, 5 vai trò & ma trận RBAC (`A/T/O/S`), luồng nghiệp vụ End-to-End, đặc tả chi tiết `FR-ADM`, `FR-PLN`, `FR-CLS`, `FR-LRN`, `FR-EXM`, `FR-RPT`, `FR-MOB` và NFR. | PM, BA, Chủ đầu tư VBS, Toàn bộ đội kỹ thuật |
| **2** | [`CODEBASE_AUDIT.md`](./CODEBASE_AUDIT.md) | **Báo cáo Rà soát & Nghiệm thu Mã nguồn Phase 0:** Kiểm kê 39 trang Web (`14/14` nhóm mockup + `webapp/vendor/` offline) & Mobile prototype (`16` màn hình / `5` tab), kết quả xử lý dứt điểm 6/6 vấn đề kỹ thuật và tài sản tái sử dụng sang MVP. | Tech Lead, Frontend, UI/UX, QA |
| **3** | [`PLAN.md`](./PLAN.md) | **Kế hoạch Triển khai Tổng thể:** Lộ trình 4 giai đoạn (Phase 0 hoàn tất 100% → Phase 3), WBS theo từng Sprint, chiến lược kiểm thử chịu tải 1.000 thí sinh & quản trị rủi ro. | PM, Tech Lead, QA |
| **4** | [`INTEGRATION_SIGNOFF_P0_4.md`](./INTEGRATION_SIGNOFF_P0_4.md) | **Biên bản & Hồ sơ Thống nhất Tích hợp Kỹ thuật (`P0.4`):** Quyết nghị 5 điểm mở Mục 9 `PRD.md` (`AD-Domain` & `HR-TKV` kèm Plug-in Adapter, 4 vùng mạng ATTT Cấp độ 2, mã/QR & chữ ký số chứng chỉ `VBS-YYYY-XXXX`, chống tua video ATLĐ, Proctoring) và cấu hình Staging/Production. | PM, Tech Lead, Backend, DevOps, CNTT VBS/TKV |
| **5** | [`BE.md`](./BE.md) | **Kiến trúc Backend:** Thiết kế Modular Monolith + Workers (NestJS, PostgreSQL, Redis, BullMQ, MinIO, FFmpeg), SSO AD-Domain + MFA, Data Scope Guard, Phòng thi chịu tải cao, SCORM/HLS Engine & Cấp chứng chỉ. | Backend, Tech Lead |
| **6** | [`DATABASE.md`](./DATABASE.md) | **Thiết kế Cơ sở Dữ liệu & ERD:** Sơ đồ thực thể Mermaid, đặc tả 28+ bảng dữ liệu, khóa ngoại, chiến lược Indexing `materialized_path`, Materialized Views & Partitioning. | Backend, DBA |
| **7** | [`FE.md`](./FE.md) | **Kiến trúc Frontend Web & Mobile:** Monorepo Next.js + Expo React Native, ánh xạ toàn bộ 39 trang Web & 15 màn hình Mobile, Course Player chống tua, Phòng thi `IndexedDB` chống rớt mạng & chế độ Offline mỏ. | Frontend Web, Mobile Dev |
| **8** | [`API.md`](./API.md) | **Đặc tả RESTful & WebSocket API:** Chuẩn xác thực, Response Envelope, mã lỗi tiếng Việt, danh mục đầy đủ `/api/v1/*` và hợp đồng sự kiện `wss://.../ws/proctoring`. | Backend, Frontend, Mobile, QA |
| **9** | [`SECURITY_DEPLOYMENT.md`](./SECURITY_DEPLOYMENT.md) | **Bảo mật ATTT Cấp độ 2 & Hạ tầng:** Phân vùng mạng 4 lớp (TCVN 11930:2017), ma trận bảo mật ứng dụng, sizing máy chủ, quy tắc Backup 3-2-1 (`RPO/RTO`) & CI/CD. | DevOps, SecOps, CNTT TKV |
| **10** | [`MASTER_PROMPT.md`](./MASTER_PROMPT.md) | **Bộ Master Prompt Điều phối AI:** Các mẫu prompt chuẩn hóa cho Phase 0 Prototype, Backend, Frontend Web, Mobile và Kiểm định Bảo mật/Chịu tải. | Tech Lead, Developer dùng AI |

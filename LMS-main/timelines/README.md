# Nhật ký Tiến độ & Theo dõi Mốc Triển khai (Project Timelines)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

Thư mục `timelines/` lưu trữ nhật ký tiến độ theo từng mốc ngày (`DD-MM-YYYY.md`), biên bản nghiệm thu từng giai đoạn và lịch sử phát hành mã nguồn của dự án **E-Learning VBS** — Trường Quản trị Kinh doanh Vinacomin (Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam — TKV).

- **Kho lưu trữ mã nguồn (GitHub):** `https://github.com/ngutr88/LMS-Demo.git`
- **Quy chuẩn dự án:** [`../AGENT.md`](../AGENT.md)
- **Trung tâm tài liệu kỹ thuật:** [`../docs/README.md`](../docs/README.md)

---

## 1. Bảng Theo dõi Tổng thể Lộ trình 4 Giai đoạn (Phase 0 → Phase 3)

| Giai đoạn | Thời lượng dự kiến | Hạng mục trọng tâm | Tài liệu tham chiếu chính | Trạng thái | Nhật ký mốc ngày |
| :--- | :---: | :--- | :--- | :---: | :--- |
| **Phase 0**<br>*Chuẩn hóa Prototype & Chốt Nghiệp vụ* | Tuần 1–2 | - `P0.1`: Chuẩn hóa khung Web 39 trang, đóng gói `webapp/vendor/` 100% offline, sửa lỗi Audit.<br>- `P0.2`: Redesign 8 màn hình Web (`hv` & `ad`) khớp 100% Mockup.<br>- `P0.3`: Hoàn thiện Prototype LMS Mobile (16 màn hình/hộp thoại & 5 tab `.bottom-nav`).<br>- `P0.4`: Chốt biên bản tích hợp CNTT VBS/TKV (5 điểm mở Mục 9 PRD). | [`../docs/CODEBASE_AUDIT.md`](../docs/CODEBASE_AUDIT.md)<br>[`../docs/INTEGRATION_SIGNOFF_P0_4.md`](../docs/INTEGRATION_SIGNOFF_P0_4.md)<br>[`../docs/PLAN.md`](../docs/PLAN.md) | **Hoàn thành 100%**<br>*(Đã nghiệm thu & Push GitHub)* | [`10-12-2026.md`](./10-12-2026.md) |
| **Phase 1**<br>*MVP Core LMS & Khảo thí (`P0`)* | Tuần 3–12<br>*(5 Sprints)* | - **Sprint 1 (Hoàn thành 100%):** Monorepo (`packages/*`, `apps/api` NestJS, `apps/web` Next.js 14), hạ tầng Docker 3 vùng mạng ATTT Cấp độ 2 (`infra/*`), PostgreSQL 16 `UUIDv7` & Partitioned Audit Log, xác thực kép `AD-Domain SSO` + `Local/MFA`, đồng bộ `HR-TKV`, ma trận RBAC `5×12` & `DataScopeGuard (A/T/O/S)`.<br>- **Sprint 2–5:** Học liệu Video HLS chống tua / SCORM, Quản lý lớp, Ngân hàng 5 loại câu hỏi, Phòng thi chịu tải 1.000 thí sinh, Xét hoàn thành & Chứng chỉ `VBS-YYYY-XXXX`. | [`../docs/PRD.md`](../docs/PRD.md)<br>[`../docs/BE.md`](../docs/BE.md)<br>[`../docs/DATABASE.md`](../docs/DATABASE.md)<br>[`../docs/FE.md`](../docs/FE.md)<br>[`../docs/API.md`](../docs/API.md)<br>[`../docs/SECURITY_DEPLOYMENT.md`](../docs/SECURITY_DEPLOYMENT.md) | **Đang triển khai**<br>*(Hoàn thành 100% Sprint 1/5 · 10/12/2026)* | [`10-12-2026.md`](./10-12-2026.md) |
| **Phase 2**<br>*Quản trị Chiến lược & LMS Mobile (`P1`)* | Tuần 13–20 | - Khung năng lực chức danh, Khảo sát nhu cầu 42+ đơn vị, Kế hoạch đào tạo năm & Quản lý chi phí.<br>- Điểm danh QR động, Giám sát thi trực tuyến (`WebSocket /ws/proctoring`), Thảo luận & Khảo sát ẩn danh.<br>- Ứng dụng di động **Expo / React Native** (`mobile/lms-native/`) & Dashboard KPI/ROI Lãnh đạo. | [`../docs/PLAN.md`](../docs/PLAN.md) (§2.3)<br>[`../docs/FE.md`](../docs/FE.md)<br>[`../docs/API.md`](../docs/API.md) | **Theo lộ trình** | *Chưa bắt đầu* |
| **Phase 3**<br>*Gamification, Học Offline Mỏ & AI (`P2`)* | Tuần 21–25 | - Sổ cái điểm XP, Huy hiệu, Bảng xếp hạng đơn vị & Đổi thưởng.<br>- Tải học liệu mã hóa học ngoại tuyến cho công nhân khu vực hầm lò/công trường sóng yếu.<br>- Nhắc hạn tái sát hạch ATLĐ & Trợ lý AI hỏi đáp học liệu / hỗ trợ sinh câu hỏi thi. | [`../docs/PLAN.md`](../docs/PLAN.md) (§2.4)<br>[`../docs/MASTER_PROMPT.md`](../docs/MASTER_PROMPT.md) | **Theo lộ trình** | *Chưa bắt đầu* |

---

## 2. Danh mục Nhật ký Chi tiết theo Ngày

| Ngày | File nhật ký | Tóm tắt nội dung ghi nhận |
| :---: | :--- | :--- |
| **10/12/2026** | [`10-12-2026.md`](./10-12-2026.md) | **(1) Hoàn tất 100% Phase 0 (`P0.1` → `P0.4`):** chuẩn hóa 39 trang Web & `webapp/vendor/` tự chủ offline, Redesign `14/14` nhóm mockup Web, 16 màn hình & 5 tab LMS Mobile khớp `15/15` ảnh mockup, ban hành 11 hồ sơ `docs/` & push GitHub.<br>**(2) Hoàn tất & Nghiệm thu 100% Phase 1 — Sprint 1 (`FR-ADM-01..06`):** dựng nền tảng Monorepo (`packages/*`, `apps/api` NestJS, `apps/web` Next.js 14 `0` CDN ngoài), hạ tầng Docker 3 vùng mạng & PostgreSQL 16 ATTT Cấp độ 2 (`infra/*`), xác thực kép SSO AD-Domain + Local MFA 6 số, khóa `HR-TKV`, chống IDOR chéo 42+ đơn vị TKV trên ma trận `5×12` quyền và E2E trình duyệt `0` lỗi. |

---

## 3. Quy ước Ghi Nhật ký Tiến độ cho các Mốc Tiếp theo

1. **Định dạng tên file:** Đặt tên theo chuẩn ngày Việt Nam `DD-MM-YYYY.md` (ví dụ: `24-12-2026.md`).
2. **Mã hóa & Ngôn ngữ:** Bắt buộc lưu chuẩn **UTF-8 không BOM**, sử dụng 100% thuật ngữ Tiếng Việt chuẩn nghiệp vụ đào tạo VBS–TKV theo [`../AGENT.md`](../AGENT.md) (§5.1).
3. **Nội dung bắt buộc trong mỗi bản ghi:**
   - Mã hạng mục WBS / Sprint và mã yêu cầu `FR-*` tương ứng trong [`../docs/PRD.md`](../docs/PRD.md).
   - Danh sách file/module đã tạo mới hoặc cập nhật.
   - Kết quả kiểm thử tự động & kiểm định bảo mật ATTT Cấp độ 2.
   - Rủi ro phát sinh (nếu có) và kế hoạch hành động cho mốc kế tiếp, đồng thời cập nhật dòng mới vào Mục 2 của trang `timelines/README.md` này.

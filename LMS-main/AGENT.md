---
description: Quy chuẩn kiến trúc, nghiệp vụ và hướng dẫn làm việc cho AI Agent trong dự án E-Learning VBS (TKV).
---

# AGENT.md — Hướng dẫn Phát triển Dự án E-Learning VBS (TKV)

Tài liệu này là nguồn quy chuẩn bắt buộc cho mọi AI Agent và lập trình viên khi đọc hiểu, chỉnh sửa giao diện, viết tài liệu hoặc phát triển tính năng trong kho mã nguồn **E-Learning VBS**. Trước khi triển khai bất kỳ thay đổi nghiệp vụ nào, luôn đối chiếu với tài liệu gốc tại `docs/PRD.md`.

---

## 1. Bối cảnh Dự án & Nguồn Sự thật (Source of Truth)

- **Tên hệ thống:** **E-Learning VBS** — Hệ thống Quản lý Đào tạo Trực tuyến của **Trường Quản trị Kinh doanh Vinacomin (VBS)** trực thuộc **Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)**.
- **Quy mô & Đặc thù:** Phục vụ **5.000+ người dùng** tại VBS và **42+ đơn vị thành viên** TKV; bao phủ cả đào tạo/sát hạch an toàn lao động mỏ bắt buộc, bồi dưỡng quản trị theo **Khung năng lực chức danh**, lập kế hoạch & chi phí đào tạo năm, thi trực tuyến có giám sát và báo cáo KPI/ROI cho Lãnh đạo.
- **Tiêu chuẩn bảo mật:** Tuân thủ **An toàn thông tin (ATTT) Cấp độ 2**, mạng nội bộ ưu tiên **SSO qua AD-Domain**, tài khoản ngoài miền bắt buộc **MFA (2FA)**.
- **Tài liệu tham chiếu chính:**
  - Đặc tả yêu cầu sản phẩm & mã chức năng (`FR-*`): `docs/PRD.md`
  - Thiết kế chuẩn giao diện Web mới: `webapp/mockups/` (`hv/`, `ad/`)
  - Thiết kế chuẩn giao diện Mobile: `mobile/mockup/` (15 màn hình Học viên)
  - Nhật ký tiến độ & kế hoạch theo mốc ngày: `timelines/`

---

## 2. Cấu trúc Thư mục & Hiện trạng Kỹ thuật

```text
LMS-main/
├── AGENT.md                  # Hướng dẫn quy chuẩn cho AI Agent (file này)
├── docs/
│   └── PRD.md                # Tài liệu Yêu cầu Sản phẩm (Product Requirements Document)
├── timelines/
│   └── DD-MM-YYYY.md         # Kế hoạch & nhật ký tiến độ theo ngày
├── webapp/                   # Phân hệ Web (hiện ở giai đoạn UI/UX Prototype tĩnh HTML/CSS/JS)
│   ├── index.html            # Trang mặc định: Dashboard Học viên (hv-dash)
│   ├── css/
│   │   ├── main.css          # Design tokens & layout/components dùng chung toàn Web
│   │   └── *.css             # Stylesheet riêng cho từng màn hình đã redesign theo mockup mới
│   ├── js/
│   │   ├── app.js            # Điều hướng đa trang, chuyển vai trò (Role Switch), icon map, RBAC table
│   │   └── bao-cao.js        # Logic biểu đồ Chart.js cho trang báo cáo
│   ├── html/
│   │   ├── hv/               # 13 màn hình nghiệp vụ Học viên (+ index.html = 14 màn)
│   │   ├── gv/               # 16 màn hình Giảng viên & Cán bộ Quản lý Đào tạo (CBQL)
│   │   ├── ad/               # 6 màn hình Quản trị hệ thống
│   │   └── ld/               # 3 màn hình Báo cáo & Dashboard Lãnh đạo
│   ├── mockups/              # Ảnh thiết kế UI chuẩn phục vụ nâng cấp (Redesign)
│   └── public/               # Tài nguyên tĩnh nội bộ (logo trường, ảnh bìa khóa học)
└── mobile/                   # Phân hệ Mobile cho Học viên
    ├── index.html            # Prototype Mobile HTML/CSS/JS thuần (khung phone-shell 430px)
    ├── styles.css            # Stylesheet Mobile prototype
    ├── app.js                # Logic chuyển màn hình, lọc tab, đóng/mở chương bài học
    ├── mockup/               # 15 ảnh mockup chi tiết toàn bộ luồng Mobile Học viên
    └── lms-native/           # Thư mục dự phòng khởi tạo Mobile App thực tế (React Native/Expo hoặc Flutter)
```

> **Lưu ý quan trọng về hiện trạng:**
> 1. `webapp/` và `mobile/` hiện là **Static Prototypes** không dùng bundler. Không tự ý cài đặt framework/build tool đè lên thư mục prototype tĩnh trừ khi người dùng yêu cầu chuyển sang giai đoạn khởi tạo dự án MVP (Phase 1/2).
> 2. Script `tools/split_prototype.py` được nhắc tới trong `webapp/README.md` **không còn tồn tại trong repo**. Tuyệt đối không phụ thuộc vào script này; mọi hành vi dùng chung trên Web cần đặt trong `webapp/js/app.js` và CSS dùng chung đặt trong `webapp/css/main.css`.

---

## 3. Lệnh Chạy Thử & Môi trường Làm việc

- **Hệ điều hành & Shell:** Windows / Windows PowerShell 5.1.
  - Không dùng toán tử nối lệnh `&&` hoặc `||` của Bash trong PowerShell 5.1 (dùng `;` và kiểm tra `$LASTEXITCODE`).
  - Khi đọc/ghi file bằng PowerShell bắt buộc chỉ định `-Encoding UTF8` để không làm hỏng dấu tiếng Việt (ưu tiên dùng công cụ đọc/sửa file trực tiếp của Agent thay vì script shell).
- **Chạy thử Web Prototype (`webapp/`):**
  ```powershell
  python -m http.server 5501 --directory webapp
  # Mở http://127.0.0.1:5501 (khớp cấu hình .vscode/settings.json port 5501)
  ```
- **Chạy thử Mobile Prototype (`mobile/`):**
  ```powershell
  python -m http.server 4173 --directory mobile
  # Mở http://127.0.0.1:4173
  ```

---

## 4. Quy tắc Nghiệp vụ Cốt lõi Bắt buộc Tuân thủ (Domain Invariants)

Khi thiết kế giao diện, viết API, thiết kế CSDL hay viết logic xử lý, Agent phải đảm bảo các bất biến nghiệp vụ sau từ `docs/PRD.md`:

### 4.1. Mô hình 5 Vai trò & 4 Không gian Giao diện
- **5 Vai trò nghiệp vụ trong RBAC:** Học viên (`HV`), Giảng viên (`GV`), Cán bộ Quản lý Đào tạo (`CBQL`), Quản trị Hệ thống (`AD`), Lãnh đạo (`LD`).
- **4 Không gian điều hướng trên Web (`data-role`):**
  - `hv` → Học viên
  - `gv` → Dùng chung cho cả **Giảng viên** và **CBQL Đào tạo** (khi lên hệ thống thật phải ẩn/hiện các mục *Kế hoạch, Chi phí, Xét hoàn thành, Quản lý chứng chỉ, Khung năng lực* theo đúng quyền `GV` vs `CBQL`).
  - `ad` → Quản trị hệ thống
  - `ld` → Lãnh đạo

### 4.2. Kiểm soát Phạm vi Dữ liệu Đa cấp (`Data Scope`)
Mọi truy vấn danh sách, thống kê và thao tác ghi dữ liệu phải kiểm tra đồng thời **Quyền chức năng** và **Phạm vi đơn vị** (tránh lỗi lộ dữ liệu chéo giữa 42+ công ty thành viên TKV):
- `A` (*All*): Toàn hệ thống.
- `T` (*Tree*): Đơn vị của người dùng + toàn bộ đơn vị cấp dưới trong cây tổ chức.
- `O` (*Own*): Chỉ trong phạm vi đơn vị mình hoặc các lớp học được phân công phụ trách.
- `S` (*Self*): Chỉ dữ liệu của cá nhân đăng nhập.
- `—` (*None*): Từ chối truy cập.

### 4.3. Xác thực, Đồng bộ Nhân sự & ATTT Cấp độ 2
- **Đăng nhập kép (`FR-ADM-01`):** Hỗ trợ SSO qua `AD-Domain` cho mạng nội bộ và tài khoản `Cục bộ + MFA` cho đối tượng ngoài AD; khóa tạm thời khi đăng nhập sai vượt ngưỡng.
- **Đồng bộ `HR-TKV` (`FR-ADM-02`):** Các trường gốc đồng bộ từ HR-TKV (*Mã nhân viên, Họ tên, Đơn vị, Chức danh*) chỉ cho phép xem ở phía Học viên, không cho phép tự ý sửa trực tiếp.
- **Audit Log bất biến (`FR-ADM-06`):** Mọi sự kiện đăng nhập và thao tác thêm/sửa/xóa trên *Người dùng, Phân quyền, Lớp học, Điểm số, Xét hoàn thành, Chứng chỉ* đều phải ghi nhận Thời gian, Người thực hiện, Hành động, Đối tượng, IP và Kết quả (không có chức năng xóa/sửa log).

### 4.4. Quy tắc Đào tạo, Khảo thí & Chứng chỉ
- **Hình thức lớp học (`FR-CLS-02`):** Hỗ trợ `Online`, `Offline`, `Blended`; có kiểm tra khóa học/năng lực tiên quyết, giới hạn sĩ số kèm danh sách chờ (*Waitlist*) và cấu hình tỷ trọng hoàn thành linh hoạt (*Nội dung % + Điểm danh % + Bài kiểm tra % + Thi cuối khóa %*).
- **Ngân hàng đề & Phòng thi (`FR-EXM-01..04`):** Hỗ trợ 5 loại câu hỏi (*1 lựa chọn, Nhiều lựa chọn chấm từng phần, Đúng/Sai, Ghép đôi, Tự luận*). Phòng thi bắt buộc lưu đáp án tức thời chống mất bài khi rớt mạng, tự động nộp khi hết giờ và theo dõi cảnh báo vi phạm quy chế (*chuyển tab / rời cửa sổ* → cảnh báo / đình chỉ).
- **Xét hoàn thành & Chứng chỉ (`FR-EXM-06`):** Hệ thống tự động đối chiếu tiêu chí để đề xuất (`Đạt` / `Chưa đạt` / `Xem xét`), nhưng kết quả chính thức và việc phát hành chứng chỉ (`VBS-YYYY-XXXX`, có thời hạn hiệu lực như 24 tháng và hỗ trợ thu hồi) phải qua bước phê duyệt của `CBQL`.
- **Phạm vi Mobile (`FR-MOB`):** Ứng dụng Mobile chỉ tập trung cho vai trò **Học viên** với 5 tab cố định (*Trang chủ, Khóa học, Lịch, Thảo luận, Cá nhân*), ưu tiên thao tác gọn, thông báo nhắc lịch thi và khả năng học trong điều kiện sóng yếu.

---

## 5. Quy chuẩn Giao diện & Mã nguồn (Coding & UI Conventions)

### 5.1. Ngôn ngữ, Văn phong & Định dạng Dữ liệu
- **100% Tiếng Việt chuẩn thuật ngữ đào tạo doanh nghiệp:** Sử dụng nhất quán các thuật ngữ *Học viên, Giảng viên, CBQL, Đơn vị thành viên, Khung năng lực, Chuyên đề, Ca thi, Học liệu, Xét hoàn thành, Chứng chỉ*. Không trộn lẫn nhãn tiếng Anh trên UI.
- **Định dạng hiển thị:** Ngày tháng `DD/MM/YYYY`; giờ `HH:mm`; phân tách hàng nghìn bằng dấu chấm và thập phân bằng dấu phẩy theo chuẩn Việt Nam (ví dụ: `1.240`, `68,15%`); tìm kiếm chuỗi tiếng Việt dùng `.toLocaleLowerCase('vi')`.

### 5.2. Quy chuẩn cho `webapp/`
1. **Design Tokens (`webapp/css/main.css`):**
   - Bắt buộc tái sử dụng biến CSS có sẵn: `--brand` (`#1c498c`), `--brand-700`, `--brand-050`, `--accent` (`#D99A2B`), `--bg` (`#F4F6FB`), `--surface` (`#FFFFFF`), `--text`, `--muted`, `--faint`, `--border`, `--success`, `--warning`, `--danger`, `--radius` (`12px`), `--font` (`'Be Vietnam Pro'`).
   - Không hardcode mã màu mới lệch tông nhận diện VBS trừ các biểu đồ phân loại dữ liệu đặc thù.
2. **Cấu trúc trang & Điều hướng:**
   - Thẻ `<body>` phải khai báo đúng `data-role="hv|gv|ad|ld"` và `data-page="<page-id>"` để `webapp/js/app.js` kích hoạt đúng Role Switch và menu Sidebar.
   - Đường dẫn tương đối từ các file trong `webapp/html/<role>/*.html` tới tài nguyên chung luôn là `../../css/...`, `../../js/...`, `../../public/...` và về trang chủ là `../../index.html`.
   - Sử dụng tài nguyên nội bộ trong `webapp/public/` (như `logo-school-round.png`, `course-covers/*`) thay cho URL ảnh bên ngoài Internet để đảm bảo chạy tốt trong mạng Intranet TKV không có Internet.
3. **Quy tắc Redesign màn hình theo `webapp/mockups/`:**
   - Khi nâng cấp một màn hình sang thiết kế mới trong `webapp/mockups/`, tạo file CSS riêng theo tên màn hình tại `webapp/css/<ten-man-hinh>.css` (kế thừa token từ `main.css`).
   - Thay thế gọn gàng nội dung `<main class="main">` thay vì để tồn tại song song cả khối HTML cũ lẫn khối `.redesign` ẩn bằng `display:none!important`.
   - Giữ đồng nhất khung Topbar và Sidebar chuẩn của hệ thống (tránh tạo header/sidebar lệch cấu trúc như bản nháp cũ của `bao-cao.html`).

### 5.3. Quy chuẩn cho `mobile/`
- Duy trì kích thước khung chuẩn `--shell-w: min(100vw, 430px)` khi làm việc trên bản prototype `mobile/`.
- Mọi nút bấm tương tác cảm ứng phải đạt vùng chạm tối thiểu `40×40px`, có trạng thái `focus-visible`, thuộc tính `aria-label`, `aria-expanded` và `aria-hidden` đầy đủ khi chuyển màn hình.
- Khi khởi tạo ứng dụng thực tế trong `mobile/lms-native/`, giữ nguyên cấu trúc 5 tab điều hướng và đối chiếu từng màn hình với bộ 15 ảnh chuẩn trong `mobile/mockup/`.

---

## 6. Quy trình Làm việc của Agent (Workflow & Definition of Done)

Trước khi kết thúc một tác vụ phát triển tính năng hoặc chỉnh sửa giao diện, Agent cần thực hiện theo trình tự:

1. **Đối chiếu yêu cầu:** Xác định mã yêu cầu tương ứng trong `docs/PRD.md` (ví dụ `FR-LRN-03`, `FR-EXM-04`) và kiểm tra xem đã có ảnh thiết kế trong `webapp/mockups/` hoặc `mobile/mockup/` hay chưa.
2. **Kiểm tra phân quyền & phạm vi:** Đảm bảo màn hình/API đặt đúng phân hệ vai trò (`hv`, `gv`, `ad`, `ld`) và tuân thủ ma trận RBAC (`A/T/O/S/—`).
3. **Kiểm tra chất lượng giao diện & mã nguồn:**
   - Không lỗi hiển thị tiếng Việt (UTF-8), không vỡ bố cục ở cả màn hình Desktop (`1366px+`) và Mobile (`≤ 768px`, đóng/mở menu hamburger hoạt động bình thường).
   - Các liên kết điều hướng `[data-href]` và đường dẫn ảnh/CSS/JS hoạt động chính xác từ độ sâu thư mục hiện tại.
   - Đầy đủ trạng thái rỗng (*Empty state*), trạng thái lọc/tìm kiếm và phản hồi tương tác cơ bản.
4. **Cập nhật tài liệu:** Nếu có thay đổi về phạm vi nghiệp vụ, kiến trúc hoặc hoàn thành mốc công việc lớn, cập nhật đồng bộ vào `docs/PRD.md` (hoặc tài liệu kỹ thuật liên quan trong `docs/`) và ghi nhận tiến độ vào `timelines/`.

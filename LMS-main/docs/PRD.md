# Tài liệu Yêu cầu Sản phẩm (PRD)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Phiên bản:** 1.0
- **Ngày cập nhật:** 10/12/2026
- **Đơn vị thụ hưởng:** Trường Quản trị Kinh doanh Vinacomin (VBS) — Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)
- **Nền tảng mục tiêu:** Web Application (Responsive, đa vai trò) & Mobile Application (iOS / Android cho Học viên)
- **Cấp độ bảo mật mục tiêu:** An toàn thông tin cấp độ 2

---

## 1. Tổng quan & Bối cảnh Dự án

### 1.1. Bối cảnh nghiệp vụ
Trường Quản trị Kinh doanh Vinacomin (VBS) là đầu mối đào tạo, bồi dưỡng và sát hạch nguồn nhân lực cho toàn Tập đoàn TKV với quy mô hơn **5.000+ tài khoản thường xuyên** và **42+ đơn vị thành viên** (các công ty khai thác than hầm lò, lộ thiên, khoáng sản, điện lực, cơ khí...).

Đặc thù đào tạo của VBS — TKV bao gồm:
1. **Đào tạo & sát hạch bắt buộc theo quy định:** An toàn vệ sinh lao động (Nhóm 1–6), kỹ thuật thông gió hầm lò, phòng chống cháy nổ, cứu hộ mỏ, nâng bậc thợ — có yêu cầu khắt khe về tiến độ học, giám sát thi và thời hạn hiệu lực chứng chỉ.
2. **Bồi dưỡng quản trị & phát triển theo chức danh:** Quản trị kinh doanh, kỹ năng lãnh đạo, chuyển đổi số, văn hóa doanh nghiệp TKV gắn với **Khung năng lực theo chức danh**.
3. **Đa dạng hình thức tổ chức:** Trực tuyến (*Online*), Trực tiếp tại lớp/hiện trường (*Offline*) và Kết hợp (*Blended Learning*).
4. **Quản trị đào tạo tập trung đa cấp:** Kết nối xuyên suốt từ *Khảo sát nhu cầu đơn vị → Lập kế hoạch & ngân sách năm → Tổ chức lớp & ca thi → Xét hoàn thành & cấp chứng chỉ → Báo cáo KPI & hiệu quả chi phí (ROI) cho Lãnh đạo*.

### 1.2. Vấn đề cần giải quyết
- Chuẩn hóa toàn bộ quy trình đào tạo từ lập kế hoạch đến cấp chứng chỉ trên một nền tảng duy nhất thay cho quản lý phân tán qua file rời rạc.
- Giúp cán bộ, kỹ sư, công nhân tại các đơn vị mỏ ở xa có thể học tập linh hoạt trên Web và Điện thoại di động mà vẫn đảm bảo kiểm soát chất lượng học và thi nghiêm túc.
- Cung cấp số liệu thời gian thực theo từng đơn vị thành viên, chức danh và khoản mục chi phí cho Phòng Đào tạo và Ban Lãnh đạo.

---

## 2. Mục tiêu Sản phẩm & Chỉ số Thành công (KPIs)

| Nhóm mục tiêu | Chỉ số đo lường (Metrics) | Mục tiêu kỳ vọng |
| :--- | :--- | :--- |
| **Chuyển đổi số vận hành** | Tỷ lệ lớp học được quản lý trọn vòng đời trên hệ thống (Online, Blended, Offline) | 100% lớp đào tạo của VBS |
| **Hiệu quả học tập** | Tỷ lệ học viên hoàn thành khóa học đúng hạn; số giờ đào tạo bình quân/nhân sự | Tỷ lệ hoàn thành ≥ 80%; đạt chỉ tiêu ≥ 30 giờ/người/năm |
| **Chuẩn hóa năng lực** | Tỷ lệ nhân sự hoàn thành lộ trình đạt chuẩn theo khung năng lực chức danh | Theo dõi tự động 100% chức danh mục tiêu |
| **Khảo thí & Chứng chỉ** | Thời gian tổng hợp điểm, xét hoàn thành và phát hành chứng chỉ sau ca thi | Giảm ≥ 70% thời gian xử lý thủ công |
| **Trải nghiệm người dùng** | Mức độ hài lòng của học viên qua khảo sát sau đào tạo | Điểm đánh giá trung bình ≥ 4.5 / 5.0 |

---

## 3. Đối tượng Người dùng & Ma trận Phân quyền (RBAC)

### 3.1. Nhóm vai trò trên hệ thống
Hệ thống phục vụ **5 vai trò nghiệp vụ** (trên giao diện Web được tổ chức thành 4 không gian làm việc: *Học viên*, *Giảng viên / CBQL*, *Quản trị HT*, *Lãnh đạo*):

1. **Học viên (`HV`):** Cán bộ, kỹ sư, công nhân viên thuộc các đơn vị TKV (đồng bộ từ AD/HR-TKV) và học viên đối tác ngoài tập đoàn.
2. **Giảng viên (`GV`):** Giảng viên cơ hữu (nội bộ VBS/TKV) và giảng viên thỉnh giảng; phụ trách biên soạn học liệu, giảng dạy, ra đề, coi thi, điểm danh, chấm bài tự luận và giải đáp thảo luận.
3. **Cán bộ Quản lý Đào tạo (`CBQL`):** Chuyên viên Phòng Đào tạo VBS và cán bộ phụ trách đào tạo tại các công ty thành viên; quản lý kế hoạch năm, khảo sát nhu cầu, mở lớp, duyệt ghi danh, tổ chức ca thi, xét hoàn thành, quản lý chi phí và cấp chứng chỉ.
4. **Quản trị Hệ thống (`AD`):** Chuyên viên CNTT vận hành hệ thống; quản lý tài khoản, đồng bộ dữ liệu tổ chức, cấu hình RBAC, danh mục dùng chung, thang điểm, thông báo và giám sát nhật ký hệ thống (Audit Log).
5. **Lãnh đạo (`LD`):** Ban Giám hiệu VBS, Lãnh đạo Tập đoàn TKV và Lãnh đạo các đơn vị thành viên; theo dõi Dashboard tổng hợp, KPI đào tạo, tiến độ ngân sách/ROI và báo cáo so sánh giữa các đơn vị.

### 3.2. Phạm vi dữ liệu (Data Scope) & Ma trận RBAC cốt lõi
Quyền hạn được kiểm soát đồng thời theo **Chức năng × Vai trò × Phạm vi dữ liệu**:
- **`A` (All):** Toàn hệ thống (tất cả đơn vị).
- **`T` (Tree):** Đơn vị chủ quản và toàn bộ đơn vị cấp dưới trực thuộc.
- **`O` (Own Unit):** Chỉ trong phạm vi đơn vị/lớp học được phân công.
- **`S` (Self):** Chỉ dữ liệu cá nhân của chính người dùng.
- **`—` (None):** Không có quyền truy cập.

| Nhóm chức năng nghiệp vụ | Học viên | Giảng viên | CBQL Đào tạo | Quản trị HT | Lãnh đạo |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Xem & học khóa học | `S` | `O` | `T` | `A` | `T` |
| Đăng ký / hủy đăng ký lớp học | `S` | `—` | `T` | `A` | `—` |
| Quản lý lớp học | `—` | `O` | `T` | `A` | `—` |
| Quản lý nội dung & thư viện học liệu | `—` | `O` | `T` | `A` | `—` |
| Ngân hàng câu hỏi, tạo đề & tổ chức ca thi | `—` | `O` | `T` | `A` | `—` |
| Giám sát thi trực tuyến & chấm điểm | `—` | `O` | `T` | `A` | `—` |
| Điểm danh & nhập điểm quá trình | `—` | `O` | `T` | `A` | `—` |
| Xét hoàn thành & cấp / thu hồi chứng chỉ | `—` | `—` | `T` | `A` | `—` |
| Kế hoạch năm, chi phí & duyệt nhu cầu | `—` | `—` | `T` | `A` | `T` |
| Quản lý người dùng & danh mục tổ chức | `—` | `—` | `—` | `A` | `—` |
| Phân quyền (RBAC), cấu hình & Audit Log | `—` | `—` | `—` | `A` | `—` |
| Báo cáo thống kê & Dashboard KPI | `S` | `O` | `T` | `A` | `T` |

---

## 4. Luồng Nghiệp vụ Tổng thể (End-to-End Flow)

```mermaid
flowchart LR
    A["1. Khảo sát nhu cầu & Khung năng lực"] --> B["2. Kế hoạch đào tạo năm & Ngân sách"]
    B --> C["3. Mở lớp, gán Học liệu & Duyệt học viên"]
    C --> D["4. Học tập (Web/Mobile) & Điểm danh QR"]
    D --> E["5. Tổ chức Ca thi, Giám sát & Chấm điểm"]
    E --> F["6. Xét hoàn thành tự động & Cấp chứng chỉ"]
    F --> G["7. Khảo sát sau ĐT & Báo cáo KPI/ROI Lãnh đạo"]
```

---

## 5. Yêu cầu Chức năng Chi tiết (Functional Requirements)

> **Quy ước độ ưu tiên:**
> - **P0 (MVP - Bắt buộc giai đoạn 1):** Luồng lõi vận hành đào tạo, học tập, khảo thí, chứng chỉ và bảo mật cơ bản.
> - **P1 (Giai đoạn 2):** Lập kế hoạch năm, khảo sát nhu cầu, khung năng lực, quản lý chi phí, Mobile App đầy đủ & Dashboard KPI Lãnh đạo.
> - **P2 (Giai đoạn 3 - Nâng cao):** Gamification đổi thưởng, Proctoring AI/Webcam nâng cao, học Offline trên Mobile.

### 5.1. Phân hệ Xác thực, Người dùng & Quản trị Hệ thống (`FR-ADM`)

| Mã | Tên chức năng | Mô tả yêu cầu chi tiết | Ưu tiên |
| :--- | :--- | :--- | :---: |
| **FR-ADM-01** | Đăng nhập đa chế độ (AD SSO & Local + MFA) | - Hỗ trợ đăng nhập một lần (**SSO qua AD-Domain**) cho máy/tài khoản trong mạng nội bộ TKV.<br>- Hỗ trợ tài khoản cục bộ (ngoài AD) bắt buộc kèm **xác thực 2 lớp (MFA/OTP)**.<br>- Tự động khóa tạm thời tài khoản sau số lần đăng nhập sai quy định và ghi nhận vào Audit Log. | **P0** |
| **FR-ADM-02** | Quản lý người dùng & Đồng bộ HR-TKV | - Quản lý danh sách người dùng (Họ tên, Mã NV, Email, SĐT, Đơn vị, Chức danh, Vai trò, Nguồn `AD`/`Cục bộ`, Trạng thái `Hoạt động`/`Bị khóa`).<br>- Đồng bộ hồ sơ từ hệ thống **HR-TKV** (khóa chỉnh sửa trực tiếp với các trường do HR quản lý) và hỗ trợ nhập hàng loạt qua file Excel. | **P0** |
| **FR-ADM-03** | Quản lý danh mục dùng chung | - Quản lý cây tổ chức đa cấp (Tập đoàn → Trường/Công ty thành viên → Phòng ban/Công trường).<br>- Quản lý danh mục Chức danh, Chủ đề/Phân nhóm đào tạo và Danh mục khoản mục chi phí (hỗ trợ đồng bộ từ HR-TKV, import Excel hoặc nhập tay). | **P0** |
| **FR-ADM-04** | Quản trị phân quyền (RBAC) | - Giao diện cấu hình ma trận phân quyền trực quan theo *Vai trò × Chức năng × Phạm vi dữ liệu (`A/T/O/S/—`)*. | **P0** |
| **FR-ADM-05** | Thiết lập cấu hình hệ thống | - Tùy chỉnh nhận diện thương hiệu (Logo, màu chủ đạo, font chữ).<br>- Cấu hình thang điểm hệ thống (Thang 10 hoặc Thang 100, ngưỡng điểm đạt mặc định, quy tắc làm tròn).<br>- Bật/tắt mẫu thông báo & email tự động theo sự kiện (Duyệt đăng ký, Nhắc lịch thi, Cấp chứng chỉ, Khảo sát sau đào tạo). | **P1** |
| **FR-ADM-06** | Nhật ký hệ thống (Audit Log) | - Ghi vết toàn bộ sự kiện đăng nhập và thao tác thêm/sửa/xóa dữ liệu nhạy cảm (Người dùng, Lớp học, Phân quyền, Chấm điểm, Chứng chỉ) kèm Thời gian, Tài khoản, Đối tượng tác động, Địa chỉ IP và Kết quả.<br>- Cho phép lọc theo nhóm danh mục và xuất file log phục vụ kiểm toán ATTT. | **P0** |

---

### 5.2. Phân hệ Chương trình, Khung năng lực & Kế hoạch Đào tạo (`FR-PLN`)

| Mã | Tên chức năng | Mô tả yêu cầu chi tiết | Ưu tiên |
| :--- | :--- | :--- | :---: |
| **FR-PLN-01** | Chủ đề, Chương trình & Chuyên đề | - Phân nhóm cây chương trình đào tạo (ví dụ: *An toàn & kỹ thuật mỏ*, *Quản trị & kinh doanh*, *Kỹ năng mềm*, *Chính trị & văn hóa DN*).<br>- Gắn chủ đề vào chương trình (*Sát hạch định kỳ*, *Nâng bậc thợ*...) và quản lý trạng thái sử dụng (`Đang dùng`, `Nháp`). | **P0** |
| **FR-PLN-02** | Khung năng lực & Lộ trình chức danh | - Định nghĩa bộ năng lực yêu cầu cho từng Chức danh (nhóm *Chuyên môn*, *Kỹ năng mềm*, *Bắt buộc*) theo thang cấp độ `1–5`.<br>- Ánh xạ từng năng lực với các khóa học tương ứng để hình thành **Lộ trình học tập theo chức danh** và tự động tính % đạt chuẩn chức danh của từng học viên. | **P1** |
| **FR-PLN-03** | Khảo sát nhu cầu đào tạo | - Tạo biểu mẫu khảo sát định kỳ (câu hỏi 1 lựa chọn, nhiều lựa chọn, nhập số, tự luận) gửi tới tất cả hoặc một nhóm đơn vị thành viên.<br>- Theo dõi tiến độ phản hồi của các đơn vị (`x/42 đơn vị`) và tổng hợp thành danh sách nhu cầu đề xuất. | **P1** |
| **FR-PLN-04** | Kế hoạch đào tạo năm & Duyệt nhu cầu | - Lập kế hoạch đào tạo năm chia theo Quý, Chương trình, Chỉ tiêu số lớp, Ngân sách phân bổ và theo dõi tiến độ thực hiện (*Đúng tiến độ, Đang chạy, Chậm, Chưa bắt đầu*).<br>- Luồng trình phê duyệt kế hoạch năm và tiếp nhận/phê duyệt các đề xuất mở lớp phát sinh từ đơn vị thành viên. | **P1** |
| **FR-PLN-05** | Quản lý chi phí đào tạo | - Ghi nhận và tổng hợp chi phí theo từng lớp học và khoản mục (*Chi phí giảng viên*, *Học liệu & thiết bị*, *Địa điểm & chi phí khác*).<br>- Tự động tính tỷ lệ giải ngân so với kế hoạch, chi phí bình quân/học viên, chi phí/giờ học và xuất báo cáo tài chính đào tạo. | **P1** |
| **FR-PLN-06** | Quản lý đội ngũ giảng viên | - Quản lý hồ sơ giảng viên *Nội bộ* và *Thỉnh giảng*, lĩnh vực chuyên môn, lịch giảng dạy, thống kê số lớp/học viên đã dạy và điểm đánh giá trung bình từ học viên. | **P1** |

---

### 5.3. Phân hệ Quản lý Học liệu & Tổ chức Lớp học (`FR-CLS`)

| Mã | Tên chức năng | Mô tả yêu cầu chi tiết | Ưu tiên |
| :--- | :--- | :--- | :---: |
| **FR-CLS-01** | Thư viện nội dung & Học liệu số | - Upload, phân loại và tái sử dụng học liệu theo đơn vị hoặc chia sẻ chung: **Video bài giảng**, gói chuẩn **SCORM 1.2 / SCORM 2004**, **PDF**, **Slide/Office**, tệp bài tập mẫu (`.zip`). | **P0** |
| **FR-CLS-02** | Khởi tạo & Cấu hình lớp học | - Thiết lập thông tin lớp: Mã lớp, Khóa học gốc, Tên lớp, Hình thức (*Trực tuyến / Trực tiếp / Kết hợp*), Đơn vị tổ chức, Giảng viên, Thời gian mở–đóng, Hạn đăng ký, Sĩ số tối đa và chế độ **Danh sách chờ (Waitlist)**.<br>- Cấu hình **Điều kiện tiên quyết**: yêu cầu đã hoàn thành khóa học trước hoặc đạt cấp độ năng lực đầu vào.<br>- Cấu hình **Trọng số & Tiêu chí hoàn thành**: tỷ trọng % giữa Nội dung bài giảng, Điểm danh, Bài kiểm tra và Thi cuối khóa. | **P0** |
| **FR-CLS-03** | Ghi danh & Phê duyệt đăng ký | - Hỗ trợ 3 phương thức ghi danh: (1) Gán bắt buộc theo danh sách đơn vị/chức danh hoặc import Excel; (2) Học viên tự đăng ký tự do; (3) Học viên đăng ký và chờ CBQL phê duyệt.<br>- Cảnh báo số lượng đăng ký chờ duyệt ngay trên Dashboard Giảng viên/CBQL. | **P0** |
| **FR-CLS-04** | Điểm danh lớp học (QR & Thủ công) | - Phục vụ các buổi học *Offline* và *Blended*: Giảng viên tạo **Mã QR điểm danh** theo buổi học hoặc cập nhật trạng thái thủ công (*Có mặt*, *Đi muộn*, *Vắng*), đồng bộ trực tiếp vào bảng xét điều kiện hoàn thành. | **P1** |

---

### 5.4. Phân hệ Học tập, Tương tác & Gamification cho Học viên (`FR-LRN`)

| Mã | Tên chức năng | Mô tả yêu cầu chi tiết | Ưu tiên |
| :--- | :--- | :--- | :---: |
| **FR-LRN-01** | Dashboard Học viên | - Tổng hợp nhanh số khóa đang học, tiến độ trung bình, số bài thi sắp diễn ra (kèm cảnh báo đếm ngược ngày thi), điểm kinh nghiệm & thứ hạng.<br>- Hiển thị danh sách *"Tiếp tục học"* đúng bài đang dở, bảng lịch học/thi trong tháng và biểu đồ % hoàn thành **Lộ trình theo chức danh**. | **P0** |
| **FR-LRN-02** | Danh mục khóa học & Đăng ký | - Tra cứu khóa học theo từ khóa, lọc theo Trạng thái (*Đang học, Hoàn thành, Mở đăng ký, Chưa đăng ký, Bắt buộc, Quá hạn*) và Hình thức (*Online / Offline*), chuyển đổi chế độ xem Lưới / Danh sách.<br>- Trang Chi tiết khóa học cung cấp mục tiêu, đề cương chương/bài, giảng viên, thời lượng, điều kiện hoàn thành và thao tác Đăng ký. | **P0** |
| **FR-LRN-03** | Trình học bài giảng (Course Player) | - Phát Video bài giảng, gói SCORM, đọc tài liệu PDF/Slide ngay trên trình duyệt.<br>- Cây mục lục chương/bài học hiển thị trạng thái từng học liệu; hỗ trợ **mở khóa tuần tự** (hoàn thành chương/bài trước mới mở nội dung kế tiếp) và kiểm soát tiến độ xem thực tế.<br>- Tích hợp các tab ngay dưới bài giảng: *Nội dung tóm tắt*, *Tài liệu tải về*, *Thảo luận bài học* và *Ghi chú cá nhân*. | **P0** |
| **FR-LRN-04** | Làm & nộp Bài tự luận / Bài tập | - Hỗ trợ bài tự luận nhiều câu hỏi có thang điểm riêng từng câu; cho phép gõ trực tiếp bằng trình soạn thảo văn bản (Rich Text) hoặc kéo–thả file đính kèm (`PDF`, `DOC`, `DOCX`, tối đa 20MB).<br>- Tự động lưu nháp (*Auto-save draft*) kèm mốc thời gian, kiểm soát hạn nộp và xem nhận xét/điểm chấm của giảng viên. | **P0** |
| **FR-LRN-05** | Lịch học & Thi cá nhân | - Hiển thị lịch tổng hợp các ca thi trực tuyến, buổi học trực tiếp (kèm phòng học) và lịch khảo sát dưới dạng Lịch Tháng, Tuần hoặc Danh sách sự kiện sắp tới. | **P0** |
| **FR-LRN-06** | Thảo luận, Khảo sát & Thông báo | - **Thảo luận & Hỏi đáp:** Đặt câu hỏi theo lớp/bài giảng, bình luận trả lời (gắn nhãn nổi bật cho câu trả lời của Giảng viên), tương tác thích (Like) và thống kê Chủ đề nổi bật.<br>- **Khảo sát sau đào tạo:** Đánh giá sao, mức độ phù hợp công việc và góp ý cải thiện (hỗ trợ chế độ ẩn danh).<br>- **Trung tâm thông báo:** Thông báo in-app (và email) khi được duyệt lớp, sắp đến giờ thi, giảng viên phản hồi câu hỏi hoặc được cấp chứng chỉ mới. | **P1** |
| **FR-LRN-07** | Xếp hạng, Huy hiệu & Đổi điểm (Gamification) | - Tích lũy **Điểm kinh nghiệm (XP)** khi hoàn thành bài học, đạt điểm thi cao, chuyên cần.<br>- Bảng xếp hạng học tập theo *Tháng / Quý / Năm* trong phạm vi đơn vị, bộ sưu tập Huy hiệu (*Hoàn thành, Điểm cao, Chuyên cần, Top 5*) và danh mục đổi điểm nhận phần thưởng/khóa học tự chọn. | **P2** |

---

### 5.5. Phân hệ Khảo thí, Giám sát Thi & Chứng chỉ (`FR-EXM`)

| Mã | Tên chức năng | Mô tả yêu cầu chi tiết | Ưu tiên |
| :--- | :--- | :--- | :---: |
| **FR-EXM-01** | Ngân hàng câu hỏi & Sinh đề tự động | - Quản lý câu hỏi theo chuyên đề, gắn mức độ khó (*Dễ, Trung bình, Khó*) và điểm số.<br>- Hỗ trợ **5 loại câu hỏi:** Trắc nghiệm 1 lựa chọn, Nhiều lựa chọn (hỗ trợ chấm điểm từng phần), Đúng/Sai, Ghép đôi, và Tự luận (chấm thủ công).<br>- Công cụ sinh mã đề thi tự động theo ma trận số lượng câu và độ khó, xáo trộn thứ tự câu hỏi/đáp án. | **P0** |
| **FR-EXM-02** | Quản lý chuyên đề & Tổ chức ca thi | - Tạo các đợt sát hạch gồm nhiều ca thi theo khung giờ quy định, gán mã đề, phân bổ danh sách thí sinh dự thi và theo dõi sĩ số dự thi / tỷ lệ đạt của từng ca. | **P0** |
| **FR-EXM-03** | Phòng làm bài thi trực tuyến | - Giao diện thi tập trung: Đồng hồ đếm ngược thời gian làm bài, bảng danh sách câu hỏi phân màu trạng thái (*Chưa trả lời, Đã trả lời, Đang xem, Đánh dấu cần xem lại*), nút báo lỗi câu hỏi.<br>- Lưu đáp án tức thời về máy chủ sau mỗi thao tác chọn để có thể khôi phục bài làm nếu mất kết nối; **tự động thu bài ngay khi hết giờ**. | **P0** |
| **FR-EXM-04** | Giám sát thi trực tuyến (Proctoring) | - Màn hình giám sát thời gian thực cho Giảng viên/Cán bộ coi thi: thống kê số thí sinh *Đang làm bài*, *Đã nộp*, *Cảnh báo vi phạm*, *Bị đình chỉ*.<br>- Ghi nhận tự động các hành vi vi phạm quy chế trên trình duyệt (chuyển tab, thu nhỏ/rời cửa sổ thi), đếm số lần vi phạm và cho phép giám thị (hoặc quy tắc tự động) **đình chỉ bài thi** khi vượt ngưỡng cho phép. | **P1** |
| **FR-EXM-05** | Chấm điểm & Xem kết quả bài thi | - Tự động chấm điểm phần câu hỏi khách quan ngay sau khi nộp; luồng chấm tay cho câu hỏi tự luận.<br>- Trang Kết quả bài thi hiển thị tổng điểm, tỷ lệ %, xếp loại (*Xuất sắc/Giỏi/Khá/Đạt/Chưa đạt*), thời gian làm bài và chi tiết đáp án đúng/sai kèm lời giải thích (khi ca thi cho phép xem lại). | **P0** |
| **FR-EXM-06** | Xét hoàn thành & Quản lý chứng chỉ | - **Xét hoàn thành:** Đối chiếu tự động *Tiến độ học + Điểm danh + Điểm thi* với tiêu chí lớp học để đề xuất trạng thái (*Đạt / Chưa đạt / Xem xét*); CBQL rà soát và phê duyệt.<br>- **Chứng chỉ:** Thiết kế mẫu chứng chỉ động của VBS, cấu hình thời hạn hiệu lực (ví dụ: 24 tháng), cấp chứng chỉ hàng loạt với mã định danh duy nhất (`VBS-YYYY-XXXX`), cho phép học viên xem/tải PDF và hỗ trợ thu hồi chứng chỉ khi cần. | **P0** |

---

### 5.6. Phân hệ Báo cáo Quản trị & Dashboard Lãnh đạo (`FR-RPT`)

| Mã | Tên chức năng | Mô tả yêu cầu chi tiết | Ưu tiên |
| :--- | :--- | :--- | :---: |
| **FR-RPT-01** | Dashboard tổng hợp Lãnh đạo | - Cập nhật thời gian thực theo Quý / Năm: Tổng số lớp, Lượt học viên, Chứng chỉ đã cấp, Tổng chi phí thực hiện (% kế hoạch năm) kèm tăng trưởng cùng kỳ (`YoY`).<br>- Biểu đồ so sánh *Kế hoạch vs Thực hiện* theo tháng, cơ cấu hình thức đào tạo (*Online / Blended / Offline*) và bảng xếp hạng đơn vị tiêu biểu. | **P1** |
| **FR-RPT-02** | Báo cáo KPI đào tạo & ROI | - Theo dõi bộ chỉ số chiến lược: *Giờ đào tạo bình quân/người*, *Tỷ lệ nhân sự đạt chuẩn chức danh*, *Chi phí bình quân/giờ học*, *Điểm hài lòng học viên*, và phân tích *Ngân sách vs Số học viên đạt chuẩn (ROI đào tạo)*. | **P1** |
| **FR-RPT-03** | Báo cáo chi tiết theo Đơn vị & Học viên | - So sánh kết quả đào tạo giữa các công ty thành viên TKV (số lớp, lượt học viên, tỷ lệ hoàn thành, số chứng chỉ, chi phí).<br>- Phân tích phổ điểm năng lực (*Xuất sắc, Giỏi, Khá, Trung bình, Yếu*), top khóa học phổ biến, biểu đồ hoạt động học tập theo ngày và xuất báo cáo định dạng **Excel / PDF**. | **P0** |

---

## 6. Yêu cầu Ứng dụng Di động — LMS Mobile (`FR-MOB`)

Ứng dụng di động dành riêng cho vai trò **Học viên** trên iOS và Android, đồng bộ dữ liệu tức thời với nền tảng Web:

1. **Điều hướng 5 phân mục chính (Bottom Navigation):** *Trang chủ*, *Khóa học*, *Lịch*, *Thảo luận*, *Cá nhân*.
2. **Quản lý & Học khóa học trên di động:**
   - Lọc nhanh khóa học theo trạng thái (*Tất cả, Đang học, Chưa bắt đầu, Đã hoàn thành, Quá hạn*), tìm kiếm, sắp xếp và lưu dấu (Bookmark) khóa học.
   - Xem đề cương chương/bài đóng mở linh hoạt, học Video bài giảng, đọc Slide/PDF trực tiếp trong ứng dụng, tải tài liệu tham khảo.
3. **Lịch học, Bài tập, Làm bài thi & Thảo luận trên Mobile:**
   - Xem lịch học & lịch thi theo ngày, nhận **Push Notification** nhắc lịch thi và hạn nộp bài.
   - Xem chi tiết bài tập, đính kèm tệp/ảnh nộp bài và tra cứu điểm nhận xét.
   - Tham gia làm bài kiểm tra / bài thi trắc nghiệm trên giao diện tối ưu cảm ứng và xem kết quả sau khi nộp.
   - Đọc chủ đề thảo luận của lớp, đặt câu hỏi mới và phản hồi ngay trên điện thoại.
4. **Hỗ trợ khu vực kết nối mạng yếu (P2):** Cho phép tải trước tài liệu PDF/Video bài giảng được cấp phép để xem ngoại tuyến và tự động đồng bộ tiến độ khi thiết bị có kết nối trở lại.

---

## 7. Yêu cầu Phi chức năng & An toàn Thông tin (NFR)

### 7.1. An toàn thông tin (Tuân thủ ATTT Cấp độ 2)
- **Xác thực & Phiên làm việc:** Hỗ trợ giao thức LDAP/AD hoặc OIDC/SAML2 cho SSO nội bộ TKV; TOTP/Email-SMS OTP cho MFA tài khoản cục bộ; mã hóa mật khẩu cục bộ bằng Argon2/bcrypt; tự động hết hạn phiên (Session Timeout) và thu hồi Refresh Token.
- **Kiểm soát truy cập:** Bắt buộc kiểm tra phân quyền RBAC và phạm vi dữ liệu (`A/T/O/S`) ở tầng Backend API trên mọi truy vấn (tránh lỗi IDOR giữa các đơn vị thành viên).
- **Mã hóa & Bảo vệ dữ liệu:** Toàn bộ kết nối truyền tải qua `HTTPS/TLS 1.2+`; tệp học liệu và đề thi lưu trữ trên Object Storage riêng tư, cấp quyền truy cập qua Signed URL có thời hạn ngắn.
- **Nhật ký & Sao lưu:** Lưu trữ Audit Log tối thiểu 12–24 tháng (không cho phép xóa/sửa từ giao diện quản trị); sao lưu cơ sở dữ liệu tự động hàng ngày với quy trình khôi phục thảm họa định kỳ.

### 7.2. Hiệu năng & Khả năng mở rộng
- **Chịu tải ca thi tập trung:** Đảm bảo tối thiểu **500–1.000 thí sinh làm bài thi đồng thời** với thời gian phản hồi lưu đáp án `< 300ms` (p95) và không mất bài làm khi rớt mạng chập chờn.
- **Phát Video bài giảng:** Hỗ trợ chuyển mã và phát luồng **HLS Adaptive Bitrate** để học mượt trên cả mạng nội bộ và mạng di động 4G.
- **Thời gian tải trang:** Thời gian phản hồi các trang Dashboard và danh sách `< 2 giây` với quy mô dữ liệu `> 10.000` người dùng và hàng trăm nghìn bản ghi lịch sử học tập.

### 7.3. Khả năng tương thích
- **Web App:** Tương thích tốt trên Chrome, Edge, Safari, Firefox (2 phiên bản chính gần nhất); giao diện Responsive hỗ trợ màn hình Desktop (`1366px–1920px+`), Tablet và Mobile Browser.
- **Mobile App:** Hỗ trợ iOS `15+` và Android `10+`.

---

## 8. Lộ trình Triển khai Đề xuất (Release Roadmap)

| Giai đoạn | Mục tiêu trọng tâm | Hạng mục bàn giao chính |
| :--- | :--- | :--- |
| **Phase 0**<br>*Chuẩn hóa Thiết kế & SRS* | Thống nhất 100% UI/UX & quy tắc nghiệp vụ với VBS | - Hoàn thiện nốt các màn hình Web & Mobile theo bộ Mockup mới.<br>- Dọn lại cấu trúc Prototype dùng chung, chốt SRS, ERD & API Spec. |
| **Phase 1**<br>*MVP Core LMS & Khảo thí (P0)* | Đưa vào vận hành luồng đào tạo & thi trực tuyến cốt lõi trên Web | - Đăng nhập AD-SSO + Local/MFA, đồng bộ người dùng & cây đơn vị, RBAC, Audit Log.<br>- Quản lý học liệu (Video/SCORM/PDF), mở lớp, ghi danh/duyệt đăng ký.<br>- Học bài giảng, nộp bài tự luận, ngân hàng đề, tổ chức ca thi, xét hoàn thành, cấp chứng chỉ PDF & báo cáo cơ bản. |
| **Phase 2**<br>*Quản trị Chiến lược & Mobile App (P1)* | Số hóa toàn diện công tác kế hoạch của VBS & mở rộng trải nghiệm di động | - Khung năng lực theo chức danh, khảo sát nhu cầu 42+ đơn vị, kế hoạch đào tạo năm, quản lý chi phí & giảng viên.<br>- Điểm danh QR, giám sát thi trực tuyến (Proctoring), thảo luận & khảo sát sau đào tạo.<br>- Phát hành ứng dụng **LMS Mobile** (iOS/Android) và bộ **Dashboard Lãnh đạo & KPI/ROI**. |
| **Phase 3**<br>*Tối ưu & Thông minh hóa (P2)* | Gia tăng gắn kết học viên & tự động hóa chuyên sâu | - Hệ thống Gamification (XP, Huy hiệu, Đổi thưởng).<br>- Học Offline trên Mobile cho khu vực mỏ sóng yếu.<br>- Cảnh báo tái đào tạo chứng chỉ an toàn sắp hết hạn & Trợ lý AI hỏi đáp học liệu / hỗ trợ sinh câu hỏi thi. |

---

## 9. Các Giả định & Điểm mở cần xác nhận (Open Questions)

1. **Phương thức tích hợp với AD-Domain & HR-TKV:** Hệ thống sẽ kết nối trực tiếp với Active Directory / API của HR-TKV qua mạng WAN nội bộ Tập đoàn, hay đồng bộ định kỳ qua cổng trung gian / file xuất chuẩn?
2. **Hạ tầng triển khai:** Hệ thống dự kiến đặt tại Trung tâm dữ liệu nội bộ (On-Premise Data Center của TKV/VBS) hay thuê hạ tầng Private Cloud trong nước đáp ứng chuẩn ATTT Cấp độ 2?
3. **Giá trị pháp lý của Chứng chỉ điện tử:** Chứng chỉ PDF xuất từ hệ thống (`VBS-YYYY-XXXX`) chỉ dùng tra cứu nội bộ kèm mã QR xác thực, hay cần tích hợp **Chữ ký số tổ chức (HSM/USB Token)** của Trường VBS?
4. **Quy định chống tua Video / SCORM:** Đối với các khóa huấn luyện an toàn lao động bắt buộc, có yêu cầu khóa thanh tua nhanh (chỉ cho tua lại phần đã xem) và bắt buộc đạt 100% thời lượng xem mới mở bài thi cuối khóa hay không?
5. **Phạm vi giám sát thi (Proctoring):** Ở giai đoạn đầu chỉ cần bắt sự kiện rời tab/thoát toàn màn hình trên trình duyệt, hay bắt buộc thu luồng hình ảnh Webcam của thí sinh trong suốt ca thi?

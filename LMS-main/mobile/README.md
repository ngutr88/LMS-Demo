# E-Learning VBS (TKV) — Prototype LMS Mobile (Học viên)

Prototype hoàn chỉnh **16 màn hình & hộp thoại** cùng **5 phân mục điều hướng cố định (`.bottom-nav`)** cho vai trò **Học viên** của Trường Quản trị Kinh doanh Vinacomin (VBS) — Tập đoàn TKV, dựng 100% bằng HTML5, CSS3 và Vanilla JavaScript thuần (không dùng bundler, không gọi bất kỳ CDN hay tài nguyên ngoài Internet nào).

## Chạy thử

Mở trực tiếp `index.html` trên trình duyệt hoặc chạy máy chủ HTTP tĩnh:

```powershell
python -m http.server 4173 --directory "d:\LMS-main\LMS-main\mobile"
```

Truy cập `http://127.0.0.1:4173` (khung chuẩn `--shell-w: min(100vw, 430px)`).

## Bảng ánh xạ 5 Tab & 16 Hash Routes

| STT | Màn hình nghiệp vụ | Hash Route | Mockup tham chiếu |
| :-: | :--- | :--- | :--- |
| 1 | **Tab 1 — Trang chủ** (Tiếp tục học, nhắc ca thi, khung năng lực, lối tắt) | `#trang-chu` | Luồng tổng quan VBS–TKV |
| 2 | **Tab 2 — Danh sách khóa học** (Tìm kiếm tiếng Việt, lọc 5 trạng thái, sắp xếp, Empty state) | `#khoa-hoc` | `KhoaHoc.png`, `screen1.jpg` |
| 3 | **Chi tiết khóa học** (Đóng/mở chương, mở rộng tất cả, bookmark, 4 tab con) | `#chi-tiet-khoa-hoc` | `KhoaHoc_ChiTietKhoaHoc.png`, `screen1_to_screen2.jpg` |
| 4 | **Xem tài liệu / Bài giảng** (Slide/PDF 20 trang, thu phóng, đánh dấu trang, Video HLS) | `#xem-tai-lieu` | `XemTaiLieu.png` |
| 5 | **Tab 3 — Lịch học & thi** (Chế độ Ngày/Tuần/Tháng, lọc Lịch thi, timeline theo giờ) | `#lich-hoc` | `LichHoc.png` |
| 6 | **Chi tiết lịch** (Bottom sheet địa điểm/link học/phòng thi, vào lớp/phòng thi) | `#chi-tiet-lich` | `LichHoc_ChiTietLich.png` |
| 7 | **Chi tiết bài tập & nộp bài** (Tài liệu hướng dẫn, đính kèm tệp, thuyết minh, lưu nháp) | `#chi-tiet-bai-tap` | `BaiTap_ChiTietBaiTap.png` |
| 8 | **Kết quả bài tập** (Điểm chấm `8,5/10`, nhận xét giảng viên, tệp phản hồi, nộp lại) | `#ket-qua-bai-tap` | `BaiTap_KetQuaBaiTap.png` |
| 9 | **Chi tiết bài thi** (Quy định chống chuyển tab, điều kiện dự thi, mã phòng `VBS2026`) | `#chi-tiet-bai-thi` | `BaiThi_ChiTietBaiThi.png` |
| 10 | **Phòng làm bài thi cảm ứng** (Đếm ngược thời gian thực, chọn đáp án lưu tức thời, đánh dấu câu, bảng 40 câu) | `#lam-bai-thi` | `BaiThi_ChiTietBaiThi_LamBai.png` |
| 11 | **Xác nhận nộp bài thi** (Thống kê Đã làm / Chưa làm / Đánh dấu xem lại, cảnh báo) | `#xac-nhan-nop-bai` | `Bai Thi_KetQuaBaiThi.png` |
| 12 | **Kết quả bài thi** (Điểm số, tỷ lệ đúng, thời gian làm, xem lại đáp án & giải thích) | `#ket-qua-bai-thi` | `FR-EXM-05` & `Bai Thi_KetQuaBaiThi.png` |
| 13 | **Tab 4 — Danh sách thảo luận** (Tìm kiếm, lọc Ghim / Chưa trả lời / Khóa học) | `#thao-luan` | `ThaoLuan.png` |
| 14 | **Chi tiết thảo luận** (Phản hồi nổi bật Giảng viên, bấm Thích, gửi bình luận mới) | `#chi-tiet-thao-luan` | `ThaoLuan_ChiTietThaoLuan.png` |
| 15 | **Tạo câu hỏi mới** (Chọn khóa học/bài học, đếm ký tự, gắn thẻ, đính kèm tệp, đăng bài) | `#tao-cau-hoi` | `ThaoLuan_TaoCauHoi.png` |
| 16 | **Tab 5 — Cá nhân** (Hồ sơ đồng bộ `HR-TKV` chỉ xem, chứng chỉ `VBS-YYYY-XXXX`, Quét QR điểm danh, tải ngoại tuyến) | `#ca-nhan` | `FR-MOB`, `FR-ADM-02`, `FR-EXM-06` |

## Chuẩn Kỹ thuật & Trợ năng

- **Vùng chạm cảm ứng:** Mọi phần tử tương tác đạt tối thiểu `>= 40×40px`, hiển thị rõ `:focus-visible`.
- **Trợ năng (A11y):** Cập nhật đầy đủ `aria-hidden`, `aria-expanded`, `aria-pressed`, `aria-current="page"`, `aria-label` và lịch sử nút Quay lại (`←`) trên mọi màn hình con.
- **Chuẩn dữ liệu tiếng Việt VBS–TKV:** UTF-8 sạch sẽ, ngày `DD/MM/YYYY`, giờ `HH:mm`, số chuẩn Việt Nam (`1.240`, `8,5`), tìm kiếm tiếng Việt `.toLocaleLowerCase('vi')`.

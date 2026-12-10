# Thiết kế Cơ sở Dữ liệu & Sơ đồ Thực thể (DATABASE & ERD)
## Hệ thống Quản lý Đào tạo Trực tuyến — E-Learning VBS (TKV)

- **Hệ quản trị CSDL:** PostgreSQL 16+
- **Chuẩn khóa chính:** `UUID` (ưu tiên UUIDv7 sắp xếp theo thời gian để tối ưu B-Tree index)
- **Chuẩn thời gian:** Tất cả cột thời gian dùng kiểu `TIMESTAMPTZ` (lưu UTC, hiển thị múi giờ `Asia/Ho_Chi_Minh` `UTC+7`)
- **Xóa mềm (Soft Delete):** Áp dụng cột `deleted_at TIMESTAMPTZ NULL` cho các danh mục, người dùng, khóa học, lớp học để bảo toàn lịch sử đào tạo & kiểm toán.

---

## 1. Sơ đồ Quan hệ Thực thể Tổng quát (ERD)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATIONS : "parent_id"
    ORGANIZATIONS ||--o{ USERS : "belongs_to"
    POSITIONS ||--o{ USERS : "holds"
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "grants"
    ROLES ||--o{ ROLE_PERMISSIONS : "has_scope"

    POSITIONS ||--o{ POSITION_COMPETENCIES : "requires"
    COMPETENCIES ||--o{ POSITION_COMPETENCIES : "mapped_to"
    COMPETENCIES ||--o{ COMPETENCY_COURSES : "fulfilled_by"

    PROGRAMS ||--o{ COURSES : "contains"
    COURSES ||--o{ COURSE_CHAPTERS : "structured_in"
    COURSE_CHAPTERS ||--o{ LESSONS : "contains"
    LESSONS ||--o{ LESSON_MATERIALS : "attaches"
    MATERIALS ||--o{ LESSON_MATERIALS : "reused_in"

    COURSES ||--o{ CLASSES : "instantiated_as"
    ANNUAL_PLAN_ITEMS ||--o{ CLASSES : "planned_by"
    CLASSES ||--o{ CLASS_ENROLLMENTS : "enrolls"
    USERS ||--o{ CLASS_ENROLLMENTS : "studies"
    CLASSES ||--o{ CLASS_COSTS : "incurs"
    CLASSES ||--o{ ATTENDANCE_SESSIONS : "schedules"
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : "tracks"

    CLASS_ENROLLMENTS ||--o{ LESSON_PROGRESS : "records"
    CLASS_ENROLLMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : "submits"
    CLASS_ENROLLMENTS ||--o{ EXAM_ATTEMPTS : "takes"
    CLASS_ENROLLMENTS ||--o| COMPLETION_REVIEWS : "evaluated_in"
    COMPLETION_REVIEWS ||--o| CERTIFICATES : "issues"

    EXAM_PAPERS ||--o{ EXAM_SESSIONS : "used_in"
    EXAM_SESSIONS ||--o{ EXAM_ATTEMPTS : "hosts"
    EXAM_ATTEMPTS ||--o{ EXAM_ANSWERS : "stores"
    EXAM_ATTEMPTS ||--o{ PROCTOR_EVENTS : "logs_violations"
```

---

## 2. Đặc tả Chi tiết các Nhóm Bảng (Schema Specification)

### 2.1. Phân hệ Tổ chức, Người dùng & Phân quyền (`IAM & Org`)

#### 1. `organizations` (Cây đơn vị Tập đoàn TKV & 42+ đơn vị thành viên)
| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Định danh đơn vị |
| `code` | `VARCHAR(32)` | `UNIQUE, NOT NULL` | Mã đơn vị (`TKV`, `VBS`, `HL`, `NB`, `CS`...) |
| `name` | `VARCHAR(255)` | `NOT NULL` | Tên đơn vị (*Công ty Than Hà Lầm*, *Trường QTKD Vinacomin*...) |
| `parent_id` | `UUID` | `FK -> organizations(id)` | Đơn vị cấp trên (`NULL` với Tập đoàn TKV) |
| `materialized_path` | `VARCHAR(512)` | `NOT NULL, INDEX` | Đường dẫn cây (`/TKV/HL/PX1/`) phục vụ lọc Data Scope `T` cực nhanh |
| `level` | `SMALLINT` | `NOT NULL` | Cấp tổ chức (`1`: Tập đoàn, `2`: Công ty/Trường, `3`: Phòng/Phân xưởng) |
| `sync_source` | `VARCHAR(20)` | `DEFAULT 'MANUAL'` | Nguồn dữ liệu: `'HR_TKV'`, `'IMPORT'`, `'MANUAL'` |

#### 2. `positions` (Danh mục Chức danh)
- `id (UUID PK)`, `code (VARCHAR UNIQUE)`, `name (VARCHAR)` (*Kỹ sư mỏ, Công nhân vận hành, Chuyên viên đào tạo, CBQL cấp phòng...*), `group_name (VARCHAR)`, `sync_source (VARCHAR)`.

#### 3. `users` (Tài khoản người dùng — AD & Cục bộ)
| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Định danh người dùng |
| `employee_code` | `VARCHAR(50)` | `UNIQUE NULL` | Mã nhân viên đồng bộ từ `HR-TKV` (ví dụ: `20260145`) |
| `username` | `VARCHAR(100)` | `UNIQUE, NOT NULL` | Tên đăng nhập / tài khoản AD (`an.nv@vbs.edu.vn`) |
| `email` | `VARCHAR(255)` | `UNIQUE NULL` | Email nhận thông báo / OTP |
| `phone` | `VARCHAR(20)` | `NULL` | Số điện thoại |
| `full_name` | `VARCHAR(150)` | `NOT NULL` | Họ và tên đầy đủ |
| `avatar_url` | `TEXT` | `NULL` | Đường dẫn ảnh đại diện trên MinIO |
| `org_id` | `UUID` | `FK -> organizations(id)` | Đơn vị trực thuộc hiện tại |
| `position_id` | `UUID` | `FK -> positions(id) NULL` | Chức danh hiện tại (ánh xạ khung năng lực) |
| `auth_source` | `VARCHAR(20)` | `NOT NULL` | `'AD_DOMAIN'` hoặc `'LOCAL'` |
| `password_hash` | `TEXT` | `NULL` | Argon2id hash (chỉ dùng cho tài khoản `'LOCAL'`) |
| `mfa_enabled` | `BOOLEAN` | `DEFAULT TRUE` | Bắt buộc `TRUE` với tài khoản `'LOCAL'` |
| `mfa_secret_enc` | `TEXT` | `NULL` | Khóa bí mật TOTP đã mã hóa AES-256-GCM |
| `hr_synced` | `BOOLEAN` | `DEFAULT FALSE` | Nếu `TRUE`, khóa không cho Học viên tự sửa Họ tên/Đơn vị/Chức danh |
| `failed_login_count` | `SMALLINT` | `DEFAULT 0` | Số lần đăng nhập sai liên tiếp |
| `locked_until` | `TIMESTAMPTZ` | `NULL` | Thời điểm mở khóa tự động khi bị tạm khóa |
| `status` | `VARCHAR(20)` | `DEFAULT 'ACTIVE'` | `'ACTIVE'`, `'LOCKED'`, `'INACTIVE'` |

#### 4. `roles`, `user_roles` & `role_permissions` (RBAC + Data Scope)
- **`roles`:** `id`, `code` (`'HV'`, `'GV'`, `'CBQL'`, `'AD'`, `'LD'`), `name`, `is_system`.
- **`user_roles`:** `user_id`, `role_id`, `scoped_org_id (UUID NULL)` *(cho phép gán CBQL phụ trách riêng một công ty thành viên)*.
- **`role_permissions`:** `role_id`, `permission_code` (`'COURSE_LEARN'`, `'CLASS_MANAGE'`, `'EXAM_PROCTOR'`, `'CERT_MANAGE'`, `'PLAN_APPROVE'`...), `data_scope` (`'A' | 'T' | 'O' | 'S' | 'NONE'`).

---

### 2.2. Phân hệ Khung năng lực, Kế hoạch năm & Chi phí (`Planning & Competency`)

- **`programs` (Chủ đề & Chương trình):** `id`, `category` (*An toàn & kỹ thuật mỏ, Quản trị & KD, Kỹ năng mềm, Chính trị & VH DN*), `code`, `name`, `program_type` (*Sát hạch định kỳ, Nâng bậc thợ, Bồi dưỡng*), `status` (`'ACTIVE' | 'DRAFT'`).
- **`competencies` (Từ điển năng lực):** `id`, `code`, `name`, `group_type` (`'CHUYEN_MON' | 'KY_NANG_MEM' | 'BAT_BUOC'`), `max_level` (`DEFAULT 5`).
- **`position_competencies` (Khung năng lực theo chức danh):** `id`, `position_id`, `competency_id`, `required_level (1..5)`, `is_mandatory (BOOLEAN)`, `sort_order`.
- **`competency_courses`:** `position_competency_id`, `course_id`, `step_order` *(tạo thành Lộ trình học tập gợi ý theo chức danh)*.
- **`need_surveys` & `need_survey_responses` (Khảo sát nhu cầu 42+ đơn vị):**
  - `need_surveys`: `id`, `title`, `questions_schema (JSONB)`, `target_org_ids (UUID[])`, `deadline`, `status`.
  - `need_survey_responses`: `id`, `survey_id`, `org_id`, `submitted_by`, `answers (JSONB)`, `submitted_at`.
- **`annual_plans` & `annual_plan_items` (Kế hoạch đào tạo năm):**
  - `annual_plans`: `id`, `year (INT UNIQUE)`, `total_budget (NUMERIC(15,2))`, `status` (`'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED'`), `approved_by`, `approved_at`.
  - `annual_plan_items`: `id`, `plan_id`, `program_id`, `org_id (NULL = toàn trường)`, `quarter ('Q1'..'Q4')`, `planned_classes (INT)`, `allocated_budget (NUMERIC(15,2))`, `status`.
- **`training_need_requests` (Đề xuất nhu cầu mở lớp từ đơn vị):** `id`, `org_id`, `topic_name`, `expected_learners (INT)`, `preferred_quarter`, `status` (`'PENDING' | 'APPROVED' | 'REJECTED'`), `reviewed_by`.
- **`instructor_profiles` (Hồ sơ giảng viên):** `user_id (PK, FK -> users)`, `instructor_type` (`'INTERNAL' | 'VISITING'`), `specialty`, `bio`, `hourly_rate`, `avg_rating (NUMERIC(3,2))`.
- **`class_costs` (Chi phí đào tạo theo lớp):** `id`, `class_id`, `cost_category` (`'INSTRUCTOR' | 'MATERIAL_EQUIP' | 'VENUE_OTHER'`), `amount (NUMERIC(15,2))`, `note`, `recorded_by`, `recorded_at`.

---

### 2.3. Phân hệ Học liệu, Khóa học & Lớp học (`Content & Classes`)

- **`materials` (Thư viện học liệu số):**
  - `id`, `org_id`, `title`, `material_type` (`'VIDEO_HLS' | 'SCORM_12' | 'SCORM_2004' | 'PDF' | 'SLIDE' | 'ARCHIVE'`), `storage_key` (đường dẫn MinIO), `hls_manifest_key`, `scorm_launch_url`, `duration_seconds`, `page_count`, `file_size_bytes`, `is_shared (BOOLEAN)`, `transcode_status`, `created_by`.
- **`courses` (Khóa học gốc):**
  - `id`, `code (UNIQUE)`, `program_id`, `title`, `description`, `objectives (JSONB)`, `cover_image_url`, `estimated_hours (NUMERIC(5,1))`, `default_delivery_mode`, `has_certificate (BOOLEAN)`, `cert_validity_months (INT NULL)`, `prevent_fast_forward (BOOLEAN DEFAULT FALSE)`, `status`.
- **`course_prerequisites`:** `course_id`, `prereq_course_id (NULL)`, `prereq_competency_id (NULL)`, `min_competency_level (SMALLINT NULL)`.
- **`course_chapters` & `lessons` & `lesson_materials`:**
  - `course_chapters`: `id`, `course_id`, `chapter_order`, `title`, `unlock_sequentially (BOOLEAN DEFAULT TRUE)`.
  - `lessons`: `id`, `chapter_id`, `lesson_order`, `title`, `summary_html`, `is_mandatory (BOOLEAN DEFAULT TRUE)`.
  - `lesson_materials`: `id`, `lesson_id`, `material_id`, `sort_order`, `is_required`.
- **`classes` (Lớp học mở theo đợt):**
  - `id`, `code (UNIQUE)` (*ví dụ: `AT-2026-12`*), `course_id`, `plan_item_id (NULL)`, `host_org_id`, `instructor_id`, `name`, `delivery_mode` (`'ONLINE' | 'OFFLINE' | 'BLENDED'`), `room_location`, `start_date`, `end_date`, `registration_deadline`, `max_learners (INT)`, `allow_waitlist (BOOLEAN)`, `enrollment_approval_required (BOOLEAN)`, `completion_weights (JSONB)` *(`{content: 40, attendance: 20, assignment: 10, exam: 30}`)*, `completion_thresholds (JSONB)` *(`{min_content_pct: 100, min_attendance_pct: 80, min_exam_score: 7.0}`)*, `status` (`'DRAFT' | 'OPEN' | 'IN_PROGRESS' | 'CLOSED'`).
- **`class_enrollments` (Ghi danh học viên):**
  - `id`, `class_id`, `learner_id`, `enroll_type` (`'ASSIGNED' | 'SELF_REGISTERED'`), `is_mandatory (BOOLEAN)`, `status` (`'PENDING_APPROVAL' | 'WAITLISTED' | 'ACTIVE' | 'COMPLETED' | 'FAILED' | 'CANCELLED'`), `progress_pct (NUMERIC(5,2) DEFAULT 0)`, `approved_by`, `enrolled_at`, `UNIQUE(class_id, learner_id)`.
- **`attendance_sessions` & `attendance_records` (Điểm danh Offline / Blended):**
  - `attendance_sessions`: `id`, `class_id`, `session_title`, `session_date`, `start_time`, `end_time`, `qr_token_secret`, `qr_expires_at`.
  - `attendance_records`: `id`, `session_id`, `enrollment_id`, `status` (`'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'`), `checkin_method` (`'QR' | 'MANUAL'`), `checked_at`.

---

### 2.4. Phân hệ Tiến độ Học tập, Bài tập & Tương tác (`Learning & Interaction`)

- **`lesson_progress`:** `id`, `enrollment_id`, `lesson_id`, `material_id`, `watched_seconds (INT)`, `watched_intervals (JSONB)`, `progress_pct (NUMERIC(5,2))`, `last_position_sec (INT)`, `is_completed (BOOLEAN)`, `completed_at`, `UNIQUE(enrollment_id, material_id)`.
- **`scorm_attempts`:** `id`, `enrollment_id`, `material_id`, `attempt_no`, `lesson_status`, `lesson_location`, `score_raw (NUMERIC(5,2))`, `suspend_data (TEXT)`, `cmi_payload (JSONB)`, `updated_at`.
- **`learner_notes`:** `id`, `enrollment_id`, `lesson_id`, `video_timestamp_sec`, `content`, `updated_at`.
- **`assignments` & `assignment_submissions` (Bài tập / Tự luận):**
  - `assignments`: `id`, `class_id`, `lesson_id (NULL)`, `title`, `questions (JSONB)` *(hỗ trợ nhiều câu tự luận kèm thang điểm từng câu)*, `due_at`, `max_file_size_mb (DEFAULT 20)`, `allowed_extensions (TEXT[])`.
  - `assignment_submissions`: `id`, `assignment_id`, `enrollment_id`, `answers_html (JSONB)`, `attachment_keys (JSONB)`, `status` (`'DRAFT' | 'SUBMITTED' | 'GRADED'`), `last_autosaved_at`, `submitted_at`, `score (NUMERIC(5,2))`, `teacher_feedback`, `graded_by`, `graded_at`.
- **`discussion_threads` & `discussion_replies` (Thảo luận & Hỏi đáp):**
  - `discussion_threads`: `id`, `class_id`, `lesson_id (NULL)`, `author_id`, `title`, `body`, `tags (TEXT[])`, `likes_count`, `replies_count`, `is_pinned`, `created_at`.
  - `discussion_replies`: `id`, `thread_id`, `author_id`, `is_instructor_answer (BOOLEAN)`, `body`, `likes_count`, `created_at`.
- **`course_feedback_surveys` (Khảo sát đánh giá sau đào tạo — hỗ trợ ẩn danh):**
  - `id`, `class_id`, `enrollment_hash (VARCHAR UNIQUE)` *(băm một chiều để đảm bảo mỗi học viên gửi 1 lần nhưng không truy ngược danh tính khi bật ẩn danh)*, `rating_stars (SMALLINT 1..5)`, `relevance_level`, `comment`, `created_at`.
- **`notifications`:** `id`, `recipient_id`, `type` (`'EXAM_REMINDER' | 'ENROLLMENT_APPROVED' | 'CERT_ISSUED' | 'DISCUSSION_REPLY'`), `title`, `body`, `action_url`, `is_read (BOOLEAN DEFAULT FALSE)`, `created_at`.
- **`xp_transactions` & `user_badges` (Gamification P2):** Lưu lịch sử cộng/trừ điểm kinh nghiệm (`XP`) và huy hiệu đạt được để tổng hợp Bảng xếp hạng đơn vị theo Tháng/Quý/Năm.

---

### 2.5. Phân hệ Khảo thí, Giám sát Thi & Chứng chỉ (`Assessment & Certificates`)

- **`questions` (Ngân hàng câu hỏi 5 định dạng):**
  - `id`, `program_id`, `course_id (NULL)`, `question_type` (`'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'MATCHING' | 'ESSAY'`), `difficulty` (`'EASY' | 'MEDIUM' | 'HARD'`), `stem_html (TEXT)`, `options_payload (JSONB)` *(chứa phương án, cặp ghép, đáp án đúng & cờ `partial_credit`)*, `explanation_html (TEXT)`, `default_points (NUMERIC(5,2))`, `status`, `created_by`.
- **`exam_papers` (Mã đề thi):**
  - `id`, `code` (*Mã đề 04*), `course_id`, `title`, `duration_minutes`, `total_points`, `pass_score`, `generation_matrix (JSONB)` *(cấu hình sinh tự động)*, `shuffle_questions (BOOLEAN)`, `shuffle_options (BOOLEAN)`, `questions_snapshot (JSONB)`.
- **`exam_sessions` (Đợt / Ca thi):**
  - `id`, `class_id (NULL)`, `campaign_name` (*Sát hạch an toàn Quý III*), `name` (*Ca 1 — Sáng 09/07*), `exam_paper_id`, `opens_at`, `closes_at`, `proctoring_enabled (BOOLEAN)`, `max_violations (SMALLINT DEFAULT 3)`, `allow_review_answers (BOOLEAN)`, `allowed_ip_cidrs (TEXT[] NULL)`, `status`.
- **`exam_attempts` (Lượt làm bài của thí sinh):**
  - `id`, `exam_session_id`, `enrollment_id`, `learner_id`, `rendered_questions (JSONB)` *(thứ tự câu/đáp án riêng của thí sinh, không chứa đáp án đúng)*, `started_at`, `expires_at`, `submitted_at`, `submit_reason` (`'USER_SUBMIT' | 'TIMEOUT_AUTO' | 'PROCTOR_SUSPENDED'`), `violation_count (SMALLINT DEFAULT 0)`, `status` (`'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'SUSPENDED'`), `objective_score (NUMERIC(5,2))`, `essay_score (NUMERIC(5,2))`, `total_score (NUMERIC(5,2))`, `grade_rank`.
- **`exam_answers`:** `attempt_id`, `question_id`, `answer_payload (JSONB)`, `is_flagged_review (BOOLEAN)`, `earned_points (NUMERIC(5,2))`, `grader_note`, `updated_at`, `PRIMARY KEY (attempt_id, question_id)`.
- **`proctor_events` (Sự kiện giám sát vi phạm — Partition theo tháng):**
  - `id`, `attempt_id`, `event_type` (`'TAB_SWITCH' | 'WINDOW_BLUR' | 'FULLSCREEN_EXIT' | 'WEBCAM_SNAPSHOT' | 'MANUAL_SUSPEND'`), `snapshot_key (TEXT NULL)`, `metadata (JSONB)`, `created_at`.
- **`completion_reviews` (Bảng xét hoàn thành khóa học):**
  - `id`, `enrollment_id (UNIQUE)`, `content_pct`, `attendance_pct`, `exam_score`, `final_weighted_score`, `system_proposal` (`'PASS' | 'FAIL' | 'REVIEW'`), `final_decision` (`'PENDING' | 'APPROVED_PASS' | 'APPROVED_FAIL'`), `reviewed_by`, `reviewed_at`, `note`.
- **`certificate_templates` & `certificates` (Chứng chỉ đào tạo):**
  - `certificate_templates`: `id`, `name`, `layout_html`, `background_key`, `dynamic_fields (JSONB)`, `default_validity_months`.
  - `certificates`: `id`, `cert_code (VARCHAR UNIQUE)` (*`VBS-2026-0912`*), `enrollment_id (UNIQUE)`, `learner_id`, `course_id`, `template_id`, `issued_at`, `expires_at (NULL = vô thời hạn)`, `pdf_storage_key`, `verification_hash`, `status` (`'VALID' | 'EXPIRED' | 'REVOKED'`), `revoked_by`, `revoked_reason`, `revoked_at`.

---

### 2.6. Phân hệ Cấu hình Hệ thống & Kiểm toán (`System & Audit`)

- **`system_configs`:** `key (VARCHAR PK)` (*`branding`, `grading_scale`, `notification_templates`, `auth_policy`*), `value (JSONB)`, `updated_by`, `updated_at`.
- **`audit_logs` (Bảng bất biến — Partition RANGE theo `created_at` hàng tháng):**
  - `id (UUID)`, `created_at (TIMESTAMPTZ NOT NULL)`, `actor_id (UUID NULL)`, `actor_username (VARCHAR)`, `actor_org_id (UUID NULL)`, `category` (`'AUTH' | 'USER' | 'RBAC' | 'CLASS' | 'CONTENT' | 'GRADING' | 'CERTIFICATE' | 'SYSTEM'`), `action` (`'LOGIN' | 'LOGIN_FAILED' | 'CREATE' | 'UPDATE' | 'DELETE' | 'APPROVE' | 'REVOKE' | 'EXPORT'`), `target_type (VARCHAR)`, `target_id (VARCHAR)`, `target_label (VARCHAR)`, `ip_address (INET)`, `user_agent (TEXT)`, `changes_diff (JSONB)`, `outcome` (`'SUCCESS' | 'FAILURE'`).

---

## 3. Chiến lược Chỉ mục (Indexing) & Tối ưu Hiệu năng

1. **Tối ưu lọc theo Cây đơn vị (`Data Scope T`):**
   - Tạo chỉ mục `CREATE INDEX idx_org_path_pattern ON organizations (materialized_path varchar_pattern_ops);` kết hợp index `(org_id, status)` trên bảng `users` và `(host_org_id, status, start_date)` trên bảng `classes`.
2. **Tối ưu Phòng thi & Chấm điểm:**
   - Bảng `exam_answers` dùng khóa chính kép `(attempt_id, question_id)` giúp thao tác `INSERT ... ON CONFLICT DO UPDATE` từ Write-Behind Worker đạt tốc độ tối đa.
3. **Tối ưu Dashboard Lãnh đạo & Báo cáo Đơn vị (`FR-RPT`):**
   - Sử dụng **Materialized Views** (`mv_unit_training_summary`, `mv_monthly_kpi_metrics`) làm mới định kỳ mỗi 5–15 phút (hoặc khi có sự kiện duyệt hoàn thành lớp học) để Dashboard Lãnh đạo tải dưới `200ms` mà không phải quét toàn bộ bảng `lesson_progress` hàng triệu dòng.
4. **Phân vùng dữ liệu lớn (Table Partitioning):**
   - Phân vùng theo tháng (`PARTITION BY RANGE (created_at)`) cho `audit_logs` và `proctor_events`, dễ dàng lưu trữ 24 tháng theo chuẩn ATTT Cấp độ 2 và tách nhánh lưu trữ lạnh (archival) mà không làm phình index nóng.

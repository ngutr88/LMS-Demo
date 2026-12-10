-- =============================================================================
-- HỆ THỐNG QUẢN LÝ ĐÀO TẠO TRỰC TUYẾN — E-LEARNING VBS (TẬP ĐOÀN TKV)
-- File: infra/postgres/01-extensions-and-schema.sql
-- Hệ quản trị CSDL: PostgreSQL 16+
-- Phạm vi: Phase 1 — Sprint 1 (Nhóm bảng IAM & Org + System & Audit)
-- Tham chiếu: docs/DATABASE.md (§1, §2.1, §2.6, §3), docs/SECURITY_DEPLOYMENT.md
-- =============================================================================

SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SET TIME ZONE 'UTC';

-- -----------------------------------------------------------------------------
-- 0. EXTENSIONS & HÀM TIỆN ÍCH CỐT LÕI (UUIDv7 & UPDATED_AT TRIGGER)
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Hàm sinh UUIDv7 (RFC 9562) sắp xếp theo thời gian thực để tối ưu B-Tree Index
CREATE OR REPLACE FUNCTION uuid_generate_v7()
RETURNS UUID
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_time  BIGINT;
  v_bytes BYTEA;
BEGIN
  v_time  := FLOOR(EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT;
  v_bytes := gen_random_bytes(16);

  -- Ghi 48-bit Unix Epoch milliseconds (Big-Endian) vào 6 byte đầu tiên
  v_bytes := set_byte(v_bytes, 0, ((v_time >> 40) & 255)::INT);
  v_bytes := set_byte(v_bytes, 1, ((v_time >> 32) & 255)::INT);
  v_bytes := set_byte(v_bytes, 2, ((v_time >> 24) & 255)::INT);
  v_bytes := set_byte(v_bytes, 3, ((v_time >> 16) & 255)::INT);
  v_bytes := set_byte(v_bytes, 4, ((v_time >> 8)  & 255)::INT);
  v_bytes := set_byte(v_bytes, 5, (v_time         & 255)::INT);

  -- Đặt version = 7 (0111xxxx -> 0x70 = 112) tại byte thứ 7
  v_bytes := set_byte(v_bytes, 6, (get_byte(v_bytes, 6) & 15) | 112);

  -- Đặt variant = RFC 9562 (10xxxxxx -> 0x80 = 128) tại byte thứ 9
  v_bytes := set_byte(v_bytes, 8, (get_byte(v_bytes, 8) & 63) | 128);

  RETURN encode(v_bytes, 'hex')::UUID;
END;
$$;

COMMENT ON FUNCTION uuid_generate_v7() IS
  'Sinh khóa chính UUIDv7 sắp xếp theo thời gian thực (RFC 9562) giúp giảm phân mảnh B-Tree Index.';

-- Hàm tự động cập nhật dấu thời gian updated_at (UTC) khi bản ghi thay đổi
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- PHÂN HỆ 2.1: TỔ CHỨC, NGƯỜI DÙNG & PHÂN QUYỀN (IAM & ORG)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. organizations — Cây đơn vị Tập đoàn TKV & 42+ đơn vị thành viên
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organizations (
  id                UUID          PRIMARY KEY DEFAULT uuid_generate_v7(),
  code              VARCHAR(32)   NOT NULL UNIQUE,
  name              VARCHAR(255)  NOT NULL,
  parent_id         UUID          NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  materialized_path VARCHAR(512)  NOT NULL,
  level             SMALLINT      NOT NULL CHECK (level >= 1 AND level <= 10),
  sync_source       VARCHAR(20)   NOT NULL DEFAULT 'MANUAL'
                                  CHECK (sync_source IN ('HR_TKV', 'IMPORT', 'MANUAL')),
  sort_order        INT           NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ   NULL,
  CONSTRAINT chk_organizations_path_format
    CHECK (materialized_path LIKE '/%/')
);

COMMENT ON TABLE  organizations IS 'Cây tổ chức đa cấp Tập đoàn TKV -> Trường VBS / 42+ Công ty thành viên -> Phòng ban / Công trường.';
COMMENT ON COLUMN organizations.materialized_path IS 'Đường dẫn cây chuẩn hóa (ví dụ /TKV/HL/KT1/) phục vụ lọc Data Scope T tốc độ cao.';
COMMENT ON COLUMN organizations.level IS 'Cấp tổ chức: 1 = Tập đoàn, 2 = Công ty/Trường, 3 = Phòng ban/Công trường/Phân xưởng.';

-- Chỉ mục tối ưu truy vấn LIKE prefix cho Data Scope T (DATABASE.md §3.1)
CREATE INDEX IF NOT EXISTS idx_org_path_pattern
  ON organizations (materialized_path varchar_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_organizations_materialized_path
  ON organizations (materialized_path);

CREATE INDEX IF NOT EXISTS idx_organizations_parent_id
  ON organizations (parent_id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at_timestamp();

-- -----------------------------------------------------------------------------
-- 2. positions — Danh mục Chức danh nhân sự TKV
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS positions (
  id          UUID          PRIMARY KEY DEFAULT uuid_generate_v7(),
  code        VARCHAR(50)   NOT NULL UNIQUE,
  name        VARCHAR(200)  NOT NULL,
  group_name  VARCHAR(120)  NULL,
  description TEXT          NULL,
  sync_source VARCHAR(20)   NOT NULL DEFAULT 'MANUAL'
                            CHECK (sync_source IN ('HR_TKV', 'IMPORT', 'MANUAL')),
  status      VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE'
                            CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ   NULL
);

COMMENT ON TABLE positions IS 'Danh mục chức danh nhân sự ánh xạ với Khung năng lực đào tạo (Kỹ sư mỏ, Công nhân vận hành, CBQL...).';

CREATE INDEX IF NOT EXISTS idx_positions_group_status
  ON positions (group_name, status)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_positions_updated_at ON positions;
CREATE TRIGGER trg_positions_updated_at
  BEFORE UPDATE ON positions
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at_timestamp();

-- -----------------------------------------------------------------------------
-- 3. catalog_items — Danh mục dùng chung (TOPICS & COST_TYPES — FR-ADM-03)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS catalog_items (
  id           UUID          PRIMARY KEY DEFAULT uuid_generate_v7(),
  catalog_type VARCHAR(32)   NOT NULL
                             CHECK (catalog_type IN ('TOPICS', 'COST_TYPES', 'topics', 'cost-types')),
  code         VARCHAR(64)   NOT NULL,
  name         VARCHAR(255)  NOT NULL,
  group_name   VARCHAR(120)  NULL,
  description  TEXT          NULL,
  metadata     JSONB         NOT NULL DEFAULT '{}'::jsonb,
  sort_order   INT           NOT NULL DEFAULT 0,
  sync_source  VARCHAR(20)   NOT NULL DEFAULT 'MANUAL'
                             CHECK (sync_source IN ('HR_TKV', 'IMPORT', 'MANUAL')),
  status       VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE'
                             CHECK (status IN ('ACTIVE', 'DRAFT', 'INACTIVE')),
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at   TIMESTAMPTZ   NULL,
  CONSTRAINT uq_catalog_items_type_code UNIQUE (catalog_type, code)
);

COMMENT ON TABLE catalog_items IS 'Danh mục dùng chung FR-ADM-03: Chủ đề/Phân nhóm đào tạo (TOPICS) và Khoản mục chi phí đào tạo (COST_TYPES).';

CREATE INDEX IF NOT EXISTS idx_catalog_items_type_status
  ON catalog_items (catalog_type, status, sort_order)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_catalog_items_updated_at ON catalog_items;
CREATE TRIGGER trg_catalog_items_updated_at
  BEFORE UPDATE ON catalog_items
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at_timestamp();

-- -----------------------------------------------------------------------------
-- 4. users — Tài khoản người dùng (AD-Domain SSO & Cục bộ kèm MFA)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                 UUID          PRIMARY KEY DEFAULT uuid_generate_v7(),
  employee_code      VARCHAR(50)   UNIQUE NULL,
  username           VARCHAR(100)  NOT NULL UNIQUE,
  email              VARCHAR(255)  UNIQUE NULL,
  phone              VARCHAR(20)   NULL,
  full_name          VARCHAR(150)  NOT NULL,
  avatar_url         TEXT          NULL,
  org_id             UUID          NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  position_id        UUID          NULL REFERENCES positions(id) ON DELETE SET NULL,
  auth_source        VARCHAR(20)   NOT NULL
                                   CHECK (auth_source IN ('AD_DOMAIN', 'LOCAL')),
  password_hash      TEXT          NULL,
  mfa_enabled        BOOLEAN       NOT NULL DEFAULT TRUE,
  mfa_secret_enc     TEXT          NULL,
  hr_synced          BOOLEAN       NOT NULL DEFAULT FALSE,
  failed_login_count SMALLINT      NOT NULL DEFAULT 0
                                   CHECK (failed_login_count >= 0),
  locked_until       TIMESTAMPTZ   NULL,
  status             VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE'
                                   CHECK (status IN ('ACTIVE', 'LOCKED', 'INACTIVE')),
  last_login_at      TIMESTAMPTZ   NULL,
  created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at         TIMESTAMPTZ   NULL
);

COMMENT ON TABLE  users IS 'Tài khoản người dùng hệ thống E-Learning VBS (AD-Domain nội bộ TKV & Tài khoản cục bộ bắt buộc MFA).';
COMMENT ON COLUMN users.hr_synced IS 'Nếu TRUE, khóa không cho Học viên tự ý chỉnh sửa Mã NV, Họ tên, Đơn vị, Chức danh (FR-ADM-02).';
COMMENT ON COLUMN users.mfa_secret_enc IS 'Khóa bí mật TOTP đã mã hóa AES-256-GCM dành cho xác thực 2 lớp ATTT Cấp độ 2.';

-- Chỉ mục kết hợp (org_id, status) phục vụ lọc người dùng theo cây đơn vị (DATABASE.md §3.1)
CREATE INDEX IF NOT EXISTS idx_users_org_status
  ON users (org_id, status);

CREATE INDEX IF NOT EXISTS idx_users_position_id
  ON users (position_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_auth_source
  ON users (auth_source)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at_timestamp();

-- -----------------------------------------------------------------------------
-- 5. roles, user_roles & role_permissions — Mô hình 5 Vai trò & Data Scope
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id          UUID          PRIMARY KEY DEFAULT uuid_generate_v7(),
  code        VARCHAR(20)   NOT NULL UNIQUE
                            CHECK (code IN ('HV', 'GV', 'CBQL', 'AD', 'LD')),
  name        VARCHAR(120)  NOT NULL,
  description TEXT          NULL,
  is_system   BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ   NULL
);

COMMENT ON TABLE roles IS '5 vai trò nghiệp vụ cốt lõi: Học viên (HV), Giảng viên (GV), CBQL Đào tạo (CBQL), Quản trị HT (AD), Lãnh đạo (LD).';

DROP TRIGGER IF EXISTS trg_roles_updated_at ON roles;
CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON roles
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at_timestamp();

CREATE TABLE IF NOT EXISTS user_roles (
  user_id       UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id       UUID        NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  scoped_org_id UUID        NULL REFERENCES organizations(id) ON DELETE SET NULL,
  assigned_by   UUID        NULL REFERENCES users(id) ON DELETE SET NULL,
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id)
);

COMMENT ON TABLE  user_roles IS 'Bảng gán vai trò cho người dùng, hỗ trợ giới hạn phạm vi đơn vị phụ trách riêng qua scoped_org_id.';
COMMENT ON COLUMN user_roles.scoped_org_id IS 'Đơn vị giới hạn phạm vi quản lý (ví dụ gán CBQL phụ trách riêng Công ty Than Hà Lầm /TKV/HL/). NULL = theo org_id của user.';

CREATE INDEX IF NOT EXISTS idx_user_roles_role_id
  ON user_roles (role_id);

CREATE INDEX IF NOT EXISTS idx_user_roles_scoped_org_id
  ON user_roles (scoped_org_id)
  WHERE scoped_org_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id         UUID        NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_code VARCHAR(64) NOT NULL,
  data_scope      VARCHAR(10) NOT NULL
                              CHECK (data_scope IN ('A', 'T', 'O', 'S', 'NONE')),
  updated_by      UUID        NULL REFERENCES users(id) ON DELETE SET NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_code)
);

COMMENT ON TABLE role_permissions IS 'Ma trận RBAC: Vai trò × Mã chức năng × Phạm vi dữ liệu (A: Toàn HT, T: Cây đơn vị, O: Đơn vị/Lớp phụ trách, S: Cá nhân, NONE: Cấm).';

CREATE INDEX IF NOT EXISTS idx_role_permissions_code
  ON role_permissions (permission_code);

-- -----------------------------------------------------------------------------
-- 6. refresh_tokens — Quản lý phiên Refresh Token Rotation & Thu hồi tức thời
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id              UUID          PRIMARY KEY DEFAULT uuid_generate_v7(),
  user_id         UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      VARCHAR(128)  NOT NULL UNIQUE,
  family_id       UUID          NOT NULL DEFAULT uuid_generate_v7(),
  replaced_by_id  UUID          NULL REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  client_platform VARCHAR(32)   NOT NULL DEFAULT 'web'
                                CHECK (client_platform IN ('web', 'mobile-ios', 'mobile-android')),
  ip_address      INET          NULL,
  user_agent      TEXT          NULL,
  expires_at      TIMESTAMPTZ   NOT NULL,
  revoked_at      TIMESTAMPTZ   NULL,
  revoke_reason   VARCHAR(64)   NULL,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE refresh_tokens IS 'Lưu vết băm SHA-256 của Refresh Token phục vụ cơ chế Refresh Token Rotation và thu hồi phiên đăng nhập (ATTT Cấp độ 2).';

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active
  ON refresh_tokens (user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id
  ON refresh_tokens (family_id);

-- =============================================================================
-- PHÂN HỆ 2.6: CẤU HÌNH HỆ THỐNG & NHẬT KÝ KIỂM TOÁN BẤT BIẾN (SYSTEM & AUDIT)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 7. system_configs — Tham số cấu hình hệ thống tập trung
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_configs (
  key         VARCHAR(100) PRIMARY KEY,
  value       JSONB        NOT NULL,
  description TEXT         NULL,
  updated_by  UUID         NULL REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE system_configs IS 'Cấu hình hệ thống động: branding, grading_scale, notification_templates, auth_policy (FR-ADM-05).';

-- -----------------------------------------------------------------------------
-- 8. audit_logs — Nhật ký kiểm toán bất biến (PARTITION BY RANGE created_at)
--    Lưu trữ tối thiểu 24 tháng theo TCVN 11930:2017 (ATTT Cấp độ 2)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id             UUID          NOT NULL DEFAULT uuid_generate_v7(),
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  actor_id       UUID          NULL,
  actor_username VARCHAR(100)  NULL,
  actor_org_id   UUID          NULL,
  category       VARCHAR(32)   NOT NULL
                               CHECK (category IN (
                                 'AUTH', 'USER', 'RBAC', 'ORG', 'CATALOG',
                                 'CLASS', 'CONTENT', 'EXAM', 'GRADING', 'CERTIFICATE', 'SYSTEM'
                               )),
  action         VARCHAR(32)   NOT NULL
                               CHECK (action IN (
                                 'LOGIN', 'LOGIN_FAILED', 'LOGOUT',
                                 'CREATE', 'UPDATE', 'DELETE',
                                 'APPROVE', 'REVOKE', 'EXPORT',
                                 'IMPORT', 'SYNC', 'ACCESS_DENIED'
                               )),
  target_type    VARCHAR(64)   NULL,
  target_id      VARCHAR(128)  NULL,
  target_label   VARCHAR(255)  NULL,
  ip_address     INET          NULL,
  user_agent     TEXT          NULL,
  changes_diff   JSONB         NULL,
  outcome        VARCHAR(16)   NOT NULL DEFAULT 'SUCCESS'
                               CHECK (outcome IN ('SUCCESS', 'FAILURE')),
  integrity_hash VARCHAR(64)   NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

COMMENT ON TABLE audit_logs IS
  'Nhật ký kiểm toán bất biến phân vùng theo tháng (PARTITION BY RANGE created_at). Cấm tuyệt đối UPDATE/DELETE/TRUNCATE để tuân thủ ATTT Cấp độ 2.';

-- Khởi tạo sẵn 25 phân vùng tháng liên tiếp (12/2026 -> 12/2028) đáp ứng chu kỳ lưu trữ >= 24 tháng nóng
CREATE TABLE IF NOT EXISTS audit_logs_2026_12 PARTITION OF audit_logs
  FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');

CREATE TABLE IF NOT EXISTS audit_logs_2027_01 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2027-02-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_02 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-02-01 00:00:00+00') TO ('2027-03-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_03 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-03-01 00:00:00+00') TO ('2027-04-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_04 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-04-01 00:00:00+00') TO ('2027-05-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_05 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-05-01 00:00:00+00') TO ('2027-06-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_06 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-06-01 00:00:00+00') TO ('2027-07-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_07 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-07-01 00:00:00+00') TO ('2027-08-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_08 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-08-01 00:00:00+00') TO ('2027-09-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_09 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-09-01 00:00:00+00') TO ('2027-10-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_10 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-10-01 00:00:00+00') TO ('2027-11-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_11 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-11-01 00:00:00+00') TO ('2027-12-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2027_12 PARTITION OF audit_logs
  FOR VALUES FROM ('2027-12-01 00:00:00+00') TO ('2028-01-01 00:00:00+00');

CREATE TABLE IF NOT EXISTS audit_logs_2028_01 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-01-01 00:00:00+00') TO ('2028-02-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_02 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-02-01 00:00:00+00') TO ('2028-03-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_03 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-03-01 00:00:00+00') TO ('2028-04-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_04 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-04-01 00:00:00+00') TO ('2028-05-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_05 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-05-01 00:00:00+00') TO ('2028-06-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_06 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-06-01 00:00:00+00') TO ('2028-07-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_07 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-07-01 00:00:00+00') TO ('2028-08-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_08 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-08-01 00:00:00+00') TO ('2028-09-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_09 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-09-01 00:00:00+00') TO ('2028-10-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_10 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-10-01 00:00:00+00') TO ('2028-11-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_11 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-11-01 00:00:00+00') TO ('2028-12-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS audit_logs_2028_12 PARTITION OF audit_logs
  FOR VALUES FROM ('2028-12-01 00:00:00+00') TO ('2029-01-01 00:00:00+00');

-- Phân vùng dự phòng mặc định đảm bảo không bao giờ thất lạc bản ghi kiểm toán ngoài dải tháng
CREATE TABLE IF NOT EXISTS audit_logs_default PARTITION OF audit_logs DEFAULT;

-- Bộ chỉ mục truy vấn kiểm toán tốc độ cao (tự động nhân bản xuống toàn bộ các phân vùng con)
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc
  ON audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_category_action
  ON audit_logs (category, action);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id
  ON audit_logs (actor_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_org_id
  ON audit_logs (actor_org_id)
  WHERE actor_org_id IS NOT NULL;

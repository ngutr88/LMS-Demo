-- =============================================================================
-- HỆ THỐNG QUẢN LÝ ĐÀO TẠO TRỰC TUYẾN — E-LEARNING VBS (TẬP ĐOÀN TKV)
-- File: infra/postgres/02-attt-level2-hardening.sql
-- Mục tiêu: Gia cố phân quyền CSDL tối thiểu (Least Privilege) & Bảo vệ bất biến
--           Nhật ký kiểm toán (Audit Log) theo chuẩn ATTT Cấp độ 2 (TCVN 11930:2017)
-- Tham chiếu: docs/BE.md (§4.6), docs/SECURITY_DEPLOYMENT.md (§1.2)
-- =============================================================================

SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;

-- -----------------------------------------------------------------------------
-- 1. KHỞI TẠO ROLE ỨNG DỤNG TỐI THIỂU QUYỀN (lms_app_user)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lms_app_user') THEN
    CREATE ROLE lms_app_user WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      PASSWORD 'lms_app_dev_password';
  END IF;
END
$$;

COMMENT ON ROLE lms_app_user IS
  'Tài khoản kết nối CSDL của Backend (apps/api) theo nguyên tắc đặc quyền tối thiểu ATTT Cấp độ 2: cấm tuyệt đối sửa/xóa audit_logs.';

-- Thiết lập giới hạn an toàn phiên truy vấn cho role ứng dụng
ALTER ROLE lms_app_user SET timezone TO 'UTC';
ALTER ROLE lms_app_user SET statement_timeout TO '30s';
ALTER ROLE lms_app_user SET lock_timeout TO '10s';
ALTER ROLE lms_app_user SET idle_in_transaction_session_timeout TO '60s';

-- Thu hồi quyền tạo đối tượng DDL trái phép trên schema public từ PUBLIC & lms_app_user
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM lms_app_user;
GRANT USAGE ON SCHEMA public TO lms_app_user;
GRANT EXECUTE ON FUNCTION uuid_generate_v7() TO lms_app_user;

-- -----------------------------------------------------------------------------
-- 2. CẤP QUYỀN CRUD TRÊN CÁC BẢNG NGHIỆP VỤ SPRINT 1
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  organizations,
  positions,
  catalog_items,
  users,
  roles,
  user_roles,
  role_permissions,
  refresh_tokens,
  system_configs
TO lms_app_user;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lms_app_user;

-- -----------------------------------------------------------------------------
-- 3. KHÓA CỨNG QUYỀN APPEND-ONLY TRÊN BẢNG KIỂM TOÁN (audit_logs & PARTITIONS)
--    Theo BE.md §4.6 & SECURITY_DEPLOYMENT.md §1.2:
--    CHỈ cấp SELECT, INSERT; thu hồi hoàn toàn UPDATE, DELETE, TRUNCATE.
-- -----------------------------------------------------------------------------
REVOKE ALL PRIVILEGES ON TABLE audit_logs FROM PUBLIC;
REVOKE ALL PRIVILEGES ON TABLE audit_logs FROM lms_app_user;

GRANT SELECT, INSERT ON TABLE audit_logs TO lms_app_user;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM lms_app_user;

-- Đồng thời áp dụng khóa cứng xuống từng phân vùng vật lý con của audit_logs
-- để ngăn chặn hành vi truy cập trực tiếp vào bảng phân vùng tháng (ví dụ audit_logs_2026_12)
DO $$
DECLARE
  v_partition RECORD;
BEGIN
  FOR v_partition IN
    SELECT c.relname AS partition_name
    FROM pg_inherits i
    JOIN pg_class c ON c.oid = i.inhrelid
    JOIN pg_class p ON p.oid = i.inhparent
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND p.relname = 'audit_logs'
  LOOP
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC;', v_partition.partition_name);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM lms_app_user;', v_partition.partition_name);
    EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO lms_app_user;', v_partition.partition_name);
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM lms_app_user;', v_partition.partition_name);
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 4. TRIGGER CHỐNG SỬA / XÓA / TRUNCATE BẤT BIẾN (PHÒNG THỦ CHIỀU SÂU LAYER-2)
--    Bảo vệ tính toàn vẹn của nhật ký kiểm toán ngay cả khi kết nối bằng tài khoản
--    chủ sở hữu bảng hoặc superuser ứng dụng trong quá trình vận hành.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'ATTT_LEVEL2_IMMUTABLE_AUDIT_LOG: Nhật ký kiểm toán (audit_logs) là bất biến theo tiêu chuẩn TCVN 11930:2017 Cấp độ 2. Thao tác [%] trên bảng [%] bị từ chối!',
    TG_OP, TG_TABLE_NAME
    USING ERRCODE = '42501',
          HINT = 'Hệ thống chỉ cho phép ghi nhận sự kiện mới (INSERT) và tra cứu kiểm toán (SELECT).';
END;
$$;

COMMENT ON FUNCTION prevent_audit_log_mutation() IS
  'Trigger bảo vệ bất biến tuyệt đối: chặn mọi lệnh UPDATE, DELETE và TRUNCATE trên audit_logs và các phân vùng con.';

-- Trigger mức dòng chặn mọi câu lệnh UPDATE hoặc DELETE (tự động kế thừa xuống toàn bộ phân vùng)
DROP TRIGGER IF EXISTS trg_audit_logs_prevent_row_mutation ON audit_logs;
CREATE TRIGGER trg_audit_logs_prevent_row_mutation
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

-- Trigger mức câu lệnh chặn lệnh TRUNCATE trên bảng cha audit_logs và từng phân vùng con
DROP TRIGGER IF EXISTS trg_audit_logs_prevent_truncate ON audit_logs;
CREATE TRIGGER trg_audit_logs_prevent_truncate
  BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT
  EXECUTE FUNCTION prevent_audit_log_mutation();

DO $$
DECLARE
  v_partition RECORD;
BEGIN
  FOR v_partition IN
    SELECT c.relname AS partition_name
    FROM pg_inherits i
    JOIN pg_class c ON c.oid = i.inhrelid
    JOIN pg_class p ON p.oid = i.inhparent
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND p.relname = 'audit_logs'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_prevent_truncate ON public.%I;', v_partition.partition_name);
    EXECUTE format(
      'CREATE TRIGGER trg_prevent_truncate BEFORE TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_log_mutation();',
      v_partition.partition_name
    );
  END LOOP;
END
$$;

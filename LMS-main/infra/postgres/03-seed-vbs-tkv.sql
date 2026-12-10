-- =============================================================================
-- HỆ THỐNG QUẢN LÝ ĐÀO TẠO TRỰC TUYẾN — E-LEARNING VBS (TẬP ĐOÀN TKV)
-- File: infra/postgres/03-seed-vbs-tkv.sql
-- Nội dung: Dữ liệu khởi tạo chuẩn tiếng Việt cho Tập đoàn TKV, Trường VBS,
--           42+ đơn vị thành viên TKV, chức danh, danh mục chủ đề/chi phí,
--           5 vai trò hệ thống, ma trận RBAC 5 × 12 (PRD.md §3.2), tài khoản mẫu
--           và cấu hình mặc định system_configs.
-- =============================================================================

SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SET TIME ZONE 'UTC';

BEGIN;

-- =============================================================================
-- 1. CÂY ĐƠN VỊ TỔ CHỨC TẬP ĐOÀN TKV, TRƯỜNG VBS & 42+ ĐƠN VỊ THÀNH VIÊN
-- =============================================================================

-- Cấp 1: Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)
INSERT INTO organizations (id, code, name, parent_id, materialized_path, level, sync_source, sort_order)
VALUES (
  '0193b200-0000-7000-8000-000000000001',
  'TKV',
  'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)',
  NULL,
  '/TKV/',
  1,
  'HR_TKV',
  1
)
ON CONFLICT (code) DO UPDATE SET
  name              = EXCLUDED.name,
  materialized_path = EXCLUDED.materialized_path,
  level             = EXCLUDED.level,
  sync_source       = EXCLUDED.sync_source,
  sort_order        = EXCLUDED.sort_order;

-- Cấp 2: Trường Quản trị Kinh doanh - Vinacomin (VBS) & 43 Đơn vị thành viên TKV
INSERT INTO organizations (id, code, name, parent_id, materialized_path, level, sync_source, sort_order)
VALUES
  -- Đầu mối đào tạo Tập đoàn
  ('0193b200-0000-7000-8000-000000000101', 'VBS',   'Trường Quản trị Kinh doanh - Vinacomin (VBS)',                      '0193b200-0000-7000-8000-000000000001', '/TKV/VBS/',   2, 'HR_TKV', 1),
  ('0193b200-0000-7000-8000-000000000102', 'CDTKV', 'Trường Cao đẳng Than - Khoáng sản Việt Nam',                         '0193b200-0000-7000-8000-000000000001', '/TKV/CDTKV/', 2, 'HR_TKV', 2),

  -- Khối Khai thác Than hầm lò (13 đơn vị)
  ('0193b200-0000-7000-8000-000000000103', 'HL',    'Công ty Cổ phần Than Hà Lầm - Vinacomin',                            '0193b200-0000-7000-8000-000000000001', '/TKV/HL/',    2, 'HR_TKV', 3),
  ('0193b200-0000-7000-8000-000000000104', 'NB',    'Công ty Cổ phần Than Núi Béo - Vinacomin',                           '0193b200-0000-7000-8000-000000000001', '/TKV/NB/',    2, 'HR_TKV', 4),
  ('0193b200-0000-7000-8000-000000000105', 'VD',    'Công ty Cổ phần Than Vàng Danh - Vinacomin',                         '0193b200-0000-7000-8000-000000000001', '/TKV/VD/',    2, 'HR_TKV', 5),
  ('0193b200-0000-7000-8000-000000000106', 'MK',    'Công ty Than Mạo Khê - TKV',                                         '0193b200-0000-7000-8000-000000000001', '/TKV/MK/',    2, 'HR_TKV', 6),
  ('0193b200-0000-7000-8000-000000000107', 'DH',    'Công ty Than Dương Huy - TKV',                                       '0193b200-0000-7000-8000-000000000001', '/TKV/DH/',    2, 'HR_TKV', 7),
  ('0193b200-0000-7000-8000-000000000108', 'HG',    'Công ty Than Hòn Gai - TKV',                                         '0193b200-0000-7000-8000-000000000001', '/TKV/HG/',    2, 'HR_TKV', 8),
  ('0193b200-0000-7000-8000-000000000109', 'QH',    'Công ty Than Quang Hanh - TKV',                                      '0193b200-0000-7000-8000-000000000001', '/TKV/QH/',    2, 'HR_TKV', 9),
  ('0193b200-0000-7000-8000-000000000110', 'TN',    'Công ty Than Thống Nhất - TKV',                                      '0193b200-0000-7000-8000-000000000001', '/TKV/TN/',    2, 'HR_TKV', 10),
  ('0193b200-0000-7000-8000-000000000111', 'KC',    'Công ty Than Khe Chàm - TKV',                                        '0193b200-0000-7000-8000-000000000001', '/TKV/KC/',    2, 'HR_TKV', 11),
  ('0193b200-0000-7000-8000-000000000112', 'HLG',   'Công ty Than Hạ Long - TKV',                                         '0193b200-0000-7000-8000-000000000001', '/TKV/HLG/',   2, 'HR_TKV', 12),
  ('0193b200-0000-7000-8000-000000000113', 'UB',    'Công ty Than Uông Bí - TKV',                                         '0193b200-0000-7000-8000-000000000001', '/TKV/UB/',    2, 'HR_TKV', 13),
  ('0193b200-0000-7000-8000-000000000114', 'NM',    'Công ty Than Nam Mẫu - TKV',                                         '0193b200-0000-7000-8000-000000000001', '/TKV/NM/',    2, 'HR_TKV', 14),
  ('0193b200-0000-7000-8000-000000000115', 'MD',    'Công ty Cổ phần Than Mông Dương - Vinacomin',                        '0193b200-0000-7000-8000-000000000001', '/TKV/MD/',    2, 'HR_TKV', 15),

  -- Khối Khai thác Than lộ thiên (3 đơn vị)
  ('0193b200-0000-7000-8000-000000000116', 'CS',    'Công ty Cổ phần Than Cao Sơn - TKV',                                 '0193b200-0000-7000-8000-000000000001', '/TKV/CS/',    2, 'HR_TKV', 16),
  ('0193b200-0000-7000-8000-000000000117', 'HT',    'Công ty Cổ phần Than Hà Tu - Vinacomin',                             '0193b200-0000-7000-8000-000000000001', '/TKV/HT/',    2, 'HR_TKV', 17),
  ('0193b200-0000-7000-8000-000000000118', 'DNCS',  'Công ty Cổ phần Than Đèo Nai - Cọc Sáu - TKV',                       '0193b200-0000-7000-8000-000000000001', '/TKV/DNCS/',  2, 'HR_TKV', 18),

  -- Khối Tuyển than, Kho vận & Cảng (5 đơn vị)
  ('0193b200-0000-7000-8000-000000000119', 'CO',    'Công ty Tuyển than Cửa Ông - TKV',                                   '0193b200-0000-7000-8000-000000000001', '/TKV/CO/',    2, 'HR_TKV', 19),
  ('0193b200-0000-7000-8000-000000000120', 'TTHG',  'Công ty Tuyển than Hòn Gai - Vinacomin',                             '0193b200-0000-7000-8000-000000000001', '/TKV/TTHG/',  2, 'HR_TKV', 20),
  ('0193b200-0000-7000-8000-000000000121', 'KVCP',  'Công ty Kho vận và Cảng Cẩm Phả - Vinacomin',                        '0193b200-0000-7000-8000-000000000001', '/TKV/KVCP/',  2, 'HR_TKV', 21),
  ('0193b200-0000-7000-8000-000000000122', 'KVDB',  'Công ty Kho vận Đá Bạc - Vinacomin',                                 '0193b200-0000-7000-8000-000000000001', '/TKV/KVDB/',  2, 'HR_TKV', 22),
  ('0193b200-0000-7000-8000-000000000123', 'KVHG',  'Công ty Kho vận Hòn Gai - Vinacomin',                                '0193b200-0000-7000-8000-000000000001', '/TKV/KVHG/',  2, 'HR_TKV', 23),

  -- Khối Điện lực, Khoáng sản, Nhôm & Hóa chất mỏ (9 đơn vị)
  ('0193b200-0000-7000-8000-000000000124', 'DL',    'Tổng Công ty Điện lực - TKV',                                        '0193b200-0000-7000-8000-000000000001', '/TKV/DL/',    2, 'HR_TKV', 24),
  ('0193b200-0000-7000-8000-000000000125', 'KS',    'Tổng Công ty Khoáng sản - TKV (VIMICO)',                             '0193b200-0000-7000-8000-000000000001', '/TKV/KS/',    2, 'HR_TKV', 25),
  ('0193b200-0000-7000-8000-000000000126', 'HCM',   'Tổng Công ty Công nghiệp Hóa chất mỏ - Vinacomin (MICCO)',           '0193b200-0000-7000-8000-000000000001', '/TKV/HCM/',   2, 'HR_TKV', 26),
  ('0193b200-0000-7000-8000-000000000127', 'CNMVB', 'Tổng Công ty Công nghiệp Mỏ Việt Bắc TKV - CTCP',                    '0193b200-0000-7000-8000-000000000001', '/TKV/CNMVB/', 2, 'HR_TKV', 27),
  ('0193b200-0000-7000-8000-000000000128', 'NHLD',  'Công ty Nhôm Lâm Đồng - TKV',                                        '0193b200-0000-7000-8000-000000000001', '/TKV/NHLD/',  2, 'HR_TKV', 28),
  ('0193b200-0000-7000-8000-000000000129', 'NHDN',  'Công ty Nhôm Đắk Nông - TKV',                                        '0193b200-0000-7000-8000-000000000001', '/TKV/NHDN/',  2, 'HR_TKV', 29),
  ('0193b200-0000-7000-8000-000000000130', 'DTP',   'Công ty Cổ phần Đồng Tả Phời - Vinacomin',                           '0193b200-0000-7000-8000-000000000001', '/TKV/DTP/',   2, 'HR_TKV', 30),
  ('0193b200-0000-7000-8000-000000000131', 'GTCB',  'Công ty Cổ phần Gang thép Cao Bằng',                                 '0193b200-0000-7000-8000-000000000001', '/TKV/GTCB/',  2, 'HR_TKV', 31),
  ('0193b200-0000-7000-8000-000000000132', 'NDCP',  'Công ty Nhiệt điện Cẩm Phả - TKV',                                   '0193b200-0000-7000-8000-000000000001', '/TKV/NDCP/',  2, 'HR_TKV', 32),

  -- Khối Cơ khí, Chế tạo máy, Xây lắp & Vật tư (6 đơn vị)
  ('0193b200-0000-7000-8000-000000000133', 'CKHG',  'Công ty Cổ phần Cơ khí Hòn Gai - Vinacomin',                         '0193b200-0000-7000-8000-000000000001', '/TKV/CKHG/',  2, 'HR_TKV', 33),
  ('0193b200-0000-7000-8000-000000000134', 'CTM',   'Công ty Cổ phần Chế tạo máy - Vinacomin (VMC)',                      '0193b200-0000-7000-8000-000000000001', '/TKV/CTM/',   2, 'HR_TKV', 34),
  ('0193b200-0000-7000-8000-000000000135', 'CKUB',  'Công ty Cổ phần Cơ khí Uông Bí - Vinacomin',                         '0193b200-0000-7000-8000-000000000001', '/TKV/CKUB/',  2, 'HR_TKV', 35),
  ('0193b200-0000-7000-8000-000000000136', 'CKMK',  'Công ty Cổ phần Cơ khí Mạo Khê - Vinacomin',                         '0193b200-0000-7000-8000-000000000001', '/TKV/CKMK/',  2, 'HR_TKV', 36),
  ('0193b200-0000-7000-8000-000000000137', 'XLMO',  'Công ty Xây lắp mỏ - TKV',                                           '0193b200-0000-7000-8000-000000000001', '/TKV/XLMO/',  2, 'HR_TKV', 37),
  ('0193b200-0000-7000-8000-000000000138', 'VTTKV', 'Công ty Cổ phần Vật tư - TKV',                                       '0193b200-0000-7000-8000-000000000001', '/TKV/VTTKV/', 2, 'HR_TKV', 38),

  -- Khối Khoa học công nghệ, Địa chất, Cấp cứu mỏ & Môi trường (6 đơn vị)
  ('0193b200-0000-7000-8000-000000000139', 'VKHCN', 'Viện Khoa học Công nghệ Mỏ - Vinacomin (IMSAT)',                     '0193b200-0000-7000-8000-000000000001', '/TKV/VKHCN/', 2, 'HR_TKV', 39),
  ('0193b200-0000-7000-8000-000000000140', 'TVDT',  'Công ty Cổ phần Tư vấn Đầu tư Mỏ và Công nghiệp - Vinacomin',        '0193b200-0000-7000-8000-000000000001', '/TKV/TVDT/',  2, 'HR_TKV', 40),
  ('0193b200-0000-7000-8000-000000000141', 'DCMO',  'Công ty Cổ phần Địa chất mỏ - TKV',                                  '0193b200-0000-7000-8000-000000000001', '/TKV/DCMO/',  2, 'HR_TKV', 41),
  ('0193b200-0000-7000-8000-000000000142', 'TTCC',  'Trung tâm Cấp cứu mỏ - Vinacomin',                                   '0193b200-0000-7000-8000-000000000001', '/TKV/TTCC/',  2, 'HR_TKV', 42),
  ('0193b200-0000-7000-8000-000000000143', 'MTMO',  'Công ty TNHH MTV Môi trường - TKV',                                  '0193b200-0000-7000-8000-000000000001', '/TKV/MTMO/',  2, 'HR_TKV', 43),
  ('0193b200-0000-7000-8000-000000000144', 'VITE',  'Công ty Cổ phần Tin học, Công nghệ, Môi trường - Vinacomin (VITE)',  '0193b200-0000-7000-8000-000000000001', '/TKV/VITE/',  2, 'HR_TKV', 44)
ON CONFLICT (code) DO UPDATE SET
  name              = EXCLUDED.name,
  parent_id         = EXCLUDED.parent_id,
  materialized_path = EXCLUDED.materialized_path,
  level             = EXCLUDED.level,
  sync_source       = EXCLUDED.sync_source,
  sort_order        = EXCLUDED.sort_order;

-- Cấp 3: Các Khoa/Phòng thuộc Trường VBS & Công trường/Phân xưởng trực thuộc đơn vị mỏ (phục vụ kiểm thử Data Scope T)
INSERT INTO organizations (id, code, name, parent_id, materialized_path, level, sync_source, sort_order)
VALUES
  -- Trực thuộc Trường VBS (/TKV/VBS/*)
  ('0193b200-0000-7000-8000-000000000301', 'VBS-PDT',  'Phòng Đào tạo & Quản lý Học viên - VBS',                  '0193b200-0000-7000-8000-000000000101', '/TKV/VBS/PDT/',  3, 'HR_TKV', 1),
  ('0193b200-0000-7000-8000-000000000302', 'VBS-CNTT', 'Trung tâm CNTT & Học liệu số - VBS',                       '0193b200-0000-7000-8000-000000000101', '/TKV/VBS/CNTT/', 3, 'HR_TKV', 2),
  ('0193b200-0000-7000-8000-000000000303', 'VBS-KQT',  'Khoa Quản trị Doanh nghiệp & Bồi dưỡng Chức danh - VBS',   '0193b200-0000-7000-8000-000000000101', '/TKV/VBS/KQT/',  3, 'HR_TKV', 3),

  -- Trực thuộc Công ty CP Than Hà Lầm (/TKV/HL/*)
  ('0193b200-0000-7000-8000-000000000311', 'HL-KT1',   'Công trường Khai thác Hầm lò 1 - Than Hà Lầm',             '0193b200-0000-7000-8000-000000000103', '/TKV/HL/KT1/',   3, 'HR_TKV', 1),
  ('0193b200-0000-7000-8000-000000000312', 'HL-KT2',   'Công trường Khai thác Hầm lò 2 - Than Hà Lầm',             '0193b200-0000-7000-8000-000000000103', '/TKV/HL/KT2/',   3, 'HR_TKV', 2),
  ('0193b200-0000-7000-8000-000000000313', 'HL-TG',    'Công trường Thông gió - Thoát nước - Than Hà Lầm',         '0193b200-0000-7000-8000-000000000103', '/TKV/HL/TG/',    3, 'HR_TKV', 3),
  ('0193b200-0000-7000-8000-000000000314', 'HL-TCLD',  'Phòng Tổ chức Lao động & Đào tạo - Than Hà Lầm',           '0193b200-0000-7000-8000-000000000103', '/TKV/HL/TCLD/',  3, 'HR_TKV', 4),

  -- Trực thuộc Công ty CP Than Núi Béo (/TKV/NB/*)
  ('0193b200-0000-7000-8000-000000000321', 'NB-KT1',   'Công trường Khai thác 1 - Than Núi Béo',                   '0193b200-0000-7000-8000-000000000104', '/TKV/NB/KT1/',   3, 'HR_TKV', 1),
  ('0193b200-0000-7000-8000-000000000322', 'NB-CDVT',  'Phân xưởng Cơ điện - Vận tải - Than Núi Béo',              '0193b200-0000-7000-8000-000000000104', '/TKV/NB/CDVT/',  3, 'HR_TKV', 2),

  -- Trực thuộc Công ty CP Than Cao Sơn (/TKV/CS/*) & Than Vàng Danh (/TKV/VD/*)
  ('0193b200-0000-7000-8000-000000000331', 'CS-VT1',   'Công trường Vận tải Ô tô 1 - Than Cao Sơn',                '0193b200-0000-7000-8000-000000000116', '/TKV/CS/VT1/',   3, 'HR_TKV', 1),
  ('0193b200-0000-7000-8000-000000000341', 'VD-KT1',   'Phân xưởng Khai thác Đào lò 1 - Than Vàng Danh',           '0193b200-0000-7000-8000-000000000105', '/TKV/VD/KT1/',   3, 'HR_TKV', 1)
ON CONFLICT (code) DO UPDATE SET
  name              = EXCLUDED.name,
  parent_id         = EXCLUDED.parent_id,
  materialized_path = EXCLUDED.materialized_path,
  level             = EXCLUDED.level,
  sync_source       = EXCLUDED.sync_source,
  sort_order        = EXCLUDED.sort_order;

-- =============================================================================
-- 2. DANH MỤC CHỨC DANH NHÂN SỰ (positions)
-- =============================================================================
INSERT INTO positions (id, code, name, group_name, description, sync_source, status)
VALUES
  ('0193b201-0000-7000-8000-000000000001', 'POS-CN-KTHL', 'Công nhân Khai thác mỏ hầm lò',            'Sản xuất & Kỹ thuật mỏ', 'Trực tiếp khai thác, chống giữ lò và vận hành gương lò chợ hầm lò.',          'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000002', 'POS-CN-CDVT', 'Công nhân Cơ điện - Vận hành thiết bị mỏ',  'Sản xuất & Kỹ thuật mỏ', 'Vận hành, bảo dưỡng thiết bị cơ điện, băng tải, tời trục và xe tải mỏ.',      'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000003', 'POS-KS-KTMO', 'Kỹ sư Khai thác & Thông gió mỏ',           'Kỹ thuật & An toàn',     'Thiết kế hộ chiếu khai thác, kiểm soát khí mỏ và thông gió hầm lò.',          'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000004', 'POS-CB-ATLD', 'Cán bộ An toàn - Vệ sinh lao động',        'Kỹ thuật & An toàn',     'Giám sát tuân thủ quy chuẩn ATVSLĐ, phòng chống cháy nổ và cứu hộ mỏ.',       'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000005', 'POS-QD-CTPX', 'Quản đốc Công trường / Phân xưởng',        'Quản lý cấp trung',      'Chỉ huy sản xuất, quản lý nhân lực và an toàn tại công trường/phân xưởng.',   'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000006', 'POS-TP-NV',   'Trưởng / Phó phòng Nghiệp vụ',             'Quản lý cấp trung',      'Quản lý chuyên môn phòng ban chức năng tại công ty thành viên TKV.',          'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000007', 'POS-CV-QLDT', 'Chuyên viên Quản lý Đào tạo',              'Nghiệp vụ Đào tạo',      'Lập kế hoạch đào tạo năm, mở lớp, tổ chức sát hạch và cấp chứng chỉ.',        'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000008', 'POS-GV-CH',   'Giảng viên Cơ hữu VBS',                    'Đội ngũ Giảng dạy',      'Giảng viên chuyên trách biên soạn học liệu, giảng dạy và coi thi tại VBS.',   'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000009', 'POS-GV-TG',   'Giảng viên Thỉnh giảng / Chuyên gia',      'Đội ngũ Giảng dạy',      'Chuyên gia cao cấp ngoài miền AD phối hợp giảng dạy chuyên đề chuyên sâu.',    'MANUAL', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000010', 'POS-CV-CNTT', 'Chuyên viên Quản trị Hệ thống CNTT',       'Công nghệ thông tin',    'Quản trị hạ tầng, phân quyền RBAC, đồng bộ AD/HR-TKV và giám sát ATTT.',       'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000011', 'POS-LD-DV',   'Ban Giám đốc Đơn vị thành viên',           'Lãnh đạo điều hành',     'Giám đốc / Phó Giám đốc các công ty thành viên theo dõi KPI đào tạo đơn vị.',  'HR_TKV', 'ACTIVE'),
  ('0193b201-0000-7000-8000-000000000012', 'POS-LD-TKV',  'Ban Giám hiệu VBS / Lãnh đạo Tập đoàn',    'Lãnh đạo điều hành',     'Ban Giám hiệu Trường VBS và Ban Lãnh đạo Tập đoàn TKV giám sát KPI & ROI.',    'HR_TKV', 'ACTIVE')
ON CONFLICT (code) DO UPDATE SET
  name        = EXCLUDED.name,
  group_name  = EXCLUDED.group_name,
  description = EXCLUDED.description,
  sync_source = EXCLUDED.sync_source,
  status      = EXCLUDED.status;

-- =============================================================================
-- 3. DANH MỤC DÙNG CHUNG (catalog_items: TOPICS & COST_TYPES — FR-ADM-03)
-- =============================================================================
INSERT INTO catalog_items (id, catalog_type, code, name, group_name, description, metadata, sort_order, sync_source, status)
VALUES
  -- Chủ đề & Phân nhóm đào tạo (TOPICS)
  ('0193b202-0000-7000-8000-000000000001', 'TOPICS', 'TOP-ATLD-NHOM16', 'Huấn luyện An toàn vệ sinh lao động (Nhóm 1–6)',       'An toàn & Kỹ thuật mỏ',  'Đào tạo và sát hạch định kỳ bắt buộc theo Nghị định 44/2016/NĐ-CP, thời hạn chứng chỉ 24 tháng.', '{"mandatory": true, "cert_validity_months": 24, "prevent_fast_forward": true}'::jsonb, 1, 'HR_TKV', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000002', 'TOPICS', 'TOP-KT-TGHL',     'Kỹ thuật Thông gió, Khí mỏ & Phòng chống cháy nổ',    'An toàn & Kỹ thuật mỏ',  'Kiểm soát khí mê-tan (CH4), vận hành trạm quạt gió chính và phương án ứng cứu sự cố hầm lò.',    '{"mandatory": true, "cert_validity_months": 24, "prevent_fast_forward": true}'::jsonb, 2, 'HR_TKV', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000003', 'TOPICS', 'TOP-NB-THOMO',    'Bồi dưỡng nghề & Thi nâng bậc thợ kỹ thuật mỏ',       'Kỹ thuật chuyên ngành',  'Ôn luyện lý thuyết và tay nghề thực hành nâng bậc công nhân khai thác, cơ điện, vận tải mỏ.',     '{"mandatory": false, "cert_validity_months": null, "prevent_fast_forward": true}'::jsonb, 3, 'HR_TKV', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000004', 'TOPICS', 'TOP-QT-CAPTRUNG', 'Quản trị Doanh nghiệp & Năng lực Quản đốc / Cấp phòng', 'Quản trị & Kinh doanh', 'Chương trình chuẩn hóa cán bộ quản lý cấp trung và quy hoạch nguồn lãnh đạo đơn vị TKV.',       '{"mandatory": false, "cert_validity_months": 60, "prevent_fast_forward": false}'::jsonb, 4, 'MANUAL', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000005', 'TOPICS', 'TOP-QT-TAICHINH', 'Quản trị Chi phí, Định mức Kinh tế - Kỹ thuật TKV',   'Quản trị & Kinh doanh',  'Quản trị giá thành công đoạn khai thác, đấu thầu vật tư và phân tích hiệu quả đầu tư mỏ.',        '{"mandatory": false, "cert_validity_months": null, "prevent_fast_forward": false}'::jsonb, 5, 'MANUAL', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000006', 'TOPICS', 'TOP-CDS-ATTT',    'Chuyển đổi số, Tự động hóa mỏ & An toàn thông tin',   'Công nghệ & Chuyển đổi số', 'Ứng dụng điều hành mỏ thông minh, AI/IoT công nghiệp và nhận thức ATTT Cấp độ 2.',            '{"mandatory": false, "cert_validity_months": 36, "prevent_fast_forward": false}'::jsonb, 6, 'MANUAL', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000007', 'TOPICS', 'TOP-VHDN-TKV',    'Văn hóa Doanh nghiệp TKV — Truyền thống Kỷ luật & Đồng tâm', 'Chính trị & Văn hóa DN', 'Hội nhập nhân sự mới, quy tắc ứng xử và truyền thống thợ mỏ Vinacomin.',                  '{"mandatory": true, "cert_validity_months": null, "prevent_fast_forward": false}'::jsonb, 7, 'HR_TKV', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000008', 'TOPICS', 'TOP-KNM-LANHDAO', 'Kỹ năng mềm, Giao tiếp điều hành & Huấn luyện kèm cặp', 'Kỹ năng mềm',            'Kỹ năng giao ca sản xuất hiệu quả, giải quyết xung đột và kèm cặp công nhân mới tại hiện trường.', '{"mandatory": false, "cert_validity_months": null, "prevent_fast_forward": false}'::jsonb, 8, 'MANUAL', 'ACTIVE'),

  -- Khoản mục chi phí đào tạo (COST_TYPES — khớp FR-PLN-05 & DATABASE.md class_costs)
  ('0193b202-0000-7000-8000-000000000101', 'COST_TYPES', 'INSTRUCTOR',     'Chi phí thù lao & công tác phí Giảng viên',           'Chi phí trực tiếp giảng dạy', 'Thù lao giờ giảng, biên soạn chuyên đề, chấm thi và lưu trú đi lại cho giảng viên.',       '{"budget_group": "DIRECT_TEACHING", "unit": "VND"}'::jsonb, 1, 'HR_TKV', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000102', 'COST_TYPES', 'MATERIAL_EQUIP', 'Chi phí học liệu, giáo trình & thiết bị thực hành',   'Chi phí học liệu & kỹ thuật', 'Sản xuất bài giảng Video/SCORM, in ấn tài liệu và khấu hao vật tư mô hình thực hành mỏ.', '{"budget_group": "LEARNING_MATERIALS", "unit": "VND"}'::jsonb, 2, 'HR_TKV', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000103', 'COST_TYPES', 'VENUE_OTHER',    'Chi phí hội trường, lưu trú học viên & tổ chức lớp',  'Chi phí tổ chức vận hành',    'Phòng học tập trung, xe đưa đón thực tế hiện trường, hậu cần lớp Offline/Blended.',         '{"budget_group": "OPERATIONS", "unit": "VND"}'::jsonb, 3, 'MANUAL', 'ACTIVE'),
  ('0193b202-0000-7000-8000-000000000104', 'COST_TYPES', 'EXAM_CERT',      'Chi phí tổ chức sát hạch, coi thi & cấp chứng chỉ',   'Chi phí khảo thí',            'Tổ chức ca thi tập trung, hội đồng sát hạch và phát hành phôi chứng chỉ VBS.',             '{"budget_group": "ASSESSMENT", "unit": "VND"}'::jsonb, 4, 'MANUAL', 'ACTIVE')
ON CONFLICT (catalog_type, code) DO UPDATE SET
  name        = EXCLUDED.name,
  group_name  = EXCLUDED.group_name,
  description = EXCLUDED.description,
  metadata    = EXCLUDED.metadata,
  sort_order  = EXCLUDED.sort_order,
  sync_source = EXCLUDED.sync_source,
  status      = EXCLUDED.status;

-- =============================================================================
-- 4. 5 VAI TRÒ HỆ THỐNG CỐT LÕI (roles — AGENT.md §4.1 & PRD.md §3.1)
-- =============================================================================
INSERT INTO roles (id, code, name, description, is_system)
VALUES
  ('0193b203-0000-7000-8000-000000000001', 'HV',   'Học viên',                    'Cán bộ, kỹ sư, công nhân viên thuộc các đơn vị TKV và học viên đối tác tham gia học tập & sát hạch.', TRUE),
  ('0193b203-0000-7000-8000-000000000002', 'GV',   'Giảng viên',                  'Giảng viên cơ hữu VBS và thỉnh giảng: biên soạn học liệu, giảng dạy, ra đề, coi thi, điểm danh & chấm bài.', TRUE),
  ('0193b203-0000-7000-8000-000000000003', 'CBQL', 'Cán bộ Quản lý Đào tạo',      'Chuyên viên Phòng Đào tạo VBS và cán bộ đào tạo đơn vị: lập kế hoạch, mở lớp, duyệt ĐK, xét hoàn thành & cấp chứng chỉ.', TRUE),
  ('0193b203-0000-7000-8000-000000000004', 'AD',   'Quản trị Hệ thống',           'Chuyên viên CNTT vận hành: quản lý người dùng, đồng bộ AD/HR-TKV, cấu hình ma trận RBAC, danh mục & giám sát Audit Log.', TRUE),
  ('0193b203-0000-7000-8000-000000000005', 'LD',   'Lãnh đạo',                    'Ban Giám hiệu VBS, Ban Lãnh đạo Tập đoàn TKV và Giám đốc các đơn vị thành viên theo dõi Dashboard KPI & ROI.', TRUE)
ON CONFLICT (code) DO UPDATE SET
  name        = EXCLUDED.name,
  description = EXCLUDED.description,
  is_system   = EXCLUDED.is_system;

-- =============================================================================
-- 5. MA TRẬN PHÂN QUYỀN RBAC 5 VAI TRÒ × 12 NHÓM QUYỀN = 60 QUY TẮC (PRD.md §3.2)
--    Phạm vi dữ liệu: A (All), T (Tree), O (Own), S (Self), NONE (Từ chối)
-- =============================================================================
WITH matrix (permission_code, hv_scope, gv_scope, cbql_scope, ad_scope, ld_scope) AS (
  VALUES
    -- 1. Xem & học khóa học
    ('COURSE_LEARN',      'S',    'O',    'T',    'A', 'T'),
    -- 2. Đăng ký / hủy đăng ký lớp học
    ('CLASS_ENROLL',      'S',    'NONE', 'T',    'A', 'NONE'),
    -- 3. Quản lý lớp học
    ('CLASS_MANAGE',      'NONE', 'O',    'T',    'A', 'NONE'),
    -- 4. Quản lý nội dung & thư viện học liệu
    ('MATERIAL_MANAGE',   'NONE', 'O',    'T',    'A', 'NONE'),
    -- 5. Ngân hàng câu hỏi, tạo đề & tổ chức ca thi
    ('EXAM_MANAGE',       'NONE', 'O',    'T',    'A', 'NONE'),
    -- 6. Giám sát thi trực tuyến & chấm điểm
    ('EXAM_PROCTOR',      'NONE', 'O',    'T',    'A', 'NONE'),
    -- 7. Điểm danh & nhập điểm quá trình
    ('ATTENDANCE_GRADE',  'NONE', 'O',    'T',    'A', 'NONE'),
    -- 8. Xét hoàn thành & cấp / thu hồi chứng chỉ
    ('CERT_COMPLETION',   'NONE', 'NONE', 'T',    'A', 'NONE'),
    -- 9. Kế hoạch năm, chi phí & duyệt nhu cầu
    ('PLAN_BUDGET',       'NONE', 'NONE', 'T',    'A', 'T'),
    -- 10. Quản lý người dùng & danh mục tổ chức
    ('USER_ORG_MANAGE',   'NONE', 'NONE', 'NONE', 'A', 'NONE'),
    -- 11. Phân quyền (RBAC), cấu hình & Audit Log
    ('RBAC_AUDIT_SYSTEM', 'NONE', 'NONE', 'NONE', 'A', 'NONE'),
    -- 12. Báo cáo thống kê & Dashboard KPI
    ('REPORT_VIEW',       'S',    'O',    'T',    'A', 'T')
),
expanded AS (
  SELECT 'HV'   AS role_code, permission_code, hv_scope   AS data_scope FROM matrix
  UNION ALL
  SELECT 'GV'   AS role_code, permission_code, gv_scope   AS data_scope FROM matrix
  UNION ALL
  SELECT 'CBQL' AS role_code, permission_code, cbql_scope AS data_scope FROM matrix
  UNION ALL
  SELECT 'AD'   AS role_code, permission_code, ad_scope   AS data_scope FROM matrix
  UNION ALL
  SELECT 'LD'   AS role_code, permission_code, ld_scope   AS data_scope FROM matrix
)
INSERT INTO role_permissions (role_id, permission_code, data_scope)
SELECT r.id, e.permission_code, e.data_scope
FROM expanded e
JOIN roles r ON r.code = e.role_code
ON CONFLICT (role_id, permission_code) DO UPDATE SET
  data_scope = EXCLUDED.data_scope,
  updated_at = NOW();

-- =============================================================================
-- 6. TÀI KHOẢN NGƯỜI DÙNG KHỞI TẠO ĐẠI DIỆN 5 VAI TRÒ & KIỂM THỬ CHỐNG IDOR
--    (Bao gồm cả tài khoản AD-Domain đồng bộ HR-TKV và tài khoản Cục bộ bật MFA)
-- =============================================================================
INSERT INTO users (
  id, employee_code, username, email, phone, full_name,
  org_id, position_id, auth_source, password_hash,
  mfa_enabled, mfa_secret_enc, hr_synced, status
)
VALUES
  -- 1. Quản trị Hệ thống CNTT Trường VBS (AD-Domain)
  (
    '0193b204-0000-7000-8000-000000000001',
    'TKV-VBS-0001',
    'admin.cntt@vbs.edu.vn',
    'admin.cntt@vbs.edu.vn',
    '0912300001',
    'Nguyễn Quốc Cường',
    '0193b200-0000-7000-8000-000000000302', -- Trung tâm CNTT & Học liệu số - VBS (/TKV/VBS/CNTT/)
    '0193b201-0000-7000-8000-000000000010', -- Chuyên viên Quản trị Hệ thống CNTT
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  ),
  -- 2. Ban Lãnh đạo Tập đoàn TKV / VBS (AD-Domain, Scope T từ /TKV/)
  (
    '0193b204-0000-7000-8000-000000000002',
    'TKV-HDTV-0008',
    'lanhdao.tkv@vinacomin.vn',
    'lanhdao.tkv@vinacomin.vn',
    '0912300002',
    'Trần Minh Đức',
    '0193b200-0000-7000-8000-000000000001', -- Tập đoàn TKV (/TKV/)
    '0193b201-0000-7000-8000-000000000012', -- Ban Giám hiệu VBS / Lãnh đạo Tập đoàn
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  ),
  -- 3. CBQL Phòng Đào tạo Trường VBS (AD-Domain, phụ trách đào tạo toàn Tập đoàn /TKV/)
  (
    '0193b204-0000-7000-8000-000000000003',
    'TKV-VBS-0018',
    'huong.lt@vbs.edu.vn',
    'huong.lt@vbs.edu.vn',
    '0912300003',
    'Lê Thu Hương',
    '0193b200-0000-7000-8000-000000000301', -- Phòng Đào tạo - VBS (/TKV/VBS/PDT/)
    '0193b201-0000-7000-8000-000000000007', -- Chuyên viên Quản lý Đào tạo
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  ),
  -- 4. CBQL phụ trách riêng Công ty Than Hà Lầm (kiểm thử DataScope T trên /TKV/HL/*)
  (
    '0193b204-0000-7000-8000-000000000004',
    'TKV-HL-0102',
    'cbql.halam@vinacomin.vn',
    'cbql.halam@vinacomin.vn',
    '0912300004',
    'Phạm Văn Hùng',
    '0193b200-0000-7000-8000-000000000103', -- Công ty CP Than Hà Lầm (/TKV/HL/)
    '0193b201-0000-7000-8000-000000000007', -- Chuyên viên Quản lý Đào tạo
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  ),
  -- 5. Giảng viên cơ hữu Trường VBS (AD-Domain)
  (
    '0193b204-0000-7000-8000-000000000005',
    'TKV-VBS-0045',
    'giangvien.vbs@vbs.edu.vn',
    'giangvien.vbs@vbs.edu.vn',
    '0912300005',
    'Đặng Quang Hải',
    '0193b200-0000-7000-8000-000000000303', -- Khoa Quản trị DN - VBS (/TKV/VBS/KQT/)
    '0193b201-0000-7000-8000-000000000008', -- Giảng viên Cơ hữu VBS
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  ),
  -- 6. Giảng viên thỉnh giảng ngoài miền AD (Tài khoản LOCAL bắt buộc bật MFA 2 lớp)
  (
    '0193b204-0000-7000-8000-000000000006',
    NULL,
    'chuyengia.atld@partner.vn',
    'chuyengia.atld@partner.vn',
    '0988700006',
    'TS. Vũ Hoàng Nam',
    '0193b200-0000-7000-8000-000000000101', -- Trường VBS (/TKV/VBS/)
    '0193b201-0000-7000-8000-000000000009', -- Giảng viên Thỉnh giảng / Chuyên gia
    'LOCAL',
    '$argon2id$v=19$m=65536,t=3,p=4$Vmtic1RrdkF0dHRMZXZlbDI$8qK0xP7zR4wY9mL2nJ5vC1bX6tQ3sF8dG4hA0kM9eU2',
    TRUE,
    'enc:aes256gcm:v1:JBSWY3DPEHPK3PXP',
    FALSE,
    'ACTIVE'
  ),
  -- 7. Học viên thuộc Công trường Khai thác Hầm lò 1 - Than Hà Lầm (/TKV/HL/KT1/, hr_synced = true)
  (
    '0193b204-0000-7000-8000-000000000007',
    '20260145',
    'an.nv@halamcoal.vn',
    'an.nv@halamcoal.vn',
    '0912300007',
    'Nguyễn Văn An',
    '0193b200-0000-7000-8000-000000000311', -- Công trường KT1 - Than Hà Lầm (/TKV/HL/KT1/)
    '0193b201-0000-7000-8000-000000000001', -- Công nhân Khai thác mỏ hầm lò
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  ),
  -- 8. Học viên thuộc Công ty Than Núi Béo (/TKV/NB/KT1/, hr_synced = true — kiểm thử chặn IDOR từ CBQL Hà Lầm)
  (
    '0193b204-0000-7000-8000-000000000008',
    '20260289',
    'binh.tt@nuibeocoal.vn',
    'binh.tt@nuibeocoal.vn',
    '0912300008',
    'Trần Thị Bình',
    '0193b200-0000-7000-8000-000000000321', -- Công trường KT1 - Than Núi Béo (/TKV/NB/KT1/)
    '0193b201-0000-7000-8000-000000000004', -- Cán bộ An toàn - Vệ sinh lao động
    'AD_DOMAIN',
    NULL,
    FALSE,
    NULL,
    TRUE,
    'ACTIVE'
  )
ON CONFLICT (username) DO UPDATE SET
  full_name   = EXCLUDED.full_name,
  org_id      = EXCLUDED.org_id,
  position_id = EXCLUDED.position_id,
  hr_synced   = EXCLUDED.hr_synced,
  status      = EXCLUDED.status;

-- Gán vai trò & phạm vi đơn vị (user_roles)
INSERT INTO user_roles (user_id, role_id, scoped_org_id, assigned_by)
VALUES
  -- Nguyễn Quốc Cường: Quản trị Hệ thống (AD)
  ('0193b204-0000-7000-8000-000000000001', '0193b203-0000-7000-8000-000000000004', NULL, NULL),
  -- Trần Minh Đức: Lãnh đạo Tập đoàn (LD trên toàn cây /TKV/)
  ('0193b204-0000-7000-8000-000000000002', '0193b203-0000-7000-8000-000000000005', '0193b200-0000-7000-8000-000000000001', '0193b204-0000-7000-8000-000000000001'),
  -- Lê Thu Hương: CBQL Phòng Đào tạo VBS (scoped_org_id = /TKV/ để điều phối 42+ đơn vị) + kiêm Học viên
  ('0193b204-0000-7000-8000-000000000003', '0193b203-0000-7000-8000-000000000003', '0193b200-0000-7000-8000-000000000001', '0193b204-0000-7000-8000-000000000001'),
  ('0193b204-0000-7000-8000-000000000003', '0193b203-0000-7000-8000-000000000001', NULL, '0193b204-0000-7000-8000-000000000001'),
  -- Phạm Văn Hùng: CBQL giới hạn riêng cây đơn vị Công ty Than Hà Lầm (/TKV/HL/)
  ('0193b204-0000-7000-8000-000000000004', '0193b203-0000-7000-8000-000000000003', '0193b200-0000-7000-8000-000000000103', '0193b204-0000-7000-8000-000000000001'),
  -- Đặng Quang Hải: Giảng viên cơ hữu (GV)
  ('0193b204-0000-7000-8000-000000000005', '0193b203-0000-7000-8000-000000000002', NULL, '0193b204-0000-7000-8000-000000000001'),
  -- TS. Vũ Hoàng Nam: Giảng viên thỉnh giảng (GV)
  ('0193b204-0000-7000-8000-000000000006', '0193b203-0000-7000-8000-000000000002', NULL, '0193b204-0000-7000-8000-000000000001'),
  -- Nguyễn Văn An: Học viên Than Hà Lầm (HV)
  ('0193b204-0000-7000-8000-000000000007', '0193b203-0000-7000-8000-000000000001', NULL, '0193b204-0000-7000-8000-000000000001'),
  -- Trần Thị Bình: Học viên Than Núi Béo (HV)
  ('0193b204-0000-7000-8000-000000000008', '0193b203-0000-7000-8000-000000000001', NULL, '0193b204-0000-7000-8000-000000000001')
ON CONFLICT (user_id, role_id) DO UPDATE SET
  scoped_org_id = EXCLUDED.scoped_org_id;

-- =============================================================================
-- 7. CẤU HÌNH HỆ THỐNG MẶC ĐỊNH (system_configs — FR-ADM-05 & P0.4 SIGNOFF)
-- =============================================================================
INSERT INTO system_configs (key, value, description, updated_by)
VALUES
  (
    'branding',
    '{
      "systemName": "E-Learning VBS",
      "organizationName": "Trường Quản trị Kinh doanh - Vinacomin (VBS)",
      "parentGroupName": "Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)",
      "primaryColor": "#1c498c",
      "accentColor": "#D99A2B",
      "fontFamily": "Be Vietnam Pro",
      "logoUrl": "/logo-school-round.png",
      "supportEmail": "daotao@vbs.edu.vn",
      "supportPhone": "0203 3851 555",
      "footerCopyright": "© 2026 Trường Quản trị Kinh doanh Vinacomin (VBS) — Tập đoàn TKV"
    }'::jsonb,
    'Nhận diện thương hiệu chuẩn Trường Quản trị Kinh doanh Vinacomin (VBS — TKV).',
    '0193b204-0000-7000-8000-000000000001'
  ),
  (
    'grading_scale',
    '{
      "scaleType": "SCALE_10",
      "maxScore": 10,
      "defaultPassScore": 7.0,
      "safetyMandatoryPassScore": 8.0,
      "roundingDecimals": 2,
      "mandatoryVideoMinPct": 95,
      "mandatoryMaxPlaybackRate": 1.0,
      "ranks": [
        { "code": "XUAT_SAC", "label": "Xuất sắc", "minScore": 9.0 },
        { "code": "GIOI",     "label": "Giỏi",     "minScore": 8.0 },
        { "code": "KHA",      "label": "Khá",      "minScore": 7.0 },
        { "code": "DAT",      "label": "Đạt",      "minScore": 5.0 },
        { "code": "CHUA_DAT", "label": "Chưa đạt", "minScore": 0.0 }
      ]
    }'::jsonb,
    'Cấu hình thang điểm 10, ngưỡng đạt sát hạch an toàn lao động và quy tắc chống tua video.',
    '0193b204-0000-7000-8000-000000000001'
  ),
  (
    'notification_templates',
    '{
      "enrollmentApproved": { "inApp": true, "email": true, "subjectPrefix": "[VBS E-Learning]" },
      "examReminder":       { "inApp": true, "email": true, "remindBeforeHours": [24, 2] },
      "certificateIssued":  { "inApp": true, "email": true, "certPrefix": "VBS" },
      "certExpiryWarning":  { "inApp": true, "email": true, "warnBeforeDays": [60, 30] },
      "postTrainingSurvey": { "inApp": true, "email": false, "anonymousDefault": true }
    }'::jsonb,
    'Cấu hình bật/tắt thông báo tự động in-app và email theo sự kiện đào tạo.',
    '0193b204-0000-7000-8000-000000000001'
  ),
  (
    'auth_policy',
    '{
      "securityLevel": "ATTT_CAP_DO_2_TCVN_11930_2017",
      "adSsoEnabled": true,
      "localMfaRequired": true,
      "passwordMinLength": 10,
      "passwordRequireMixedCaseNumberSymbol": true,
      "maxFailedLoginAttempts": 5,
      "lockoutDurationMinutes": 15,
      "idleSessionTimeoutMinutes": 30,
      "auditLogRetentionMonths": 24,
      "zeroExternalCdn": true
    }'::jsonb,
    'Chính sách xác thực kép, khóa tạm thời chống brute-force và lưu trữ kiểm toán ATTT Cấp độ 2.',
    '0193b204-0000-7000-8000-000000000001'
  )
ON CONFLICT (key) DO UPDATE SET
  value       = EXCLUDED.value,
  description = EXCLUDED.description,
  updated_by  = EXCLUDED.updated_by,
  updated_at  = NOW();

-- =============================================================================
-- 8. BẢN GHI NHẬT KÝ KIỂM TOÁN KHỞI NGUYÊN (GENESIS AUDIT LOG — APPEND-ONLY)
-- =============================================================================
INSERT INTO audit_logs (
  id, created_at, actor_id, actor_username, actor_org_id,
  category, action, target_type, target_id, target_label,
  ip_address, user_agent, changes_diff, outcome, integrity_hash
)
SELECT
  '0193b205-0000-7000-8000-000000000001',
  '2026-12-10 00:00:00+00'::timestamptz,
  '0193b204-0000-7000-8000-000000000001',
  'admin.cntt@vbs.edu.vn',
  '0193b200-0000-7000-8000-000000000302',
  'SYSTEM',
  'CREATE',
  'DATABASE_SCHEMA',
  'sprint1-attt-level2-init',
  'Khởi tạo CSDL E-Learning VBS (TKV) & Cây tổ chức 42+ đơn vị thành viên chuẩn ATTT Cấp độ 2',
  '127.0.0.1'::inet,
  'PostgreSQL/16 Init Seed Runner',
  '{"organizations_seeded": 56, "rbac_rules_seeded": 60, "audit_immutability": "ENABLED"}'::jsonb,
  'SUCCESS',
  encode(digest(convert_to('GENESIS|2026-12-10T00:00:00Z|SYSTEM|CREATE|sprint1-attt-level2-init', 'UTF8'), 'sha256'), 'hex')
WHERE NOT EXISTS (
  SELECT 1 FROM audit_logs
  WHERE id = '0193b205-0000-7000-8000-000000000001'
    AND created_at = '2026-12-10 00:00:00+00'::timestamptz
);

COMMIT;

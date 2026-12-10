import { z } from 'zod';
import {
  ACCOUNT_STATUSES,
  AUDIT_ACTIONS,
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  AUTH_SOURCES,
  CATALOG_TYPES,
  DATA_SCOPES,
  ROLES,
  SYNC_SOURCES,
  WORKSPACES,
} from './enums';
import { PERMISSION_CODES } from './rbac';

export const RoleCodeSchema = z.enum(ROLES, {
  errorMap: () => ({ message: 'Vai trò không hợp lệ (chỉ chấp nhận HV, GV, CBQL, AD, LD).' }),
});

export const WorkspaceCodeSchema = z.enum(WORKSPACES);

export const DataScopeSchema = z.enum(DATA_SCOPES, {
  errorMap: () => ({ message: 'Phạm vi dữ liệu không hợp lệ (chỉ chấp nhận A, T, O, S, NONE).' }),
});

export const AuthSourceSchema = z.enum(AUTH_SOURCES, {
  errorMap: () => ({ message: 'Nguồn xác thực phải là AD_DOMAIN hoặc LOCAL.' }),
});

export const AccountStatusSchema = z.enum(ACCOUNT_STATUSES, {
  errorMap: () => ({ message: 'Trạng thái tài khoản không hợp lệ.' }),
});

export const SyncSourceSchema = z.enum(SYNC_SOURCES);
export const CatalogTypeSchema = z.enum(CATALOG_TYPES);
export const PermissionCodeSchema = z.enum(PERMISSION_CODES);
export const AuditCategorySchema = z.enum(AUDIT_CATEGORIES);
export const AuditActionSchema = z.enum(AUDIT_ACTIONS);
export const AuditOutcomeSchema = z.enum(AUDIT_OUTCOMES);

const VN_PHONE_REGEX = /^(0|\+84)[0-9]{8,10}$/;

/**
 * Quy chuẩn mật khẩu mạnh tuân thủ ATTT Cấp độ 2:
 * Tối thiểu 10 ký tự, bao gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.
 */
export const PasswordPolicySchema = z
  .string({ required_error: 'Vui lòng nhập mật khẩu.' })
  .min(10, 'Mật khẩu phải có ít nhất 10 ký tự theo quy chuẩn ATTT Cấp độ 2.')
  .max(128, 'Mật khẩu không được vượt quá 128 ký tự.')
  .regex(/[A-Z]/, 'Mật khẩu phải chứa ít nhất 1 chữ cái viết hoa (A-Z).')
  .regex(/[a-z]/, 'Mật khẩu phải chứa ít nhất 1 chữ cái viết thường (a-z).')
  .regex(/[0-9]/, 'Mật khẩu phải chứa ít nhất 1 chữ số (0-9).')
  .regex(
    /[^A-Za-z0-9]/,
    'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (ví dụ: !@#$%^&*...).'
  );

/**
 * Đăng nhập tài khoản cục bộ (/api/v1/auth/login)
 */
export const LoginRequestSchema = z.object({
  username: z
    .string({ required_error: 'Vui lòng nhập tên đăng nhập hoặc email.' })
    .trim()
    .min(1, 'Vui lòng nhập tên đăng nhập hoặc email.')
    .max(150, 'Tên đăng nhập không được vượt quá 150 ký tự.'),
  password: z
    .string({ required_error: 'Vui lòng nhập mật khẩu.' })
    .min(1, 'Vui lòng nhập mật khẩu.')
    .max(200, 'Mật khẩu không hợp lệ.'),
});
export type LoginRequestDto = z.infer<typeof LoginRequestSchema>;

/**
 * Callback đăng nhập SSO AD-Domain (/api/v1/auth/sso/callback)
 */
export const SsoCallbackSchema = z.object({
  code: z.string().trim().optional(),
  state: z.string().trim().optional(),
  username: z.string().trim().optional(),
  ticket: z.string().trim().optional(),
});
export type SsoCallbackDto = z.infer<typeof SsoCallbackSchema>;

/**
 * Xác thực OTP 6 chữ số (/api/v1/auth/mfa/verify)
 */
export const MfaVerifySchema = z.object({
  mfaChallengeToken: z
    .string({ required_error: 'Thiếu mã phiên xác thực MFA.' })
    .trim()
    .min(1, 'Thiếu mã phiên xác thực MFA. Vui lòng đăng nhập lại.'),
  otpCode: z
    .string({ required_error: 'Vui lòng nhập mã xác thực OTP 6 chữ số.' })
    .trim()
    .regex(/^\d{6}$/, 'Mã xác thực OTP phải gồm đúng 6 chữ số.'),
});
export type MfaVerifyDto = z.infer<typeof MfaVerifySchema>;

/**
 * Cập nhật hồ sơ cá nhân (/api/v1/me/profile)
 * Lưu ý: Giữ lại các trường gốc tùy chọn (employeeCode, fullName, orgId, positionId) để Backend
 * phát hiện và trả đúng mã lỗi 403 HR_SYNCED_FIELD_READONLY khi tài khoản có hrSynced = true.
 */
export const UpdateProfileSchema = z.object({
  phone: z
    .string()
    .trim()
    .refine((val) => val === '' || VN_PHONE_REGEX.test(val), {
      message: 'Số điện thoại không hợp lệ (ví dụ: 0912345678 hoặc +84912345678).',
    })
    .nullable()
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(2048, 'Đường dẫn ảnh đại diện quá dài.')
    .nullable()
    .optional(),
  employeeCode: z.string().trim().max(50).nullable().optional(),
  fullName: z.string().trim().min(2, 'Họ và tên phải có ít nhất 2 ký tự.').max(150).optional(),
  orgId: z.string().trim().min(1).optional(),
  positionId: z.string().trim().nullable().optional(),
});
export type UpdateProfileDto = z.infer<typeof UpdateProfileSchema>;

/**
 * Đổi mật khẩu tài khoản cục bộ (/api/v1/me/change-password)
 */
export const ChangePasswordSchema = z
  .object({
    currentPassword: z
      .string({ required_error: 'Vui lòng nhập mật khẩu hiện tại.' })
      .min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
    newPassword: PasswordPolicySchema,
    confirmPassword: z.string().optional(),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.',
    path: ['newPassword'],
  })
  .refine(
    (data) =>
      data.confirmPassword === undefined ||
      data.confirmPassword === '' ||
      data.confirmPassword === data.newPassword,
    {
      message: 'Mật khẩu xác nhận không khớp với mật khẩu mới.',
      path: ['confirmPassword'],
    }
  );
export type ChangePasswordDto = z.infer<typeof ChangePasswordSchema>;

/**
 * Schema biểu mẫu đổi mật khẩu trên Frontend (bắt buộc nhập lại mật khẩu xác nhận)
 */
export const ChangePasswordFormSchema = z
  .object({
    currentPassword: z
      .string({ required_error: 'Vui lòng nhập mật khẩu hiện tại.' })
      .min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
    newPassword: PasswordPolicySchema,
    confirmPassword: z
      .string({ required_error: 'Vui lòng nhập lại mật khẩu mới.' })
      .min(1, 'Vui lòng nhập lại mật khẩu mới.'),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.',
    path: ['newPassword'],
  })
  .refine((data) => data.confirmPassword === data.newPassword, {
    message: 'Mật khẩu xác nhận không khớp với mật khẩu mới.',
    path: ['confirmPassword'],
  });
export type ChangePasswordFormDto = z.infer<typeof ChangePasswordFormSchema>;

export const UserRoleAssignmentSchema = z.object({
  role: RoleCodeSchema,
  scopedOrgId: z.string().trim().nullable().optional(),
});

/**
 * Tạo mới tài khoản người dùng (/api/v1/admin/users)
 */
export const CreateUserSchema = z.object({
  username: z
    .string({ required_error: 'Vui lòng nhập tên đăng nhập.' })
    .trim()
    .min(3, 'Tên đăng nhập phải có ít nhất 3 ký tự.')
    .max(100, 'Tên đăng nhập không được vượt quá 100 ký tự.'),
  fullName: z
    .string({ required_error: 'Vui lòng nhập họ và tên đầy đủ.' })
    .trim()
    .min(2, 'Họ và tên phải có ít nhất 2 ký tự.')
    .max(150, 'Họ và tên không được vượt quá 150 ký tự.'),
  employeeCode: z
    .string()
    .trim()
    .max(50, 'Mã nhân viên không được vượt quá 50 ký tự.')
    .nullable()
    .optional(),
  email: z
    .union([
      z.string().trim().email('Địa chỉ email không đúng định dạng.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((val) => (val === '' ? null : val)),
  phone: z
    .string()
    .trim()
    .refine((val) => val === '' || VN_PHONE_REGEX.test(val), {
      message: 'Số điện thoại không hợp lệ.',
    })
    .nullable()
    .optional()
    .transform((val) => (val === '' ? null : val)),
  orgId: z
    .string({ required_error: 'Vui lòng chọn đơn vị trực thuộc.' })
    .trim()
    .min(1, 'Vui lòng chọn đơn vị trực thuộc.'),
  positionId: z.string().trim().nullable().optional(),
  authSource: AuthSourceSchema.default('LOCAL'),
  password: PasswordPolicySchema.optional(),
  mfaEnabled: z.boolean().optional(),
  hrSynced: z.boolean().optional(),
  roles: z
    .array(RoleCodeSchema)
    .min(1, 'Phải gán ít nhất 1 vai trò cho tài khoản người dùng.'),
  roleAssignments: z.array(UserRoleAssignmentSchema).optional(),
  status: AccountStatusSchema.default('ACTIVE'),
});
export type CreateUserDto = z.input<typeof CreateUserSchema>;

/**
 * Cập nhật tài khoản người dùng (/api/v1/admin/users/:id)
 */
export const UpdateUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ và tên phải có ít nhất 2 ký tự.')
    .max(150, 'Họ và tên không được vượt quá 150 ký tự.')
    .optional(),
  employeeCode: z.string().trim().max(50).nullable().optional(),
  email: z
    .union([
      z.string().trim().email('Địa chỉ email không đúng định dạng.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((val) => (val === '' ? null : val)),
  phone: z
    .string()
    .trim()
    .refine((val) => val === '' || VN_PHONE_REGEX.test(val), {
      message: 'Số điện thoại không hợp lệ.',
    })
    .nullable()
    .optional()
    .transform((val) => (val === '' ? null : val)),
  orgId: z.string().trim().min(1, 'Đơn vị trực thuộc không được để trống.').optional(),
  positionId: z.string().trim().nullable().optional(),
  roles: z
    .array(RoleCodeSchema)
    .min(1, 'Tài khoản phải có ít nhất 1 vai trò.')
    .optional(),
  roleAssignments: z.array(UserRoleAssignmentSchema).optional(),
  status: AccountStatusSchema.optional(),
  mfaEnabled: z.boolean().optional(),
  resetMfa: z.boolean().optional(),
  unlockAccount: z.boolean().optional(),
  newPassword: PasswordPolicySchema.optional(),
});
export type UpdateUserDto = z.input<typeof UpdateUserSchema>;

/**
 * Nhập danh sách người dùng từ CSV / Excel (/api/v1/admin/users/import)
 */
export const ImportUserRowSchema = z.object({
  employeeCode: z.string().trim().nullable().optional(),
  username: z.string().trim().min(2, 'Thiếu tên đăng nhập.'),
  fullName: z.string().trim().min(2, 'Thiếu họ và tên.'),
  email: z.string().trim().nullable().optional(),
  phone: z.string().trim().nullable().optional(),
  orgCode: z.string().trim().optional(),
  orgId: z.string().trim().optional(),
  positionCode: z.string().trim().nullable().optional(),
  positionId: z.string().trim().nullable().optional(),
  roles: z.union([z.array(RoleCodeSchema), z.string()]).optional(),
  authSource: AuthSourceSchema.optional(),
  password: z.string().optional(),
});

export const ImportUsersRequestSchema = z.object({
  rows: z.array(ImportUserRowSchema).optional(),
  csvContent: z.string().optional(),
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
});
export type ImportUsersRequestDto = z.infer<typeof ImportUsersRequestSchema>;

/**
 * Tạo / cập nhật Danh mục Dùng chung (/api/v1/admin/catalogs/:type)
 */
export const UpsertCatalogItemSchema = z.object({
  id: z.string().trim().optional(),
  code: z
    .string({ required_error: 'Vui lòng nhập mã danh mục.' })
    .trim()
    .min(1, 'Mã danh mục không được để trống.')
    .max(64, 'Mã danh mục tối đa 64 ký tự.'),
  name: z
    .string({ required_error: 'Vui lòng nhập tên danh mục.' })
    .trim()
    .min(2, 'Tên danh mục phải có ít nhất 2 ký tự.')
    .max(255, 'Tên danh mục tối đa 255 ký tự.'),
  parentId: z.string().trim().nullable().optional(),
  category: z.string().trim().max(120).nullable().optional(),
  groupName: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  syncSource: SyncSourceSchema.default('MANUAL'),
  status: z.enum(['ACTIVE', 'DRAFT', 'INACTIVE']).default('ACTIVE'),
});
export type UpsertCatalogItemDto = z.input<typeof UpsertCatalogItemSchema>;

/**
 * Cập nhật Ma trận Phân quyền RBAC 5 × 12 (/api/v1/admin/rbac/matrix)
 */
const RolePermissionRecordSchema = z.object({
  COURSE_LEARN: DataScopeSchema,
  CLASS_ENROLL: DataScopeSchema,
  CLASS_MANAGE: DataScopeSchema,
  MATERIAL_MANAGE: DataScopeSchema,
  EXAM_MANAGE: DataScopeSchema,
  EXAM_PROCTOR: DataScopeSchema,
  ATTENDANCE_GRADE: DataScopeSchema,
  CERT_COMPLETION: DataScopeSchema,
  PLAN_BUDGET: DataScopeSchema,
  USER_ORG_MANAGE: DataScopeSchema,
  RBAC_AUDIT_SYSTEM: DataScopeSchema,
  REPORT_VIEW: DataScopeSchema,
});

export const UpdateRbacMatrixSchema = z.object({
  matrix: z.object({
    HV: RolePermissionRecordSchema,
    GV: RolePermissionRecordSchema,
    CBQL: RolePermissionRecordSchema,
    AD: RolePermissionRecordSchema,
    LD: RolePermissionRecordSchema,
  }),
});
export type UpdateRbacMatrixDto = z.infer<typeof UpdateRbacMatrixSchema>;

/**
 * Cập nhật Thiết lập Cấu hình Hệ thống (/api/v1/admin/settings)
 */
export const BrandingSettingsSchema = z.object({
  systemName: z.string().trim().min(2, 'Tên hệ thống không được để trống.').max(200),
  organizationName: z.string().trim().min(2, 'Tên trường/đơn vị không được để trống.').max(200),
  parentGroupName: z.string().trim().min(2).max(200),
  logoUrl: z.string().trim().min(1),
  primaryColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Mã màu chủ đạo phải ở dạng HEX (#RRGGBB).'),
  accentColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Mã màu nhấn phải ở dạng HEX (#RRGGBB).'),
  supportEmail: z.string().trim().email('Email hỗ trợ không hợp lệ.'),
  supportHotline: z.string().trim().min(6, 'Số điện thoại hỗ trợ không hợp lệ.').max(30),
  footerText: z.string().trim().max(300),
});

export const GradingScaleSettingsSchema = z.object({
  scaleType: z.enum(['SCALE_10', 'SCALE_100']),
  defaultPassScore: z.number().min(0, 'Điểm đạt không được âm.').max(100, 'Điểm đạt tối đa là 100.'),
  roundingMode: z.enum(['HALF_UP', 'ONE_DECIMAL', 'TWO_DECIMALS']),
  mandatoryVideoMinPct: z.number().min(50).max(100),
  maxExamViolations: z.number().int().min(1).max(10),
});

export const NotificationTemplateToggleSchema = z.object({
  eventKey: z.enum([
    'ENROLLMENT_APPROVED',
    'EXAM_REMINDER',
    'CERT_ISSUED',
    'POST_COURSE_SURVEY',
    'ACCOUNT_SECURITY',
  ]),
  label: z.string().trim().min(2),
  description: z.string().trim().optional(),
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  subjectTemplate: z.string().trim().min(2, 'Tiêu đề thông báo không được để trống.').max(250),
});

export const AuthPolicySettingsSchema = z.object({
  adSsoEnabled: z.boolean(),
  localMfaRequired: z.boolean(),
  lockoutThreshold: z.number().int().min(3).max(10),
  lockoutDurationMinutes: z.number().int().min(5).max(120),
  accessTokenTtlMinutes: z.number().int().min(5).max(60),
  auditRetentionMonths: z.number().int().min(12).max(60),
});

export const UpdateSystemSettingsSchema = z.object({
  branding: BrandingSettingsSchema.optional(),
  grading: GradingScaleSettingsSchema.optional(),
  notifications: z.array(NotificationTemplateToggleSchema).optional(),
  authPolicy: AuthPolicySettingsSchema.optional(),
});
export type UpdateSystemSettingsDto = z.infer<typeof UpdateSystemSettingsSchema>;

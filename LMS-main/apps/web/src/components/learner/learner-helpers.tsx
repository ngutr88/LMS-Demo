'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import {
  CLASS_STATUS_LABELS_VN,
  DELIVERY_MODE_LABELS_VN,
  ENROLLMENT_STATUS_LABELS_VN,
  LEARNER_COURSE_FILTER_STATUS_LABELS_VN,
  MATERIAL_TYPE_LABELS_VN,
  type ClassStatus,
  type CoursePrerequisiteDto,
  type DeliveryMode,
  type EnrollmentStatus,
  type LearnerCourseFilterStatus,
  type MaterialType,
} from '@lms/shared-types';
import { formatNumberVN, normalizeSearchVN } from '@lms/design-tokens';
import type { LmsApiError } from '@lms/api-client';
import type { BadgeVariant } from '@/components/ui/badge';

/**
 * Danh sách ảnh bìa khóa học nội bộ trong apps/web/public/course-covers/
 * Tuyệt đối không dùng URL CDN ngoài để tuân thủ mạng Intranet TKV (0 external CDN).
 */
export const LOCAL_COURSE_COVERS = [
  '/course-covers/safety.jpg',
  '/course-covers/cybersecurity.jpg',
  '/course-covers/time-management.jpg',
  '/course-covers/excel.jpg',
  '/course-covers/analytics.jpg',
  '/course-covers/leadership.jpg',
  '/course-covers/digital.jpg',
  '/course-covers/environment.jpg',
] as const;

export function resolveCourseCoverUrl(
  coverImageUrl: string | null | undefined,
  seedText?: string | null
): string {
  const trimmed = coverImageUrl?.trim();
  if (trimmed && trimmed.startsWith('/course-covers/')) {
    return trimmed;
  }
  if (trimmed && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  const normalized = normalizeSearchVN(seedText);
  if (normalized) {
    if (
      normalized.includes('an toàn lao động') ||
      normalized.includes('atld') ||
      normalized.includes('atvsld') ||
      normalized.includes('hầm lò') ||
      normalized.includes('bảo hộ')
    ) {
      return '/course-covers/safety.jpg';
    }
    if (
      normalized.includes('an toàn thông tin') ||
      normalized.includes('attt') ||
      normalized.includes('bảo mật') ||
      normalized.includes('mạng')
    ) {
      return '/course-covers/cybersecurity.jpg';
    }
    if (normalized.includes('thời gian') || normalized.includes('hiệu suất')) {
      return '/course-covers/time-management.jpg';
    }
    if (normalized.includes('excel') || normalized.includes('bảng tính') || normalized.includes('kế toán')) {
      return '/course-covers/excel.jpg';
    }
    if (normalized.includes('dữ liệu') || normalized.includes('phân tích') || normalized.includes('tài chính')) {
      return '/course-covers/analytics.jpg';
    }
    if (normalized.includes('lãnh đạo') || normalized.includes('quản trị') || normalized.includes('điều hành')) {
      return '/course-covers/leadership.jpg';
    }
    if (normalized.includes('chuyển đổi số') || normalized.includes('công nghệ') || normalized.includes('số hóa')) {
      return '/course-covers/digital.jpg';
    }
    if (normalized.includes('môi trường') || normalized.includes('xanh') || normalized.includes('khí thải')) {
      return '/course-covers/environment.jpg';
    }

    let hash = 0;
    for (let i = 0; i < normalized.length; i += 1) {
      hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
    }
    return LOCAL_COURSE_COVERS[hash % LOCAL_COURSE_COVERS.length];
  }

  return LOCAL_COURSE_COVERS[0];
}

export const LEARNER_STATUS_PILL_STYLE: Record<
  LearnerCourseFilterStatus,
  { label: string; coverBadgeClass: string; badgeVariant: BadgeVariant }
> = {
  IN_PROGRESS: {
    label: 'Đang học',
    coverBadgeClass: 'bg-success text-white',
    badgeVariant: 'success',
  },
  COMPLETED: {
    label: 'Hoàn thành',
    coverBadgeClass: 'bg-[#64748B] text-white',
    badgeVariant: 'neutral',
  },
  OPEN_ENROLLMENT: {
    label: 'Mở đăng ký',
    coverBadgeClass: 'bg-accent text-white',
    badgeVariant: 'accent',
  },
  NOT_ENROLLED: {
    label: 'Chưa đăng ký',
    coverBadgeClass: 'bg-info text-white',
    badgeVariant: 'brand',
  },
  MANDATORY: {
    label: 'Bắt buộc',
    coverBadgeClass: 'bg-danger text-white',
    badgeVariant: 'danger',
  },
  OVERDUE: {
    label: 'Quá hạn',
    coverBadgeClass: 'bg-[#B91C1C] text-white',
    badgeVariant: 'danger',
  },
};

export function getLearnerStatusLabel(status: LearnerCourseFilterStatus): string {
  return LEARNER_STATUS_PILL_STYLE[status]?.label ?? LEARNER_COURSE_FILTER_STATUS_LABELS_VN[status];
}

export const DELIVERY_MODE_SHORT_VN: Record<DeliveryMode, string> = {
  ONLINE: 'Online',
  OFFLINE: 'Offline',
  BLENDED: 'Blended',
};

export function getDeliveryModeLabel(mode: DeliveryMode): string {
  return DELIVERY_MODE_LABELS_VN[mode] ?? mode;
}

export const CLASS_STATUS_BADGE_VARIANT: Record<ClassStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  OPEN_ENROLLMENT: 'success',
  IN_PROGRESS: 'brand',
  COMPLETED: 'neutral',
  CANCELLED: 'danger',
};

export function getClassStatusLabel(status: ClassStatus): string {
  return CLASS_STATUS_LABELS_VN[status] ?? status;
}

export const ENROLLMENT_STATUS_BADGE_VARIANT: Record<EnrollmentStatus, BadgeVariant> = {
  ACTIVE: 'success',
  PENDING_APPROVAL: 'warning',
  WAITLISTED: 'accent',
  COMPLETED: 'brand',
  REJECTED: 'danger',
  DROPPED: 'neutral',
};

export function getEnrollmentStatusLabel(status: EnrollmentStatus): string {
  return ENROLLMENT_STATUS_LABELS_VN[status] ?? status;
}

export function getMaterialTypeLabel(type: MaterialType): string {
  return MATERIAL_TYPE_LABELS_VN[type] ?? type;
}

export function formatDurationSecondsVN(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '';
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)} phút`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
}

export function formatFileSizeVN(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${formatNumberVN(kb, 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${formatNumberVN(mb, 1)} MB`;
  const gb = mb / 1024;
  return `${formatNumberVN(gb, 2)} GB`;
}

export interface MissingPrereqItem {
  courseId: string | null;
  courseCode?: string | null;
  courseTitle: string;
  competencyName?: string | null;
  minCompetencyLevel?: number | null;
}

/**
 * Trích xuất danh sách điều kiện tiên quyết chưa đạt từ payload lỗi 409 CLASS_PREREQ_NOT_MET,
 * có fallback sang danh sách prerequisites của khóa học nếu backend chỉ trả message.
 */
export function extractMissingPrerequisites(
  error: LmsApiError | null,
  coursePrerequisites: CoursePrerequisiteDto[] = []
): MissingPrereqItem[] {
  const details = error?.details;
  const parsed: MissingPrereqItem[] = [];

  if (details && typeof details === 'object') {
    const rawList =
      (Array.isArray(details.missingPrerequisites) && details.missingPrerequisites) ||
      (Array.isArray(details.prerequisites) && details.prerequisites) ||
      (Array.isArray(details.missingCourses) && details.missingCourses) ||
      null;

    if (rawList) {
      for (const item of rawList) {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const courseId =
            (typeof rec.prereqCourseId === 'string' && rec.prereqCourseId) ||
            (typeof rec.courseId === 'string' && rec.courseId) ||
            (typeof rec.id === 'string' && rec.id) ||
            null;
          const courseCode =
            (typeof rec.prereqCourseCode === 'string' && rec.prereqCourseCode) ||
            (typeof rec.code === 'string' && rec.code) ||
            null;
          const courseTitle =
            (typeof rec.prereqCourseTitle === 'string' && rec.prereqCourseTitle) ||
            (typeof rec.title === 'string' && rec.title) ||
            (typeof rec.name === 'string' && rec.name) ||
            (courseCode ? `Khóa học ${courseCode}` : 'Khóa học tiên quyết bắt buộc');
          const competencyName =
            typeof rec.prereqCompetencyName === 'string' ? rec.prereqCompetencyName : null;
          const minCompetencyLevel =
            typeof rec.minCompetencyLevel === 'number' ? rec.minCompetencyLevel : null;

          parsed.push({
            courseId,
            courseCode,
            courseTitle,
            competencyName,
            minCompetencyLevel,
          });
        }
      }
    } else if (typeof details.prereqCourseId === 'string' || typeof details.prereqCourseTitle === 'string') {
      parsed.push({
        courseId: typeof details.prereqCourseId === 'string' ? details.prereqCourseId : null,
        courseCode: typeof details.prereqCourseCode === 'string' ? details.prereqCourseCode : null,
        courseTitle:
          typeof details.prereqCourseTitle === 'string'
            ? details.prereqCourseTitle
            : 'Khóa học tiên quyết bắt buộc',
      });
    }
  }

  if (parsed.length > 0) {
    return parsed;
  }

  return coursePrerequisites.map((p) => ({
    courseId: p.prereqCourseId ?? null,
    courseCode: p.prereqCourseCode ?? null,
    courseTitle:
      p.prereqCourseTitle ??
      (p.prereqCourseCode
        ? `Khóa học ${p.prereqCourseCode}`
        : p.prereqCompetencyName
          ? `Năng lực: ${p.prereqCompetencyName}`
          : 'Điều kiện tiên quyết bắt buộc'),
    competencyName: p.prereqCompetencyName ?? null,
    minCompetencyLevel: p.minCompetencyLevel ?? null,
  }));
}

export function LearnerAccessDeniedFallback() {
  return (
    <div className="vbs-card mx-auto my-8 max-w-xl p-8 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h2 className="text-[17px] font-bold text-vbs-text">
        Không có quyền truy cập Không gian Học viên
      </h2>
      <p className="mt-2 text-[13.5px] leading-relaxed text-vbs-muted">
        Vai trò đang hoạt động của bạn chưa được cấp quyền{' '}
        <code className="rounded bg-vbs-bg px-1.5 py-0.5 text-[12px] font-semibold text-brand">
          COURSE_LEARN
        </code>
        . Vui lòng chuyển sang vai trò <strong>Học viên (HV)</strong> trên thanh công cụ phía trên
        hoặc liên hệ Quản trị hệ thống VBS.
      </p>
      <div className="mt-5 flex justify-center">
        <Link href="/learner/dashboard" className="vbs-btn vbs-btn-secondary">
          Quay về Trang chủ
        </Link>
      </div>
    </div>
  );
}

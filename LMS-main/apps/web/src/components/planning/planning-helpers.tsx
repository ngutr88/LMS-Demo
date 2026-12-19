'use client';

import React from 'react';
import { Star } from 'lucide-react';
import {
  ANNUAL_PLAN_ITEM_STATUS_LABELS_VN,
  ANNUAL_PLAN_STATUS_LABELS_VN,
  COMPETENCY_GROUP_LABELS_VN,
  COST_CATEGORY_LABELS_VN,
  INSTRUCTOR_TYPE_LABELS_VN,
  NEED_REQUEST_STATUS_LABELS_VN,
  NEED_SURVEY_QUESTION_TYPE_LABELS_VN,
  NEED_SURVEY_STATUS_LABELS_VN,
  PLAN_QUARTER_LABELS_VN,
  type AnnualPlanItemStatus,
  type AnnualPlanStatus,
  type CompetencyGroup,
  type CostCategory,
  type InstructorType,
  type NeedRequestStatus,
  type NeedSurveyQuestionType,
  type NeedSurveyStatus,
  type OrganizationTreeNodeDto,
  type PlanQuarter,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge, type BadgeVariant } from '@/components/ui/badge';

/* ============================================================================
 * Định dạng Tiền tệ VNĐ & Cây đơn vị TKV
 * ========================================================================== */

export function formatVndFull(amount: number | null | undefined, fallback = '0 VNĐ'): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return fallback;
  return `${formatNumberVN(Math.round(amount), 0)} VNĐ`;
}

export function formatVndCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '0 VNĐ';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) {
    return `${formatNumberVN(amount / 1_000_000_000, 2)} tỷ VNĐ`;
  }
  if (abs >= 1_000_000) {
    return `${formatNumberVN(amount / 1_000_000, 1)} tr VNĐ`;
  }
  return `${formatNumberVN(Math.round(amount), 0)} VNĐ`;
}

export interface FlatOrgOption {
  id: string;
  code: string;
  name: string;
  label: string;
  level: number;
}

export function flattenOrgTreeOptions(
  nodes: OrganizationTreeNodeDto[] | undefined,
  depth = 0
): FlatOrgOption[] {
  if (!nodes || nodes.length === 0) return [];
  const result: FlatOrgOption[] = [];
  for (const node of nodes) {
    const indent = depth === 0 ? '' : `${'\u00A0\u00A0'.repeat(Math.max(0, depth - 1))}└ `;
    result.push({
      id: node.id,
      code: node.code,
      name: node.name,
      label: `${indent}${node.name} (${node.code})`,
      level: depth,
    });
    if (node.children && node.children.length > 0) {
      result.push(...flattenOrgTreeOptions(node.children, depth + 1));
    }
  }
  return result;
}

/* ============================================================================
 * Nhãn & Badge Trạng thái Nghiệp vụ Kế hoạch — Khung năng lực (100% Tiếng Việt)
 * ========================================================================== */

export const COST_CATEGORY_DISPLAY_LABELS_VN: Record<CostCategory, string> = {
  INSTRUCTOR: 'Thù lao giảng viên',
  MATERIAL_EQUIP: 'Học liệu & thiết bị',
  VENUE_OTHER: 'Hội trường & tổ chức',
};

export const INSTRUCTOR_TYPE_DISPLAY_LABELS_VN: Record<InstructorType, string> = {
  INTERNAL: 'Cơ hữu VBS / Nội bộ TKV',
  VISITING: 'Chuyên gia thỉnh giảng',
};

export function CompetencyGroupBadge({ group }: { group: CompetencyGroup }) {
  const variant: BadgeVariant =
    group === 'BAT_BUOC' ? 'danger' : group === 'CHUYEN_MON' ? 'brand' : 'accent';
  return <Badge variant={variant}>{COMPETENCY_GROUP_LABELS_VN[group] ?? group}</Badge>;
}

export function AnnualPlanStatusBadge({ status }: { status: AnnualPlanStatus }) {
  const variant: BadgeVariant =
    status === 'APPROVED'
      ? 'success'
      : status === 'PENDING_APPROVAL'
        ? 'warning'
        : status === 'REJECTED'
          ? 'danger'
          : 'neutral';
  return <Badge variant={variant}>{ANNUAL_PLAN_STATUS_LABELS_VN[status] ?? status}</Badge>;
}

export function AnnualPlanItemStatusBadge({ status }: { status: AnnualPlanItemStatus | string }) {
  const known = status as AnnualPlanItemStatus;
  const variant: BadgeVariant =
    known === 'COMPLETED' || known === 'ON_TRACK'
      ? 'success'
      : known === 'IN_PROGRESS'
        ? 'brand'
        : known === 'DELAYED'
          ? 'warning'
          : 'neutral';
  const label = ANNUAL_PLAN_ITEM_STATUS_LABELS_VN[known] ?? status;
  return <Badge variant={variant}>{label}</Badge>;
}

export function PlanQuarterBadge({ quarter }: { quarter: PlanQuarter }) {
  const variant: BadgeVariant =
    quarter === 'Q1'
      ? 'brand'
      : quarter === 'Q2'
        ? 'success'
        : quarter === 'Q3'
          ? 'accent'
          : 'warning';
  return <Badge variant={variant}>{PLAN_QUARTER_LABELS_VN[quarter] ?? quarter}</Badge>;
}

export function NeedSurveyStatusBadge({ status }: { status: NeedSurveyStatus }) {
  const variant: BadgeVariant =
    status === 'OPEN' ? 'success' : status === 'DRAFT' ? 'warning' : 'neutral';
  return <Badge variant={variant}>{NEED_SURVEY_STATUS_LABELS_VN[status] ?? status}</Badge>;
}

export function NeedSurveyQuestionTypeBadge({ type }: { type: NeedSurveyQuestionType }) {
  const variant: BadgeVariant =
    type === 'MULTIPLE_CHOICE'
      ? 'brand'
      : type === 'SINGLE_CHOICE'
        ? 'success'
        : type === 'NUMBER'
          ? 'accent'
          : 'neutral';
  return <Badge variant={variant}>{NEED_SURVEY_QUESTION_TYPE_LABELS_VN[type] ?? type}</Badge>;
}

export function NeedRequestStatusBadge({ status }: { status: NeedRequestStatus }) {
  const variant: BadgeVariant =
    status === 'APPROVED' ? 'success' : status === 'PENDING' ? 'warning' : 'danger';
  return <Badge variant={variant}>{NEED_REQUEST_STATUS_LABELS_VN[status] ?? status}</Badge>;
}

export function CostCategoryBadge({ category }: { category: CostCategory }) {
  const variant: BadgeVariant =
    category === 'INSTRUCTOR'
      ? 'brand'
      : category === 'MATERIAL_EQUIP'
        ? 'accent'
        : 'success';
  return (
    <Badge variant={variant}>
      {COST_CATEGORY_DISPLAY_LABELS_VN[category] ?? COST_CATEGORY_LABELS_VN[category] ?? category}
    </Badge>
  );
}

export function InstructorTypeBadge({ type }: { type: InstructorType }) {
  const variant: BadgeVariant = type === 'INTERNAL' ? 'brand' : 'accent';
  return (
    <Badge variant={variant}>
      {INSTRUCTOR_TYPE_DISPLAY_LABELS_VN[type] ?? INSTRUCTOR_TYPE_LABELS_VN[type] ?? type}
    </Badge>
  );
}

/* ============================================================================
 * Hiển thị Thang Cấp độ Năng lực 1..5 & Đánh giá Sao Giảng viên
 * ========================================================================== */

export function CompetencyLevelBar({
  requiredLevel,
  maxLevel = 5,
}: {
  requiredLevel: number;
  maxLevel?: number;
}) {
  const safeMax = Math.min(5, Math.max(1, maxLevel || 5));
  const safeReq = Math.min(safeMax, Math.max(1, requiredLevel || 1));

  return (
    <div className="inline-flex items-center gap-2">
      <div className="flex items-center gap-1" aria-hidden="true">
        {Array.from({ length: safeMax }).map((_, idx) => {
          const level = idx + 1;
          const active = level <= safeReq;
          return (
            <span
              key={level}
              className={`h-2.5 w-4 rounded-[3px] transition-colors ${
                active
                  ? safeReq >= 4
                    ? 'bg-brand'
                    : safeReq === 3
                      ? 'bg-[#2D65B5]'
                      : 'bg-accent'
                  : 'bg-[#E4E9F2]'
              }`}
            />
          );
        })}
      </div>
      <span className="vbs-tabular text-[12px] font-bold text-vbs-text">
        Cấp {safeReq}/{safeMax}
      </span>
    </div>
  );
}

export function StarRatingDisplay({
  rating,
  showCountLabel,
}: {
  rating: number | null | undefined;
  showCountLabel?: string;
}) {
  if (rating === null || rating === undefined || !Number.isFinite(rating) || rating <= 0) {
    return <span className="text-[12px] text-vbs-faint">Chưa có đánh giá</span>;
  }
  const rounded = Math.round(rating * 10) / 10;

  return (
    <div className="inline-flex items-center gap-1.5">
      <div className="flex items-center gap-0.5 text-accent" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, idx) => {
          const filled = idx + 1 <= Math.round(rounded);
          return (
            <Star
              key={idx}
              className={`h-3.5 w-3.5 ${
                filled ? 'fill-accent text-accent' : 'fill-transparent text-[#CDD5E4]'
              }`}
            />
          );
        })}
      </div>
      <strong className="vbs-tabular text-[13px] font-bold text-[#A87114]">
        {formatNumberVN(rounded, 1)}
      </strong>
      {showCountLabel ? (
        <span className="text-[11.5px] text-vbs-faint">({showCountLabel})</span>
      ) : null}
    </div>
  );
}

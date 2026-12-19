'use client';

import React from 'react';
import {
  AI_PROVIDER_MODE_LABELS_VN,
  API_ERROR_DEFAULT_MESSAGES_VN,
  BADGE_CRITERIA_TYPE_LABELS_VN,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  RECERT_ALERT_STATUS_LABELS_VN,
  RECERT_ALERT_WINDOW_LABELS_VN,
  REWARD_CATEGORY_LABELS_VN,
  XP_REASON_CODE_LABELS_VN,
  type AiProviderMode,
  type ApiErrorCode,
  type BadgeCriteriaType,
  type ExamDifficulty,
  type ExamQuestionType,
  type GeneratedAiQuestionDraftDto,
  type RecertAlertStatus,
  type RecertAlertWindow,
  type RewardCategory,
  type RewardRedemptionStatus,
  type XpReasonCode,
} from '@lms/shared-types';
import { isLmsApiError } from '@lms/api-client';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge, type BadgeVariant } from '@/components/ui/badge';

/* ============================================================================
 * Error Extraction & Vietnamese Error Mapping
 * ========================================================================== */

export interface ExtractedPhase3Error {
  message: string;
  code?: string;
  status?: number;
  traceId?: string;
}

export function extractPhase3Error(
  error: unknown,
  fallback = 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại sau.'
): ExtractedPhase3Error {
  if (isLmsApiError(error)) {
    const knownDefault =
      error.code in API_ERROR_DEFAULT_MESSAGES_VN
        ? API_ERROR_DEFAULT_MESSAGES_VN[error.code as ApiErrorCode]
        : undefined;
    return {
      message: error.message || knownDefault || fallback,
      code: String(error.code),
      status: error.status,
      traceId: error.traceId,
    };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message };
  }
  return { message: fallback };
}

/* ============================================================================
 * Status & Category Badges (100% Tiếng Việt chuẩn VBS–TKV)
 * ========================================================================== */

export function XpReasonBadge({ reasonCode, label }: { reasonCode: XpReasonCode; label?: string }) {
  const variantMap: Record<XpReasonCode, BadgeVariant> = {
    LESSON_COMPLETED: 'brand',
    EXAM_PASSED: 'success',
    ATTENDANCE_PRESENT: 'success',
    CERT_ISSUED: 'accent',
    DISCUSSION_HELPFUL: 'brand',
    BADGE_BONUS: 'warning',
    REWARD_REDEEM: 'danger',
  };
  return (
    <Badge variant={variantMap[reasonCode] ?? 'neutral'}>
      {label || XP_REASON_CODE_LABELS_VN[reasonCode] || reasonCode}
    </Badge>
  );
}

export function BadgeCriteriaPill({ criteriaType }: { criteriaType: BadgeCriteriaType }) {
  const variantMap: Record<BadgeCriteriaType, BadgeVariant> = {
    XP_MILESTONE: 'brand',
    COURSES_COMPLETED: 'success',
    EXAM_EXCELLENCE: 'accent',
    ATTENDANCE_COUNT: 'success',
    UNIT_TOP_FIVE: 'accent',
    SAFETY_CHAMPION: 'danger',
    FORUM_CONTRIBUTOR: 'warning',
  };
  return (
    <Badge variant={variantMap[criteriaType] ?? 'neutral'}>
      {BADGE_CRITERIA_TYPE_LABELS_VN[criteriaType] ?? criteriaType}
    </Badge>
  );
}

export function RewardCategoryBadge({ category }: { category: RewardCategory }) {
  const variantMap: Record<RewardCategory, BadgeVariant> = {
    LEARNING_MATERIAL: 'brand',
    CANTEEN_VOUCHER: 'accent',
    SAFETY_GEAR_GIFT: 'success',
    HONOR_TITLE: 'warning',
  };
  return (
    <Badge variant={variantMap[category] ?? 'neutral'}>
      {REWARD_CATEGORY_LABELS_VN[category] ?? category}
    </Badge>
  );
}

export const REDEMPTION_STATUS_LABELS_VN: Record<RewardRedemptionStatus, string> = {
  ISSUED: 'Đang hiệu lực',
  USED: 'Đã sử dụng',
  CANCELLED: 'Đã hoàn / Hủy',
};

export function RedemptionStatusBadge({ status }: { status: RewardRedemptionStatus }) {
  const variant: BadgeVariant =
    status === 'ISSUED' ? 'success' : status === 'USED' ? 'neutral' : 'danger';
  return <Badge variant={variant}>{REDEMPTION_STATUS_LABELS_VN[status] ?? status}</Badge>;
}

export function RecertWindowBadge({
  windowDays,
  daysRemaining,
}: {
  windowDays: RecertAlertWindow;
  daysRemaining?: number;
}) {
  const isCritical = windowDays === 30 || (typeof daysRemaining === 'number' && daysRemaining <= 30);
  return (
    <Badge variant={isCritical ? 'danger' : 'warning'}>
      {RECERT_ALERT_WINDOW_LABELS_VN[windowDays] ?? `Còn dưới ${windowDays} ngày`}
    </Badge>
  );
}

export function RecertStatusBadge({ status }: { status: RecertAlertStatus }) {
  const variantMap: Record<RecertAlertStatus, BadgeVariant> = {
    PENDING: 'warning',
    NOTIFIED: 'brand',
    ENROLLED_RENEWAL: 'success',
  };
  return (
    <Badge variant={variantMap[status] ?? 'neutral'}>
      {RECERT_ALERT_STATUS_LABELS_VN[status] ?? status}
    </Badge>
  );
}

export function AiProviderBadge({ mode }: { mode: AiProviderMode }) {
  const variant: BadgeVariant = mode === 'LOCAL_RAG' ? 'brand' : 'accent';
  return <Badge variant={variant}>{AI_PROVIDER_MODE_LABELS_VN[mode] ?? mode}</Badge>;
}

export function AiQuestionDifficultyBadge({ difficulty }: { difficulty: ExamDifficulty }) {
  const variant: BadgeVariant =
    difficulty === 'EASY' ? 'success' : difficulty === 'MEDIUM' ? 'warning' : 'danger';
  return <Badge variant={variant}>{EXAM_DIFFICULTY_LABELS_VN[difficulty] ?? difficulty}</Badge>;
}

export function AiQuestionTypeBadge({ type }: { type: ExamQuestionType }) {
  return <Badge variant="brand">{EXAM_QUESTION_TYPE_LABELS_VN[type] ?? type}</Badge>;
}

export function formatRelevancePctVN(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return '—';
  }
  const pct = score <= 1 ? score * 100 : score;
  return `${formatNumberVN(Math.min(100, Math.max(0, pct)), 0)}%`;
}

export function isDraftChoiceCorrect(
  draft: Pick<GeneratedAiQuestionDraftDto, 'type' | 'correctAnswer'>,
  choiceId: string
): boolean {
  if (draft.correctAnswer === undefined || draft.correctAnswer === null) {
    return false;
  }
  if (draft.type === 'SINGLE' || draft.type === 'TRUE_FALSE') {
    return String(draft.correctAnswer) === choiceId;
  }
  if (draft.type === 'MULTIPLE' && Array.isArray(draft.correctAnswer)) {
    return draft.correctAnswer.map(String).includes(choiceId);
  }
  return false;
}

/* ============================================================================
 * Safe Intranet Markdown Renderer (Zero External Deps, 0 dangerouslySetInnerHTML)
 * ========================================================================== */

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-vbs-text">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-[12.5px] font-semibold text-brand"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function SafeMarkdownView({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; text: string }> = [];
  let keySeq = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0]?.ordered ?? false;
    const items = [...listItems];
    listItems = [];
    if (isOrdered) {
      blocks.push(
        <ol
          key={`ol-${keySeq++}`}
          className="my-2 list-decimal space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-vbs-text"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item.text)}</li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul
          key={`ul-${keySeq++}`}
          className="my-2 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-vbs-text"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item.text)}</li>
          ))}
        </ul>
      );
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushList();
      blocks.push(
        <h4
          key={`h4-${keySeq++}`}
          className="mt-3 text-[14px] font-bold leading-snug text-brand first:mt-0"
        >
          {renderInlineMarkdown(trimmed.slice(4))}
        </h4>
      );
      continue;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      flushList();
      const headingText = trimmed.replace(/^#{1,2}\s+/, '');
      blocks.push(
        <h3
          key={`h3-${keySeq++}`}
          className="mt-3.5 text-[15px] font-bold leading-snug text-vbs-text first:mt-0"
        >
          {renderInlineMarkdown(headingText)}
        </h3>
      );
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0]?.ordered) {
        flushList();
      }
      listItems.push({ ordered: false, text: bulletMatch[1] ?? '' });
      continue;
    }

    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0]?.ordered) {
        flushList();
      }
      listItems.push({ ordered: true, text: orderedMatch[1] ?? '' });
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushList();
      blocks.push(
        <blockquote
          key={`bq-${keySeq++}`}
          className="my-2 rounded-r-lg border-l-3 border-l-brand bg-brand-50/70 px-3.5 py-2 text-[13px] italic text-vbs-muted"
        >
          {renderInlineMarkdown(trimmed.slice(2))}
        </blockquote>
      );
      continue;
    }

    flushList();
    blocks.push(
      <p
        key={`p-${keySeq++}`}
        className="my-1.5 text-[13.5px] leading-relaxed text-vbs-text first:mt-0 last:mb-0"
      >
        {renderInlineMarkdown(trimmed)}
      </p>
    );
  }

  flushList();

  return <div className="space-y-1">{blocks}</div>;
}

/* ============================================================================
 * Suggested Prompts & Sample Curriculum Excerpts (VBS–TKV Mining Safety)
 * ========================================================================== */

export const AI_TUTOR_STARTER_QUESTIONS_VN: ReadonlyArray<{
  topic: string;
  question: string;
}> = [
  {
    topic: 'Kiểm soát khí Mê-tan hầm lò',
    question:
      'Ngưỡng nồng độ khí Mê-tan (CH4) tối đa cho phép tại gương lò khai thác và quy trình cắt điện khẩn cấp theo QCVN 01:2011/BCT là bao nhiêu?',
  },
  {
    topic: 'Thông gió & tự cứu hầm lò',
    question:
      'Khi phát hiện sự cố mất gió cục bộ hoặc cháy nội sinh dưới hầm lò, công nhân khai thác phải sử dụng bình tự cứu cách ly và thoát hiểm theo nguyên tắc nào?',
  },
  {
    topic: 'An toàn nổ mìn lộ thiên & hầm lò',
    question:
      'Quy định về bán kính vùng nguy hiểm, hiệu lệnh cảnh báo và thời gian chờ kiểm tra bãi mìn câm sau khi khởi nổ của Tập đoàn TKV gồm những bước nào?',
  },
  {
    topic: 'An toàn điện mỏ & phòng nổ',
    question:
      'Tiêu chuẩn thiết bị điện phòng nổ (Ex) và chế độ kiểm tra rơ-le rò điện hàng ca trong hầm lò than có khí Mê-tan được quy định ra sao?',
  },
];

export const SAMPLE_CURRICULUM_EXCERPTS_VN: ReadonlyArray<{
  label: string;
  topic: string;
  text: string;
}> = [
  {
    label: 'QCVN 01:2011/BCT — Kiểm soát khí Mê-tan (CH4) & Cắt điện hầm lò',
    topic: 'An toàn khí mỏ & thông gió hầm lò',
    text: `Theo Quy chuẩn kỹ thuật quốc gia về an toàn trong khai thác than hầm lò (QCVN 01:2011/BCT) và Quy định quản lý khí mỏ của Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV):
1. Tại luồng gió thải của gương lò khai thác, gương lò chuẩn bị và buồng máy, nồng độ khí Mê-tan (CH4) không được vượt quá 1,0%. Khi nồng độ CH4 đạt tới 1,0% phải lập tức ngừng nổ mìn, ngừng vận hành máy khấu và tăng cường thông gió.
2. Khi cảm biến khí tự động ghi nhận nồng độ CH4 tại gương lò hoặc luồng gió thải khu vực đạt từ 1,5% trở lên, hệ thống quan trắc khí tập trung phải tự động cắt toàn bộ nguồn điện động lực vào khu vực, công nhân phải ngừng làm việc, rút ra luồng gió sạch và báo ngay cho Trực ban điều hành mỏ.
3. Trong luồng gió thải chung của cánh mỏ hoặc toàn mỏ, hàm lượng khí CH4 tối đa không được vượt quá 0,75%. Nghiêm cấm đóng điện trở lại khi chưa đo kiểm tra trực tiếp nồng độ CH4 xuống dưới 1,0% và chưa có lệnh của Quản đốc thông gió hoặc Phó Giám đốc kỹ thuật an toàn.`,
  },
  {
    label: 'Quy chuẩn An toàn Điện mỏ & Thiết bị Phòng nổ Ex d I',
    topic: 'An toàn điện mỏ hầm lò',
    text: `Quy định vận hành an toàn trang thiết bị điện hầm lò tại các đơn vị khai thác than TKV:
1. Toàn bộ động cơ, khởi động từ, biến áp và đèn chiếu sáng lắp đặt trong mỏ hầm lò có khí Mê-tan và bụi than nổ bắt buộc phải đạt cấp phòng nổ mỏ chuyên dụng (ký hiệu Ex d I hoặc Ex ia I) còn tem kiểm định hiệu lực.
2. Mạng lưới điện hạ áp cung cấp cho thiết bị dưới hầm lò phải là mạng trung tính cách ly đối với đất và bắt buộc trang bị rơ-le bảo vệ rò điện tự động tác động cắt trong thời gian không quá 0,2 giây khi điện trở cách điện giảm dưới ngưỡng an toàn.
3. Trước mỗi ca sản xuất, thợ cơ điện trực ca phải thử tác động của rơ-le bảo vệ rò điện và ghi sổ nhật ký vận hành trạm điện; tuyệt đối nghiêm cấm mở nắp vỏ phòng nổ để sửa chữa khi chưa cắt điện và khóa liên động cơ khí (LOTO).`,
  },
];

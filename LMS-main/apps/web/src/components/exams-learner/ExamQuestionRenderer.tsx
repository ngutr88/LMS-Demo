'use client';

import React from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  FileText,
  Info,
  Link2,
  XCircle,
} from 'lucide-react';
import type { ExamChoiceDto, ExamRoomQuestionDto } from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';
import { countWordsVN, resolveTrueFalseChoices } from './exam-learner-utils';

export interface ExamQuestionRendererProps {
  question: ExamRoomQuestionDto;
  value: unknown;
  disabled?: boolean;
  onChange: (nextValue: unknown) => void;
}

function normalizeSelectedArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function normalizeMatchingMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'string') {
      result[k] = v;
    }
  }
  return result;
}

function resolveOptionLetter(choice: ExamChoiceDto, index: number): string {
  const cleanId = choice.id.trim();
  if (cleanId.length <= 3) {
    return cleanId.toUpperCase();
  }
  return String.fromCharCode(65 + (index % 26));
}

export function ExamQuestionRenderer({
  question,
  value,
  disabled = false,
  onChange,
}: ExamQuestionRendererProps) {
  // 1. SINGLE (Một lựa chọn — Radio)
  if (question.type === 'SINGLE') {
    const selectedId = typeof value === 'string' ? value : '';

    return (
      <div className="space-y-3" role="radiogroup" aria-label="Chọn một phương án đúng">
        {question.choices.map((choice, index) => {
          const isSelected = selectedId === choice.id;
          const letter = resolveOptionLetter(choice, index);

          return (
            <label
              key={choice.id}
              className={cn(
                'group flex min-h-[64px] cursor-pointer items-center gap-3.5 rounded-[11px] border px-4 py-3.5 transition-all',
                isSelected
                  ? 'border-brand bg-brand-50/75 shadow-[0_0_0_1px_rgba(28,73,140,0.2)]'
                  : 'border-vbs-border bg-vbs-surface hover:border-brand/45 hover:bg-vbs-surface2',
                disabled && 'cursor-not-allowed opacity-70'
              )}
            >
              <input
                type="radio"
                name={`single_${question.id}`}
                value={choice.id}
                checked={isSelected}
                disabled={disabled}
                onChange={() => onChange(choice.id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-[14px] font-bold transition-colors',
                  isSelected
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-borderStrong bg-vbs-surface2 text-vbs-text group-hover:border-brand group-hover:text-brand'
                )}
              >
                {letter}
              </span>
              <span
                className={cn(
                  'flex-1 text-[14.5px] leading-relaxed',
                  isSelected ? 'font-semibold text-vbs-text' : 'text-vbs-text'
                )}
              >
                {choice.text}
              </span>
              {isSelected ? <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" /> : null}
            </label>
          );
        })}
      </div>
    );
  }

  // 2. MULTIPLE (Nhiều lựa chọn — Checkbox + Ghi chú chấm từng phần)
  if (question.type === 'MULTIPLE') {
    const selectedIds = normalizeSelectedArray(value);

    const toggleChoice = (choiceId: string) => {
      if (disabled) return;
      const exists = selectedIds.includes(choiceId);
      const next = exists
        ? selectedIds.filter((id) => id !== choiceId)
        : [...selectedIds, choiceId];
      onChange(next);
    };

    return (
      <div className="space-y-3.5">
        <div className="flex items-start gap-2.5 rounded-[10px] border border-brand/20 bg-brand-50/70 px-3.5 py-2.5 text-[12.5px] text-brand">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-bold">Câu hỏi nhiều lựa chọn:</span> Chọn tất cả các phương án
            đúng. Hệ thống áp dụng quy chế <strong>chấm điểm từng phần</strong> theo tỷ lệ ý đúng
            đạt được.
          </div>
        </div>

        <div className="space-y-3" role="group" aria-label="Chọn một hoặc nhiều phương án đúng">
          {question.choices.map((choice, index) => {
            const isSelected = selectedIds.includes(choice.id);
            const letter = resolveOptionLetter(choice, index);

            return (
              <label
                key={choice.id}
                className={cn(
                  'group flex min-h-[64px] cursor-pointer items-center gap-3.5 rounded-[11px] border px-4 py-3.5 transition-all',
                  isSelected
                    ? 'border-brand bg-brand-50/75 shadow-[0_0_0_1px_rgba(28,73,140,0.2)]'
                    : 'border-vbs-border bg-vbs-surface hover:border-brand/45 hover:bg-vbs-surface2',
                  disabled && 'cursor-not-allowed opacity-70'
                )}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={disabled}
                  onChange={() => toggleChoice(choice.id)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border text-[13.5px] font-bold transition-colors',
                    isSelected
                      ? 'border-brand bg-brand text-white'
                      : 'border-vbs-borderStrong bg-vbs-surface2 text-vbs-text group-hover:border-brand group-hover:text-brand'
                  )}
                >
                  {isSelected ? <Check className="h-4 w-4 stroke-[2.6]" /> : letter}
                </span>
                <span
                  className={cn(
                    'flex-1 text-[14.5px] leading-relaxed',
                    isSelected ? 'font-semibold text-vbs-text' : 'text-vbs-text'
                  )}
                >
                  <span className="mr-1.5 font-bold text-brand">{letter}.</span>
                  {choice.text}
                </span>
                {isSelected ? <CheckSquare className="h-5 w-5 shrink-0 text-brand" /> : null}
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. TRUE_FALSE (2 nút Đúng / Sai trực quan rõ ràng)
  if (question.type === 'TRUE_FALSE') {
    const tfChoices = resolveTrueFalseChoices(question.choices);
    const currentStr =
      typeof value === 'boolean' ? String(value) : typeof value === 'string' ? value : '';

    return (
      <div className="space-y-3">
        <p className="text-[12.5px] font-medium text-vbs-muted">
          Chọn nhận định <strong>Đúng</strong> hoặc <strong>Sai</strong> cho mệnh đề trên:
        </p>
        <div
          className="grid gap-3.5 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Chọn Đúng hoặc Sai"
        >
          {tfChoices.map((choice, idx) => {
            const normalizedId = choice.id.toLowerCase();
            const isTrueOption =
              normalizedId === 'true' ||
              choice.text.trim().toLocaleLowerCase('vi').startsWith('đúng') ||
              (idx === 0 && normalizedId !== 'false');
            const isSelected =
              currentStr === choice.id ||
              (currentStr !== '' && currentStr.toLowerCase() === normalizedId);

            return (
              <button
                key={choice.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => onChange(choice.id)}
                className={cn(
                  'flex min-h-[76px] items-center justify-between gap-3 rounded-[12px] border-2 px-5 py-4 text-left transition-all',
                  isSelected
                    ? isTrueOption
                      ? 'border-success bg-success-50 text-success shadow-sm'
                      : 'border-danger bg-danger-50 text-danger shadow-sm'
                    : 'border-vbs-border bg-vbs-surface text-vbs-text hover:border-brand/50 hover:bg-vbs-surface2',
                  disabled && 'cursor-not-allowed opacity-70'
                )}
              >
                <div className="flex items-center gap-3.5">
                  <span
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
                      isSelected
                        ? isTrueOption
                          ? 'bg-success text-white'
                          : 'bg-danger text-white'
                        : isTrueOption
                          ? 'bg-success-50 text-success'
                          : 'bg-danger-50 text-danger'
                    )}
                  >
                    {isTrueOption ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <XCircle className="h-5 w-5" />
                    )}
                  </span>
                  <div>
                    <div className="text-[16px] font-bold">{choice.text}</div>
                    <div className="text-[12px] text-vbs-muted">
                      {isTrueOption ? 'Mệnh đề đúng quy chuẩn' : 'Mệnh đề không chính xác'}
                    </div>
                  </div>
                </div>

                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                    isSelected
                      ? isTrueOption
                        ? 'border-success bg-success text-white'
                        : 'border-danger bg-danger text-white'
                      : 'border-vbs-borderStrong bg-white'
                  )}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. MATCHING (Ghép cột Trái với Dropdown cột Phải)
  if (question.type === 'MATCHING') {
    const leftItems: ExamChoiceDto[] =
      question.matchingLeftItems && question.matchingLeftItems.length > 0
        ? question.matchingLeftItems
        : question.choices;
    const rightOptions: ExamChoiceDto[] = question.matchingRightOptions ?? [];
    const currentMap = normalizeMatchingMap(value);
    const pairedCount = leftItems.filter((item) => Boolean(currentMap[item.id]?.trim())).length;

    const handleSelectPair = (leftId: string, selectedVal: string) => {
      if (disabled) return;
      const nextMap: Record<string, string> = { ...currentMap };
      if (!selectedVal) {
        delete nextMap[leftId];
      } else {
        nextMap[leftId] = selectedVal;
      }
      onChange(nextMap);
    };

    /**
     * Tương thích cả 2 kiểu mapping từ Server:
     * - Kiểu chuẩn seed `10-seed-sprint4-vbs-tkv.sql`: giá trị đáp án là `rightOption.text`
     * - Kiểu dùng `rightOption.id`: nếu đáp án lưu sẵn trùng `opt.id`, vẫn nhận diện đúng trên UI.
     */
    const resolveSelectValue = (storedVal: string | undefined): string => {
      if (!storedVal) return '';
      const byText = rightOptions.find((opt) => opt.text === storedVal);
      if (byText) return byText.text;
      const byId = rightOptions.find((opt) => opt.id === storedVal);
      if (byId) return byId.text;
      return storedVal;
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-brand/20 bg-brand-50/70 px-3.5 py-2.5 text-[12.5px] text-brand">
          <span className="inline-flex items-center gap-2 font-medium">
            <Link2 className="h-4 w-4 shrink-0" />
            Ghép mỗi mệnh đề ở <strong>Cột Trái</strong> với nội dung tương ứng ở{' '}
            <strong>Cột Phải</strong>.
          </span>
          <span className="vbs-tabular rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-bold text-brand">
            Đã ghép {pairedCount}/{leftItems.length} cặp
          </span>
        </div>

        {leftItems.length === 0 ? (
          <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-4 text-[13px] text-vbs-muted">
            Câu hỏi ghép đôi này chưa có danh sách mệnh đề. Vui lòng nhấn &ldquo;Báo lỗi câu
            hỏi&rdquo; để thông báo cho cán bộ coi thi.
          </div>
        ) : (
          <div className="space-y-3">
            {leftItems.map((left, idx) => {
              const selectedRight = resolveSelectValue(currentMap[left.id]);
              const isPaired = Boolean(selectedRight);

              return (
                <div
                  key={left.id}
                  className={cn(
                    'grid items-center gap-3 rounded-[11px] border p-3.5 transition-colors lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)]',
                    isPaired
                      ? 'border-brand/40 bg-brand-50/35'
                      : 'border-vbs-border bg-vbs-surface'
                  )}
                >
                  {/* Vế Trái */}
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        'vbs-tabular mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold',
                        isPaired ? 'bg-brand text-white' : 'bg-vbs-surface2 text-vbs-muted'
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="text-[13.5px] font-semibold leading-relaxed text-vbs-text">
                      {left.text}
                    </div>
                  </div>

                  {/* Mũi tên nối */}
                  <div className="hidden items-center justify-center text-brand lg:flex">
                    <ArrowRight className="h-4 w-4" />
                  </div>

                  {/* Vế Phải (Dropdown) */}
                  <div>
                    <label htmlFor={`match_${question.id}_${left.id}`} className="sr-only">
                      Chọn vế ghép cho mục {idx + 1}: {left.text}
                    </label>
                    <select
                      id={`match_${question.id}_${left.id}`}
                      value={selectedRight}
                      disabled={disabled}
                      onChange={(e) => handleSelectPair(left.id, e.target.value)}
                      className={cn(
                        'vbs-input h-auto min-h-[42px] w-full py-2 pr-8 text-[13px] leading-snug',
                        isPaired && 'border-brand font-medium text-vbs-text'
                      )}
                    >
                      <option value="">— Chọn nội dung ghép tương ứng ở cột phải —</option>
                      {rightOptions.map((opt, optIdx) => (
                        <option key={`${opt.id}_${optIdx}`} value={opt.text}>
                          {String.fromCharCode(65 + (optIdx % 26))}. {opt.text}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 5. ESSAY (Ô tự luận đa dòng có đếm từ & ký tự trực tiếp)
  const essayText = typeof value === 'string' ? value : '';
  const wordCount = countWordsVN(essayText);
  const charCount = essayText.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-accent/30 bg-accent-50/70 px-3.5 py-2 text-[12.5px] text-[#8E5F10]">
        <span className="inline-flex items-center gap-2 font-medium">
          <FileText className="h-4 w-4 shrink-0" />
          Câu hỏi tự luận — Bài viết được lưu tức thời trên thiết bị và do Giảng viên chấm điểm sau
          khi nộp.
        </span>
        <span className="vbs-tabular rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-bold text-[#8E5F10]">
          {formatNumberVN(wordCount, 0)} từ · {formatNumberVN(charCount, 0)} ký tự
        </span>
      </div>

      <textarea
        value={essayText}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={9}
        placeholder="Nhập nội dung bài làm tự luận chi tiết của bạn tại đây..."
        aria-label="Nội dung câu trả lời tự luận"
        className="vbs-input min-h-[220px] w-full resize-y py-3 text-[14px] leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-vbs-faint">
        <span>Gợi ý: Trình bày rõ từng luận điểm hoặc các bước quy trình kỹ thuật an toàn.</span>
        <span className="vbs-tabular font-medium text-vbs-muted">
          Số từ hiện tại: <strong className="text-brand">{formatNumberVN(wordCount, 0)}</strong> từ
        </span>
      </div>
    </div>
  );
}

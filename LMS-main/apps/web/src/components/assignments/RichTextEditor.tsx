'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Eraser,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react';
import { formatNumberVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'div',
  'span',
  'hr',
  'pre',
  'code',
]);

/**
 * Làm sạch HTML đầu ra/đầu vào chống XSS (loại bỏ script, iframe, event handlers, javascript: URI).
 * Chạy hoàn toàn offline không phụ thuộc thư viện CDN ngoài.
 */
export function sanitizeRichHtml(rawHtml: string | null | undefined): string {
  if (!rawHtml) return '';
  let html = String(rawHtml);

  // Loại bỏ các thẻ nguy hiểm kèm nội dung
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link)[^>]*\/?\s*>/gi,
    ''
  );

  // Nếu có DOMParser (trình duyệt), chuẩn hóa cây DOM theo allowlist thẻ
  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
      const root = doc.body.firstElementChild;
      if (!root) return '';

      const cleanNode = (node: Node): string => {
        if (node.nodeType === Node.TEXT_NODE) {
          return (node.textContent ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return '';

        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        const childrenHtml = Array.from(el.childNodes).map(cleanNode).join('');

        if (!ALLOWED_TAGS.has(tag)) {
          return childrenHtml;
        }
        if (tag === 'br' || tag === 'hr') {
          return `<${tag}>`;
        }
        return `<${tag}>${childrenHtml}</${tag}>`;
      };

      return Array.from(root.childNodes).map(cleanNode).join('').trim();
    } catch {
      // Fallback sang regex bên dưới
    }
  }

  // Fallback SSR / non-DOM: xóa thuộc tính on* và javascript:
  html = html
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');

  return html.trim();
}

/**
 * Chuyển đổi HTML sang văn bản thuần để đếm từ / ký tự chính xác.
 */
export function stripHtmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWordsAndChars(html: string | null | undefined): {
  words: number;
  chars: number;
} {
  const plain = stripHtmlToText(html);
  if (!plain) return { words: 0, chars: 0 };
  const words = plain.split(/\s+/).filter(Boolean).length;
  return { words, chars: plain.length };
}

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  disabled?: boolean;
  minHeightClassName?: string;
  className?: string;
  footerRight?: React.ReactNode;
  ariaLabel?: string;
}

interface ToolbarButton {
  id: string;
  label: string;
  command: string;
  value?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const FORMAT_BUTTONS: ToolbarButton[] = [
  { id: 'bold', label: 'In đậm (Ctrl+B)', command: 'bold', icon: Bold },
  { id: 'italic', label: 'In nghiêng (Ctrl+I)', command: 'italic', icon: Italic },
  { id: 'underline', label: 'Gạch chân (Ctrl+U)', command: 'underline', icon: Underline },
];

const BLOCK_BUTTONS: ToolbarButton[] = [
  { id: 'h2', label: 'Tiêu đề lớn (H2)', command: 'formatBlock', value: 'H2', icon: Heading2 },
  { id: 'h3', label: 'Tiêu đề nhỏ (H3)', command: 'formatBlock', value: 'H3', icon: Heading3 },
  { id: 'p', label: 'Đoạn văn thường', command: 'formatBlock', value: 'P', icon: Pilcrow },
];

const LIST_BUTTONS: ToolbarButton[] = [
  { id: 'ul', label: 'Danh sách chấm tròn', command: 'insertUnorderedList', icon: List },
  { id: 'ol', label: 'Danh sách đánh số', command: 'insertOrderedList', icon: ListOrdered },
  { id: 'quote', label: 'Trích dẫn', command: 'formatBlock', value: 'BLOCKQUOTE', icon: Quote },
];

const HISTORY_BUTTONS: ToolbarButton[] = [
  { id: 'undo', label: 'Hoàn tác (Ctrl+Z)', command: 'undo', icon: Undo2 },
  { id: 'redo', label: 'Làm lại (Ctrl+Y)', command: 'redo', icon: Redo2 },
  { id: 'clear', label: 'Xóa định dạng', command: 'removeFormat', icon: Eraser },
];

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Nhập nội dung bài làm tự luận của bạn tại đây...',
  disabled = false,
  minHeightClassName = 'min-h-[260px]',
  className,
  footerRight,
  ariaLabel = 'Trình soạn thảo bài tự luận',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const [isFocused, setIsFocused] = useState(false);

  // Đồng bộ giá trị từ bên ngoài (khi chuyển câu hỏi hoặc nạp bản nháp từ API)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      const safe = sanitizeRichHtml(value);
      if (el.innerHTML !== safe) {
        el.innerHTML = safe;
      }
      lastEmittedRef.current = value;
    }
  }, [value]);

  // Khởi tạo nội dung ban đầu khi mount
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const safe = sanitizeRichHtml(value);
    el.innerHTML = safe;
    lastEmittedRef.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const cleaned = sanitizeRichHtml(el.innerHTML);
    lastEmittedRef.current = cleaned;
    onChange(cleaned);
  }, [onChange]);

  const execCommand = useCallback(
    (command: string, commandValue?: string) => {
      if (disabled) return;
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      try {
        document.execCommand(command, false, commandValue);
      } catch {
        // Bỏ qua nếu trình duyệt không hỗ trợ lệnh đơn lẻ
      }
      emitChange();
    },
    [disabled, emitChange]
  );

  const handlePaste = useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      event.preventDefault();
      const plainText = event.clipboardData.getData('text/plain');
      if (!plainText) return;
      try {
        document.execCommand('insertText', false, plainText);
      } catch {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(document.createTextNode(plainText));
        }
      }
      emitChange();
    },
    [disabled, emitChange]
  );

  const stats = useMemo(() => countWordsAndChars(value), [value]);
  const isEmpty = stats.chars === 0;

  const renderGroup = (buttons: ToolbarButton[]) => (
    <div className="flex items-center gap-0.5">
      {buttons.map((btn) => {
        const Icon = btn.icon;
        return (
          <button
            key={btn.id}
            type="button"
            disabled={disabled}
            title={btn.label}
            aria-label={btn.label}
            onMouseDown={(e) => {
              e.preventDefault();
              execCommand(btn.command, btn.value);
            }}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-[7px] text-vbs-muted transition-colors',
              disabled
                ? 'cursor-not-allowed opacity-45'
                : 'hover:bg-brand-50 hover:text-brand active:bg-brand-50/80'
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={cn(
        'overflow-hidden rounded-vbs border bg-vbs-surface transition-colors',
        isFocused && !disabled ? 'border-brand ring-2 ring-brand/15' : 'border-vbs-border',
        disabled && 'bg-vbs-surface2/80',
        className
      )}
    >
      {/* Thanh công cụ soạn thảo thuần React (0 CDN) */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-vbs-border bg-vbs-surface2 px-2.5 py-1.5">
        {renderGroup(FORMAT_BUTTONS)}
        <span className="mx-0.5 h-5 w-px bg-vbs-border" aria-hidden="true" />
        {renderGroup(BLOCK_BUTTONS)}
        <span className="mx-0.5 h-5 w-px bg-vbs-border" aria-hidden="true" />
        {renderGroup(LIST_BUTTONS)}
        <span className="mx-0.5 h-5 w-px bg-vbs-border" aria-hidden="true" />
        {renderGroup(HISTORY_BUTTONS)}
      </div>

      {/* Vùng soạn thảo nội dung */}
      <div className="relative">
        {isEmpty && !disabled ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-3.5 text-[14px] text-vbs-faint"
          >
            {placeholder}
          </div>
        ) : null}

        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          aria-disabled={disabled}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitChange}
          onPaste={handlePaste}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            setIsFocused(false);
            emitChange();
          }}
          className={cn(
            'w-full px-4 py-3.5 text-[14px] leading-relaxed text-vbs-text outline-none',
            '[&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:text-[18px] [&_h2]:font-bold [&_h2]:text-vbs-text',
            '[&_h3]:mb-1.5 [&_h3]:mt-2.5 [&_h3]:text-[15.5px] [&_h3]:font-bold [&_h3]:text-vbs-text',
            '[&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-6',
            '[&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-brand/40 [&_blockquote]:bg-brand-50/40 [&_blockquote]:px-3 [&_blockquote]:py-1.5 [&_blockquote]:italic [&_blockquote]:text-vbs-muted',
            minHeightClassName,
            disabled && 'cursor-not-allowed text-vbs-muted'
          )}
        />
      </div>

      {/* Thanh chân trang: đếm từ & ký tự */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-vbs-border bg-vbs-surface2 px-3.5 py-2 text-[12px] text-vbs-muted">
        <div className="flex items-center gap-3.5">
          <span>
            Số từ: <strong className="vbs-tabular text-vbs-text">{formatNumberVN(stats.words, 0)}</strong>
          </span>
          <span className="h-3 w-px bg-vbs-border" aria-hidden="true" />
          <span>
            Ký tự: <strong className="vbs-tabular text-vbs-text">{formatNumberVN(stats.chars, 0)}</strong>
          </span>
        </div>
        {footerRight ? <div className="flex items-center gap-2">{footerRight}</div> : null}
      </div>
    </div>
  );
}

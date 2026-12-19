'use client';

import React, { useState } from 'react';
import { CalendarClock, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import {
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsPageHeader,
} from '@/components/ops/OpsUi';
import {
  AiQuizGeneratorTab,
  RecertificationAlertsTab,
} from '@/components/phase3';
import { cn } from '@/lib/cn';

type OpsPhase3TabKey = 'RECERT_ALERTS' | 'AI_QUIZ_AUTHORING';

export default function OpsAiRecertificationPage() {
  return (
    <PermissionGate
      permission="EXAM_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền truy cập Tái sát hạch & AI Trợ lý"
          description="Phân hệ Cảnh báo Tái sát hạch ATLĐ (30/60 ngày) và Trợ lý AI Sinh Câu hỏi Trắc nghiệm yêu cầu quyền EXAM_MANAGE (Giảng viên, CBQL Đào tạo hoặc Quản trị hệ thống)."
        />
      }
    >
      <OpsAiRecertificationWorkspace />
    </PermissionGate>
  );
}

function OpsAiRecertificationWorkspace() {
  const [activeTab, setActiveTab] = useState<OpsPhase3TabKey>('RECERT_ALERTS');

  const tabs: Array<{
    key: OpsPhase3TabKey;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    tag: string;
  }> = [
    {
      key: 'RECERT_ALERTS',
      label: 'Cảnh báo Tái sát hạch ATLĐ (30 / 60 ngày)',
      subtitle: 'Theo dõi chứng chỉ an toàn sắp hết hạn & gợi ý lớp tái đào tạo',
      icon: CalendarClock,
      tag: '30/60 ngày',
    },
    {
      key: 'AI_QUIZ_AUTHORING',
      label: 'Trợ lý AI Sinh Câu hỏi Trắc nghiệm từ Giáo trình',
      subtitle: 'Đọc PDF hoặc dán văn bản, duyệt từng câu trước khi lưu vào ngân hàng đề',
      icon: Wand2,
      tag: 'AI Nội bộ',
    },
  ];

  return (
    <div className="space-y-5">
      <OpsBreadcrumb items={[{ label: 'Tái sát hạch & AI Trợ lý' }]} />

      <OpsPageHeader
        title="Cảnh báo Tái sát hạch ATLĐ & Trợ lý AI Khảo thí"
        subtitle="Rà soát chứng chỉ an toàn lao động sắp hết hạn trong 30 hoặc 60 ngày theo đơn vị và soạn câu hỏi trắc nghiệm từ giáo trình PDF hoặc văn bản."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="brand">Phase 3</Badge>
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" />
              Intranet Offline Ready
            </Badge>
          </div>
        }
      />

      {/* Thanh chuyển 2 Tab Nghiệp vụ rõ ràng */}
      <div
        role="tablist"
        aria-label="Phân hệ Cảnh báo Tái sát hạch ATLĐ và Trợ lý AI Sinh Câu hỏi"
        className="grid gap-2.5 rounded-vbs border border-vbs-border bg-vbs-surface p-2 shadow-vbs md:grid-cols-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`ops-p3-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`ops-p3-panel-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'flex items-center justify-between gap-3 rounded-[10px] px-4 py-3 text-left transition-all',
                selected
                  ? 'bg-brand text-white shadow-[0_2px_10px_rgba(28,73,140,0.24)]'
                  : 'bg-vbs-surface2 text-vbs-text hover:bg-brand-50'
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={cn(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-[10px]',
                    selected
                      ? 'bg-white/15 text-white'
                      : 'bg-white text-brand shadow-sm'
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div
                    className={cn(
                      'truncate text-[13.5px] font-bold',
                      selected ? 'text-white' : 'text-vbs-text'
                    )}
                  >
                    {tab.label}
                  </div>
                  <div
                    className={cn(
                      'truncate text-[12px]',
                      selected ? 'text-white/80' : 'text-vbs-muted'
                    )}
                  >
                    {tab.subtitle}
                  </div>
                </div>
              </div>

              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                  selected
                    ? 'bg-accent text-white'
                    : 'bg-accent-50 text-[#A87114]'
                )}
              >
                {tab.key === 'AI_QUIZ_AUTHORING' ? (
                  <Sparkles className="h-3 w-3" />
                ) : null}
                {tab.tag}
              </span>
            </button>
          );
        })}
      </div>

      {/* Vùng hiển thị Tab đang chọn */}
      <div
        id={`ops-p3-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`ops-p3-tab-${activeTab}`}
      >
        {activeTab === 'RECERT_ALERTS' ? <RecertificationAlertsTab /> : null}
        {activeTab === 'AI_QUIZ_AUTHORING' ? <AiQuizGeneratorTab /> : null}
      </div>
    </div>
  );
}

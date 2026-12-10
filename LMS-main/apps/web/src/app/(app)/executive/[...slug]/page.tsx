import React from 'react';
import { SprintRoadmapPreview } from '@/components/shell/sprint-roadmap-preview';

export default function ExecutiveSubrouteRoadmapPage() {
  return (
    <SprintRoadmapPreview
      fallbackTitle="Phân hệ Báo cáo KPI & Đối sánh Đơn vị TKV"
      fallbackSprint="Phase 2 — Quản trị Chiến lược"
      requiredPermission="REPORT_VIEW"
    />
  );
}

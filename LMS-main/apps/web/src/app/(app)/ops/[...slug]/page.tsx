import React from 'react';
import { SprintRoadmapPreview } from '@/components/shell/sprint-roadmap-preview';

export default function OpsSubrouteRoadmapPage() {
  return (
    <SprintRoadmapPreview
      fallbackTitle="Phân hệ Nghiệp vụ Đào tạo & Kế hoạch"
      fallbackSprint="Phase 1 — Sprint 2..5 / Phase 2"
    />
  );
}

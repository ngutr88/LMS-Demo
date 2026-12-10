import React from 'react';
import { SprintRoadmapPreview } from '@/components/shell/sprint-roadmap-preview';

export default function LearnerSubrouteRoadmapPage() {
  return (
    <SprintRoadmapPreview
      fallbackTitle="Phân hệ Học tập & Khảo thí Học viên"
      fallbackSprint="Phase 1 — Sprint 2..5"
      requiredPermission="COURSE_LEARN"
    />
  );
}

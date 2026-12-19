'use client';

import React from 'react';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { PostTrainingSurveyWorkspace } from '@/components/interaction';

export default function LearnerSurveysIndexPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <PostTrainingSurveyWorkspace />
    </PermissionGate>
  );
}

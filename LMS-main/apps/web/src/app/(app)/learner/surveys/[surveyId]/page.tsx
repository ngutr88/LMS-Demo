'use client';

import React from 'react';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { PostTrainingSurveyWorkspace } from '@/components/interaction';

interface LearnerSurveyDetailPageProps {
  params: {
    surveyId: string;
  };
}

export default function LearnerSurveyDetailPage({ params }: LearnerSurveyDetailPageProps) {
  const decodedParam = decodeURIComponent(params.surveyId ?? 'ks-2026');

  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <PostTrainingSurveyWorkspace surveyIdParam={decodedParam} />
    </PermissionGate>
  );
}

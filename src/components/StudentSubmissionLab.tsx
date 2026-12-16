import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import type {
  Assignment,
  DryRunResponse,
  ExecutionCaseResult,
  ExecutionVerdict,
  Language,
  Submission,
} from '../types.ts';

interface StudentSubmissionLabProps {
  token: string;
  assignments: Assignment[];
  mySubmissions: Submission[];
  onSubmissionCreated: (submission: Submission) => void;
}

const LANGUAGE_LABELS: Record<Language, string> = {
  python: 'Python 3',
  javascript: 'JavaScript (Node)',
  c: 'C (GCC)',
  cpp: 'C++17 (G++)',
  java: 'Java',
};

function VerdictLabel({ verdict }: { verdict: ExecutionVerdict }) {
  if (verdict === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        PASS
      </span>
    );
  }
  if (verdict === 'TLE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        TLE
      </span>
    );
  }
  if (verdict === 'UNSUPPORTED' || verdict === 'COMPILE_ERROR' || verdict === 'RUNTIME_ERROR') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {verdict.replace('_', ' ')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
      <XCircle className="w-3.5 h-3.5 shrink-0" />
      FAIL
    </span>
  );
}

export function StudentSubmissionLab({
  token,
  assignments,
  mySubmissions,
  onSubmissionCreated,
}: StudentSubmissionLabProps) {
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(
    assignments[0]?.id ?? ''
  );

  const assignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) ?? assignments[0],
    [assignments, selectedAssignmentId]
  );

  const latestSubmissionForAssignment = useMemo(() => {
    if (!assignment) return null;
    return mySubmissions.find((s) => s.assignmentId === assignment.id) ?? null;
  }, [assignment, mySubmissions]);

  const [language, setLanguage] = useState<Language>('python');
  const [sourceCode, setSourceCode] = useState<string>('');
  const [runningDry, setRunningDry] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [activeResults, setActiveResults] = useState<{
    isOfficial: boolean;
    functionalScore: number;
    passedCount: number;
    totalCount: number;
    avgRuntimeMs: number;
    executionStatus: string;
    results: ExecutionCaseResult[];
    astTokens: string[];
  } | null>(null);
  const [showAstTokens, setShowAstTokens] = useState(false);

  useEffect(() => {
    if (!assignment) return;
    const defaultLang =
      latestSubmissionForAssignment?.language ?? assignment.allowedLanguages[0] ?? 'python';
    setLanguage(defaultLang);
    setSourceCode(
      latestSubmissionForAssignment?.sourceCode ?? assignment.starterCode[defaultLang] ?? ''
    );
    setError(null);
    setStatusNotice(null);

    if (latestSubmissionForAssignment) {
      setActiveResults({
        isOfficial: true,
        functionalScore: latestSubmissionForAssignment.functionalScore,
        passedCount: latestSubmissionForAssignment.passedCount,
        totalCount: latestSubmissionForAssignment.totalCount,
        avgRuntimeMs: latestSubmissionForAssignment.avgRuntimeMs,
        executionStatus: latestSubmissionForAssignment.executionStatus,
        results: latestSubmissionForAssignment.executionResults,
        astTokens: latestSubmissionForAssignment.normalizedAstTokens,
      });
    } else {
      setActiveResults(null);
    }
  }, [assignment?.id, latestSubmissionForAssignment?.id]);

  if (!assignment) {
    return (
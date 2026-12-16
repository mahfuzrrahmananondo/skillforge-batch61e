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
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600">No programming assignments have been published yet.</p>
      </div>
    );
  }

  function handleLanguageSwitch(nextLang: Language) {
    setLanguage(nextLang);
    if (latestSubmissionForAssignment && latestSubmissionForAssignment.language === nextLang) {
      setSourceCode(latestSubmissionForAssignment.sourceCode);
    } else {
      setSourceCode(assignment.starterCode[nextLang] || '');
    }
    setError(null);
  }

  function handleResetStarter() {
    setSourceCode(assignment.starterCode[language] || '');
    setStatusNotice('Loaded starter template for ' + LANGUAGE_LABELS[language] + '.');
  }

  async function handleRunPublic() {
    setError(null);
    setStatusNotice(null);
    setRunningDry(true);
    try {
      const res = await apiFetch<DryRunResponse>('/api/submissions/run', {
        method: 'POST',
        token,
        body: {
          assignmentId: assignment.id,
          language,
          sourceCode,
        },
      });
      setActiveResults({
        isOfficial: false,
        functionalScore: res.summary.functionalScore,
        passedCount: res.summary.passedCount,
        totalCount: res.summary.totalCount,
        avgRuntimeMs: res.summary.avgRuntimeMs,
        executionStatus: res.summary.executionStatus,
        results: res.summary.results,
        astTokens: res.astPreview,
      });
      setStatusNotice(
        'Public test dry run completed. Submit & Grade to run hidden tests and record your score.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setRunningDry(false);
    }
  }

  async function handleSubmitOfficial() {
    setError(null);
    setStatusNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ submission: Submission }>('/api/submissions', {
        method: 'POST',
        token,
        body: {
          assignmentId: assignment.id,
          language,
          sourceCode,
        },
      });
      onSubmissionCreated(res.submission);
      setActiveResults({
        isOfficial: true,
        functionalScore: res.submission.functionalScore,
        passedCount: res.submission.passedCount,
        totalCount: res.submission.totalCount,
        avgRuntimeMs: res.submission.avgRuntimeMs,
        executionStatus: res.submission.executionStatus,
        results: res.submission.executionResults,
        astTokens: res.submission.normalizedAstTokens,
      });
      setStatusNotice(
        `Submission recorded (${res.submission.anonymizedAlias}). AST similarity vectors updated across Batch 61[E].`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const publicTests = assignment.testCases.filter((tc) => !tc.isHidden);
  const hiddenCount = assignment.testCases.filter((tc) => tc.isHidden).length;
  const lineCount = Math.max(12, sourceCode.split('\n').length);

  return (
    <div className="space-y-6">
      {/* Assignment Selector Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {assignments.map((item) => {
            const sub = mySubmissions.find((s) => s.assignmentId === item.id);
            const active = item.id === assignment.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedAssignmentId(item.id)}
                className={`px-3.5 py-2.5 rounded-xl text-left transition-all border cursor-pointer ${
                  active
                    ? 'bg-gradient-to-br from-blue-600 to-indigo-600 border-indigo-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40'
                }`}
              >
                <div
                  className={`text-xs font-mono font-semibold ${
                    active ? 'text-sky-200' : 'text-indigo-700'
                  }`}
                >
                  {item.code}
                </div>
                <div className="text-xs font-medium truncate max-w-[200px]">{item.title}</div>
                <div
                  className={`text-[11px] mt-0.5 tabular-nums ${
                    active ? 'text-blue-100' : sub ? 'text-emerald-700 font-medium' : 'text-slate-500'
                  }`}
                >
                  {sub ? `Score ${sub.functionalScore}%` : 'Not submitted'}
                </div>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2 shrink-0">
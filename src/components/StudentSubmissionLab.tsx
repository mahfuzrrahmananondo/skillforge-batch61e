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
          <span className="font-medium text-indigo-700">Due {assignment.dueDate}</span>
          <span aria-hidden="true">·</span>
          <span>
            {publicTests.length} Public / {hiddenCount} Hidden Tests
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Weights {assignment.weights.w1Test}/{assignment.weights.w2Originality}/
            {assignment.weights.w3PeerReview}
          </span>
        </div>
      </div>

      {/* Problem Specification + Public Samples */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600" />
        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono font-semibold text-sky-700">{assignment.code}</div>
              <h2 className="font-display text-lg font-bold text-slate-900">{assignment.title}</h2>
            </div>
            {latestSubmissionForAssignment && (
              <div className="text-xs text-teal-700 font-medium tabular-nums">
                Latest {latestSubmissionForAssignment.anonymizedAlias} ·{' '}
                {new Date(latestSubmissionForAssignment.submittedAt).toLocaleString()}
              </div>
            )}
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{assignment.description}</p>

          {publicTests.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {publicTests.map((tc) => (
                <div
                  key={tc.id}
                  className="bg-sky-50/50 border border-sky-200/80 rounded-xl p-3 text-xs"
                >
                  <div className="font-semibold text-sky-900 mb-1.5">{tc.label}</div>
                  <div className="grid grid-cols-2 gap-2 font-mono">
                    <div>
                      <div className="text-[11px] text-slate-500 mb-0.5">stdin</div>
                      <pre className="bg-white border border-sky-200/70 rounded-lg p-1.5 overflow-x-auto text-slate-800 whitespace-pre-wrap">
                        {tc.input.trim()}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 mb-0.5">expected</div>
                      <pre className="bg-white border border-sky-200/70 rounded-lg p-1.5 overflow-x-auto text-emerald-800 font-medium whitespace-pre-wrap">
                        {tc.expectedOutput.trim()}
                      </pre>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Editor & Execution Verdict Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Code Editor Column */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-indigo-50/40">
            <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
              {assignment.allowedLanguages.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageSwitch(lang)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    language === lang
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {LANGUAGE_LABELS[lang]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetStarter}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-indigo-700 bg-white border border-slate-200 hover:border-indigo-300 rounded-md cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Starter
            </button>
          </div>

          {/* Code Editor with Line Gutter */}
          <div className="flex bg-slate-950 text-slate-100 font-mono text-[13px] leading-6">
            <div
              aria-hidden="true"
              className="select-none py-4 px-3 text-right text-indigo-400/70 bg-slate-900/90 border-r border-slate-800 tabular-nums min-w-[44px]"
            >
              {Array.from({ length: lineCount }).map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              aria-label="Source code editor"
              spellCheck={false}
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              rows={Math.max(16, Math.min(28, lineCount + 1))}
              className="code-editor w-full p-4 bg-transparent text-slate-100 focus:outline-none resize-y font-mono text-[13px] leading-6"
            />
          </div>

          {/* Action Footer */}
          <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              Isolated sandbox · 2000ms timeout (4000ms Java) · 16KB stream limit
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={runningDry || submitting || !sourceCode.trim()}
                onClick={handleRunPublic}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-800 bg-sky-100 hover:bg-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {runningDry ? 'Running...' : 'Run Public Tests'}
              </button>
              <button
                type="button"
                disabled={runningDry || submitting || !sourceCode.trim()}
                onClick={handleSubmitOfficial}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Evaluating...' : 'Submit & Grade'}
              </button>
            </div>
          </div>
        </div>

        {/* Execution Verdict & AST Token Column */}
        <div className="lg:col-span-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="px-4 py-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl"
            >
              {error}
            </div>
          )}

          {statusNotice && (
            <div className="px-4 py-3 text-sm text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-xl">
              {statusNotice}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-sky-50/50 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                {activeResults
                  ? activeResults.isOfficial
                    ? 'Official Suite Verdict'
                    : 'Public Test Dry Run'
                  : 'Execution Output'}
              </h3>
              {activeResults && (
                <span className="text-xs font-mono font-semibold text-indigo-700 tabular-nums">
                  {activeResults.passedCount}/{activeResults.totalCount} Passed ·{' '}
                  {activeResults.functionalScore}%
                </span>
              )}
            </div>

            {!activeResults ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Run public tests or submit your code to view per-case execution verdicts, timing, and
                normalized AST tokens.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                <div className="grid grid-cols-3 divide-x divide-slate-200 text-center">
                  <div className="py-3 bg-sky-50/60">
                    <div className="text-[11px] font-medium text-sky-700">Functional Score</div>
                    <div className="font-display text-lg font-bold text-sky-900 tabular-nums">
                      {activeResults.functionalScore}%
                    </div>
                  </div>
                  <div className="py-3 bg-teal-50/60">
                    <div className="text-[11px] font-medium text-teal-700">Avg Runtime</div>
                    <div className="font-mono text-lg font-bold text-teal-900 tabular-nums">
                      {activeResults.avgRuntimeMs} ms
                    </div>
                  </div>
                  <div className="py-3 bg-violet-50/60">
                    <div className="text-[11px] font-medium text-violet-700">AST Tokens</div>
                    <div className="font-mono text-lg font-bold text-violet-900 tabular-nums">
                      {activeResults.astTokens.length}
                    </div>
                  </div>
                </div>

                {activeResults.results.map((r) => (
                  <div key={r.testCaseId} className="p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800">
                        {r.label}
                        {r.isHidden ? ' (Hidden)' : ''}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-slate-500 tabular-nums">
                          {r.durationMs} ms
                        </span>
                        <VerdictLabel verdict={r.verdict} />
                      </div>
                    </div>

                    {!r.isHidden && r.verdict === 'FAIL' && (
                      <div className="grid grid-cols-2 gap-2 font-mono bg-rose-50/60 border border-rose-200 rounded-lg p-2">
                        <div>
                          <div className="text-[11px] text-slate-500">Expected</div>
                          <div className="text-slate-800 whitespace-pre-wrap">
                            {r.expectedOutput}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Actual</div>
                          <div className="text-rose-700 whitespace-pre-wrap">
                            {r.actualOutput || '(empty)'}
                          </div>
                        </div>
                      </div>
                    )}

                    {r.errorMessage && (
                      <pre className="font-mono text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 overflow-x-auto whitespace-pre-wrap">
                        {r.errorMessage}
                      </pre>
                    )}
                  </div>
                ))}

                {/* Normalized AST Token Stream Preview */}
                <div className="p-3.5 bg-violet-50/40">
                  <button
                    type="button"
                    onClick={() => setShowAstTokens((v) => !v)}
                    className="text-xs font-semibold text-violet-700 hover:underline cursor-pointer"
                  >
                    {showAstTokens
                      ? 'Hide Normalized AST Tokens'
                      : 'Inspect Normalized AST Tokens'}
                  </button>
                  {showAstTokens && (
                    <div className="mt-2 font-mono text-[11px] text-violet-950 bg-white border border-violet-200 rounded-lg p-2.5 max-h-40 overflow-y-auto leading-relaxed">
                      {activeResults.astTokens.join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

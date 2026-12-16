import { AlertTriangle, CheckCircle2, Eye, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { Assignment, PlagiarismSubmissionNode, SimilarityPair } from '../types.ts';

interface InstructorAstMatrixPanelProps {
  token: string;
  assignments: Assignment[];
}

interface PlagiarismResponse {
  threshold: number;
  submissions: PlagiarismSubmissionNode[];
  pairs: SimilarityPair[];
}

export function InstructorAstMatrixPanel({ token, assignments }: InstructorAstMatrixPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(assignments[0]?.id ?? '');
  const [data, setData] = useState<PlagiarismResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [filter, setFilter] = useState<'all' | 'flagged'>('all');
  const [inspectedPairId, setInspectedPairId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadMatrix(assignmentId: string) {
    if (!assignmentId) return;
    setLoading(true);
    try {
      const res = await apiFetch<PlagiarismResponse>(
        `/api/assignments/${assignmentId}/plagiarism`,
        { token }
      );
      setData(res);
      const topFlagged = res.pairs.find((p) => p.flagged) ?? res.pairs[0] ?? null;
      setInspectedPairId(topFlagged?.id ?? null);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMatrix(selectedId);
  }, [selectedId, token]);

  async function handleRunScan() {
    if (!selectedId) return;
    setScanning(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        analyzedPairs: number;
        flaggedCount: number;
        threshold: number;
      }>(`/api/assignments/${selectedId}/analyze-plagiarism`, {
        method: 'POST',
        token,
      });
      setNotice(
        `Analyzed ${res.analyzedPairs} pairwise AST combinations. Flagged ${res.flaggedCount} pair(s) above ${res.threshold}%.`
      );
      await loadMatrix(selectedId);
    } finally {
      setScanning(false);
    }
  }

  const pairLookup = useMemo(() => {
    const map = new Map<string, SimilarityPair>();
    if (!data) return map;
    for (const p of data.pairs) {
      map.set(`${p.submissionAId}:${p.submissionBId}`, p);
      map.set(`${p.submissionBId}:${p.submissionAId}`, p);
    }
    return map;
  }, [data]);

  const visiblePairs = useMemo(() => {
    if (!data) return [];
    return filter === 'flagged' ? data.pairs.filter((p) => p.flagged) : data.pairs;
  }, [data, filter]);

  const inspectedPair = useMemo(
    () => data?.pairs.find((p) => p.id === inspectedPairId) ?? null,
    [data, inspectedPairId]
  );

  const subA = useMemo(
    () => data?.submissions.find((s) => s.id === inspectedPair?.submissionAId) ?? null,
    [data, inspectedPair]
  );

  const subB = useMemo(
    () => data?.submissions.find((s) => s.id === inspectedPair?.submissionBId) ?? null,
    [data, inspectedPair]
  );

  if (assignments.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
        Create an assignment first to inspect AST similarity matrices.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-violet-200/80 rounded-xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-violet-500 via-indigo-600 to-rose-500" />
        <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              AST Structural Plagiarism Audit Matrix
            </h2>
            <p className="text-xs text-violet-700 mt-0.5">
              Similarity(A, B) = (|Tokens(A) ∩ Tokens(B)| / |Tokens(A) ∪ Tokens(B)|) × 100% · Flag
              threshold &gt;{data?.threshold ?? 70}%
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Assignment selector"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              {assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={scanning}
              onClick={handleRunScan}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              {scanning ? 'Scanning ASTs...' : 'Run Batch AST Scan'}
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-violet-900 bg-violet-50 border border-violet-200 rounded-xl">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Computing pairwise AST token matrix...
        </div>
      ) : !data || data.submissions.length < 2 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-1">
          <div className="text-sm font-medium text-slate-900">
            Insufficient Submissions for Pairwise Comparison
          </div>
          <p className="text-sm text-slate-600">
            At least 2 student submissions are required on this assignment to compute pairwise AST
            similarity.
          </p>
        </div>
      ) : (
        <>
          {/* N x N Multi-Step Color Heatmap Matrix */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-violet-50/70 via-slate-50 to-sky-50/60 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Pairwise Similarity Matrix ({data.submissions.length} Submissions)
              </h3>
              <span className="text-xs text-slate-600">
                Click any off-diagonal cell to inspect structural AST match
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="py-2.5 px-3 text-left font-semibold text-slate-700 sticky left-0 bg-slate-50">
                      Student
                    </th>
                    {data.submissions.map((col) => (
                      <th
                        key={col.id}
                        className="py-2.5 px-3 text-center font-semibold text-slate-700 whitespace-nowrap"
                      >
                        <div>{col.studentName.split(' ')[0]}</div>
                        <div className="font-mono text-[10px] text-indigo-700">
                          {col.universityId}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.submissions.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap sticky left-0 bg-white border-r border-slate-200">
                        <div>{row.studentName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {row.universityId} · {row.language.toUpperCase()}
                        </div>
                      </td>
                      {data.submissions.map((col) => {
                        if (row.id === col.id) {
                          return (
                            <td
                              key={col.id}
                              className="py-2.5 px-3 text-center font-mono text-slate-400 bg-slate-100/70"
                            >
                              —
                            </td>
                          );
                        }
                        const pair = pairLookup.get(`${row.id}:${col.id}`);
                        const pct = pair?.similarityPercent ?? 0;
                        const flagged = pair?.flagged ?? false;
                        const selected = pair?.id === inspectedPairId;

                        const cellTone = flagged
                          ? 'bg-rose-100 text-rose-800 font-bold border border-rose-300 hover:bg-rose-200'
                          : pct >= 50
                            ? 'bg-amber-100/80 text-amber-900 font-semibold border border-amber-300 hover:bg-amber-200/80'
                            : pct >= 25
                              ? 'bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100'
                              : 'bg-emerald-50/70 text-emerald-800 border border-emerald-200/70 hover:bg-emerald-100';

                        return (
                          <td key={col.id} className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() => pair && setInspectedPairId(pair.id)}
                              className={`w-full py-2 px-2 rounded-md font-mono tabular-nums transition-colors cursor-pointer ${
                                selected ? 'ring-2 ring-violet-600' : ''
                              } ${cellTone}`}
                            >
                              {pct.toFixed(1)}%
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ranked Pair List + Side-by-Side AST Diff Inspector */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Ranked Pairs Table */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Ranked Pairs
                </h3>
                <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                      filter === 'all'
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    All ({data.pairs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('flagged')}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                      filter === 'flagged'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Flagged ({data.pairs.filter((p) => p.flagged).length})
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
                {visiblePairs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No pairs exceed the {data.threshold}% threshold.
                  </div>
                ) : (
                  visiblePairs.map((pair) => {
                    const a = data.submissions.find((s) => s.id === pair.submissionAId);
                    const b = data.submissions.find((s) => s.id === pair.submissionBId);
                    const active = pair.id === inspectedPairId;
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        onClick={() => setInspectedPairId(pair.id)}
                        className={`w-full px-4 py-3 text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                          active ? 'bg-violet-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {a?.studentName} ↔ {b?.studentName}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            |∩| = {pair.intersectionCount} · |∪| = {pair.unionCount}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {pair.flagged ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 tabular-nums">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {pair.similarityPercent.toFixed(1)}% FLAG
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {pair.similarityPercent.toFixed(1)}%
                            </span>
                          )}
                          <Eye className="w-3.5 h-3.5 text-violet-500" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Side-by-Side Structural Inspector */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              {!inspectedPair || !subA || !subB ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Select a pair from the similarity matrix or list to inspect side-by-side AST
                  tokens and source code.
                </div>
              ) : (
                <div>
                  <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-violet-50/70 to-rose-50/40 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {subA.studentName} vs {subB.studentName}
                      </div>
                      <div className="text-xs text-slate-600 font-mono tabular-nums">
                        Jaccard Similarity: {inspectedPair.similarityPercent.toFixed(1)}% (
                        {inspectedPair.intersectionCount} / {inspectedPair.unionCount} structural
                        3-grams)
                      </div>
                    </div>
                    {inspectedPair.flagged ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                        <AlertTriangle className="w-4 h-4" />
                        EXCEEDS {data.threshold}% THRESHOLD
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        BELOW THRESHOLD
                      </span>
                    )}
                  </div>

                  {inspectedPair.sharedPatterns.length > 0 && (
                    <div className="px-4 py-3 border-b border-slate-200 bg-violet-50/30">
                      <div className="text-xs font-semibold text-violet-900 mb-1.5">
                        Shared Normalized AST Structural Patterns
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-violet-800">
                        {inspectedPair.sharedPatterns.map((pat, i) => (
                          <span key={i}>{pat}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                    <div className="flex flex-col">
                      <div className="px-3 py-2 bg-sky-50 border-b border-slate-200 text-xs font-semibold text-sky-950 flex justify-between">
                        <span>
                          {subA.studentName} ({subA.universityId})
                        </span>
                        <span className="font-mono text-sky-700">
                          {subA.normalizedAstTokens.length} AST tokens
                        </span>
                      </div>
                      <pre className="p-3 bg-slate-950 text-slate-100 font-mono text-[12px] leading-5 overflow-x-auto max-h-[340px] overflow-y-auto whitespace-pre">
                        {subA.sourceCode}
                      </pre>
                    </div>

                    <div className="flex flex-col">
                      <div className="px-3 py-2 bg-teal-50 border-b border-slate-200 text-xs font-semibold text-teal-950 flex justify-between">
                        <span>
                          {subB.studentName} ({subB.universityId})
                        </span>
                        <span className="font-mono text-teal-700">
                          {subB.normalizedAstTokens.length} AST tokens
                        </span>
                      </div>
                      <pre className="p-3 bg-slate-950 text-slate-100 font-mono text-[12px] leading-5 overflow-x-auto max-h-[340px] overflow-y-auto whitespace-pre">
                        {subB.sourceCode}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

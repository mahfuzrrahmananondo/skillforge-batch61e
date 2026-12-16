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
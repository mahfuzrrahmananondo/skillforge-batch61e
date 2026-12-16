import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { Assignment, GradebookEntry, ReceivedPeerFeedback } from '../types.ts';

interface StudentGradebookPanelProps {
  token: string;
  assignments: Assignment[];
}

interface StudentGradebookResponse {
  assignment: {
    id: string;
    code: string;
    title: string;
    weights: { w1Test: number; w2Originality: number; w3PeerReview: number };
    plagiarismThreshold: number;
  };
  myEntry: GradebookEntry | null;
  receivedFeedback: ReceivedPeerFeedback[];
}

export function StudentGradebookPanel({ token, assignments }: StudentGradebookPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(assignments[0]?.id ?? '');
  const [data, setData] = useState<StudentGradebookResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    apiFetch<StudentGradebookResponse>(`/api/assignments/${selectedId}/gradebook`, { token })
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [selectedId, token]);

  if (assignments.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
        No assignments available.
      </div>
    );
  }

  const entry = data?.myEntry;
  const weights = data?.assignment.weights;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Composite Gradebook &amp; Peer Feedback
          </h2>
          <p className="text-xs text-indigo-700 mt-0.5">
            G = (w₁ × Functional) + (w₂ × (100 − PlagiarismIndex)) + (w₃ × PeerReviewAvg)
          </p>
        </div>

        <select
          aria-label="Select assignment"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
        >
          {assignments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} · {a.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Loading gradebook record...
        </div>
      ) : !entry || !entry.submissionId ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <div className="text-sm font-medium text-slate-900">No Submission Recorded Yet</div>
          <p className="text-sm text-slate-600">
            Submit your solution in the Code Lab tab to compute your functional score, AST
            originality index, and composite grade.
          </p>
        </div>
      ) : (
        <>
          {/* Color-Coded Composite Breakdown Strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-5">
              <div className="text-xs font-medium text-sky-700">
                Functional Test Score (w₁ = {weights?.w1Test})
              </div>
              <div className="font-display text-2xl font-bold text-sky-950 mt-1 tabular-nums">
                {entry.functionalScore}%
              </div>
              <div className="text-xs text-sky-800/80 mt-1">
                Language: {entry.language?.toUpperCase()}
              </div>
            </div>

            <div className="bg-violet-50/70 border border-violet-200 rounded-xl p-5">
              <div className="text-xs font-medium text-violet-700">
                AST Originality (w₂ = {weights?.w2Originality})
              </div>
              <div className="font-display text-2xl font-bold text-violet-950 mt-1 tabular-nums">
                {Math.max(0, Math.round((100 - entry.maxPlagiarismIndex) * 10) / 10)}%
              </div>
              <div className="text-xs mt-1 flex items-center gap-1.5">
                {entry.isPlagiarismFlagged ? (
                  <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Max AST Match {entry.maxPlagiarismIndex}% (&gt;70% Flag)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Max AST Match {entry.maxPlagiarismIndex}% (Nominal)
                  </span>
                )}
              </div>
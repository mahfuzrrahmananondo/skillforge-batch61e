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
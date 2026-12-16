import { CheckCircle2, Clock, Send } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { AssignedPeerReview } from '../types.ts';

interface StudentPeerReviewPanelProps {
  token: string;
  reviews: AssignedPeerReview[];
  onReviewSubmitted: (updated: AssignedPeerReview) => void;
}

export function StudentPeerReviewPanel({
  token,
  reviews,
  onReviewSubmitted,
}: StudentPeerReviewPanelProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [selectedReviewId, setSelectedReviewId] = useState<string>(reviews[0]?.id ?? '');

  const filtered = useMemo(() => {
    if (filter === 'pending') return reviews.filter((r) => r.status === 'PENDING');
    if (filter === 'completed') return reviews.filter((r) => r.status === 'COMPLETED');
    return reviews;
  }, [reviews, filter]);

  const activeReview = useMemo(
    () =>
      filtered.find((r) => r.id === selectedReviewId) ??
      reviews.find((r) => r.id === selectedReviewId) ??
      filtered[0] ??
      null,
    [filtered, reviews, selectedReviewId]
  );

  const [po2, setPo2] = useState<number>(85);
  const [po3, setPo3] = useState<number>(85);
  const [po10, setPo10] = useState<number>(85);
  const [feedback, setFeedback] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!activeReview) return;
    if (activeReview.rubric) {
      setPo2(activeReview.rubric.po2ProblemAnalysis);
      setPo3(activeReview.rubric.po3DesignStructure);
      setPo10(activeReview.rubric.po10Communication);
    } else {
      setPo2(85);
      setPo3(85);
      setPo10(85);
    }
    setFeedback(activeReview.feedback || '');
    setError(null);
    setSuccess(null);
  }, [activeReview?.id]);

  const computedAverage = Math.round(((po2 + po3 + po10) / 3) * 10) / 10;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeReview) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        review: {
          id: string;
          status: 'COMPLETED';
          rubric: {
            po2ProblemAnalysis: number;
            po3DesignStructure: number;
            po10Communication: number;
          };
          averageScore: number;
          feedback: string;
          completedAt: string;
        };
      }>(`/api/reviews/${activeReview.id}/submit`, {
        method: 'POST',
        token,
        body: {
          po2ProblemAnalysis: po2,
          po3DesignStructure: po3,
          po10Communication: po10,
          feedback,
        },
      });
      onReviewSubmitted({
        ...activeReview,
        status: res.review.status,
        rubric: res.review.rubric,
        averageScore: res.review.averageScore,
        feedback: res.review.feedback,
        completedAt: res.review.completedAt,
      });
      setSuccess(`Double-blind evaluation saved for ${activeReview.targetAlias}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  if (reviews.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <h3 className="font-display text-base font-semibold text-slate-900">
          No Peer Reviews Routed Yet
        </h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Once your instructor runs the Double-Blind Derangement Router for an assignment, two
          anonymized peer submissions will appear here for evaluation.
        </p>
      </div>
    );
  }

  const lines = (activeReview?.sourceCode ?? '').split('\n');

  return (
    <div className="space-y-6">
      {/* Header & Filter Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Double-Blind Peer Review Queue
          </h2>
          <p className="text-xs text-teal-700 mt-0.5">
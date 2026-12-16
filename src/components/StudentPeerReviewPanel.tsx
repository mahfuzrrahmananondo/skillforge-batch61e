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
            Author identities are stripped via derangement routing · 2 peers assigned per submission
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'all', label: `All (${reviews.length})` },
              {
                id: 'pending',
                label: `Pending (${reviews.filter((r) => r.status === 'PENDING').length})`,
              },
              {
                id: 'completed',
                label: `Completed (${reviews.filter((r) => r.status === 'COMPLETED').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Queue Selector Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((rev) => {
          const isSelected = activeReview?.id === rev.id;
          return (
            <button
              key={rev.id}
              type="button"
              onClick={() => setSelectedReviewId(rev.id)}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-br from-teal-50 to-sky-50 border-teal-400 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-teal-300 hover:bg-teal-50/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-teal-800">
                  {rev.targetAlias}
                </span>
                {rev.status === 'COMPLETED' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Scored {rev.averageScore}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <Clock className="w-3.5 h-3.5" />
                    Pending
                  </span>
                )}
              </div>
              <div className="text-xs font-medium text-slate-700 mt-1 truncate">
                {rev.assignmentCode} · {rev.assignmentTitle}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {rev.language.toUpperCase()} · Tests {rev.passedCount}/{rev.totalCount} (
                {rev.functionalScore}%)
              </div>
            </button>
          );
        })}
      </div>

      {/* Split Code Viewer + Rubric Form */}
      {activeReview && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Anonymized Source Code */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/70 to-slate-50 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-sm font-bold text-teal-800">
                  {activeReview.targetAlias}
                </div>
                <div className="text-xs text-slate-600">
                  Author Redacted · {activeReview.language.toUpperCase()} · Runtime{' '}
                  <span className="tabular-nums">{activeReview.avgRuntimeMs} ms</span>
                </div>
              </div>
              <div className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                Runner: {activeReview.passedCount}/{activeReview.totalCount} Passed
              </div>
            </div>

            <div className="flex bg-slate-950 text-slate-100 font-mono text-[13px] leading-6 overflow-x-auto max-h-[520px] overflow-y-auto">
              <div
                aria-hidden="true"
                className="select-none py-4 px-3 text-right text-teal-400/70 bg-slate-900/90 border-r border-slate-800 tabular-nums min-w-[44px]"
              >
                {lines.map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <pre className="p-4 text-slate-100 whitespace-pre">{activeReview.sourceCode}</pre>
            </div>
          </div>

          {/* OBE Rubric Evaluation Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 bg-white border border-teal-200/80 rounded-xl overflow-hidden"
          >
            <div className="h-1 bg-gradient-to-r from-teal-500 via-emerald-500 to-sky-500" />
            <div className="p-5 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    OBE Peer Evaluation Rubric
                  </h3>
                  <p className="text-xs text-slate-500">
                    Aligned with PO-2, PO-3, and PO-10 criteria
                  </p>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200 text-right">
                  <div className="text-[11px] font-medium text-teal-700">Average</div>
                  <div className="font-display text-xl font-bold text-teal-900 tabular-nums">
                    {computedAverage}
                  </div>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
                >
                  {error}
                </div>
              )}
              {success && (
                <div className="px-3.5 py-2.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                  {success}
                </div>
              )}

              {/* PO-2 */}
              <div className="p-3 bg-sky-50/50 border border-sky-200/70 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="po2-range" className="font-semibold text-sky-900">
                    PO-2 · Problem Analysis &amp; Edge Cases
                  </label>
                  <span className="font-mono font-bold text-sky-700 tabular-nums">
                    {po2} / 100
                  </span>
                </div>
                <input
                  id="po2-range"
                  type="range"
                  min={0}
                  max={100}
                  value={po2}
                  onChange={(e) => setPo2(Number(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer"
                />
                <p className="text-xs text-slate-600">
                  Algorithmic correctness, time/space efficiency, and boundary input handling.
                </p>
              </div>

              {/* PO-3 */}
              <div className="p-3 bg-violet-50/50 border border-violet-200/70 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="po3-range" className="font-semibold text-violet-900">
                    PO-3 · Design &amp; Code Modularity
                  </label>
                  <span className="font-mono font-bold text-violet-700 tabular-nums">
                    {po3} / 100
                  </span>
                </div>
                <input
                  id="po3-range"
                  type="range"
                  min={0}
                  max={100}
                  value={po3}
                  onChange={(e) => setPo3(Number(e.target.value))}
                  className="w-full accent-violet-600 cursor-pointer"
                />
                <p className="text-xs text-slate-600">
                  Clean control flow, separation of concerns, and avoidance of redundant logic.
                </p>
              </div>

              {/* PO-10 */}
              <div className="p-3 bg-teal-50/50 border border-teal-200/70 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="po10-range" className="font-semibold text-teal-900">
                    PO-10 · Readability &amp; Communication
                  </label>
                  <span className="font-mono font-bold text-teal-700 tabular-nums">
                    {po10} / 100
                  </span>
                </div>
                <input
                  id="po10-range"
                  type="range"
                  min={0}
                  max={100}
                  value={po10}
                  onChange={(e) => setPo10(Number(e.target.value))}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <p className="text-xs text-slate-600">
                  Meaningful identifier naming, consistent formatting, and code clarity.
                </p>
              </div>

              {/* Mandatory Written Feedback */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="peer-feedback" className="font-medium text-slate-800">
                    Constructive Code Review Feedback
                  </label>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {feedback.trim().length} / 20 min chars
                  </span>
                </div>
                <textarea
                  id="peer-feedback"
                  required
                  minLength={20}
                  rows={4}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Evaluate complexity, edge case coverage, and maintainability..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || feedback.trim().length < 20}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? 'Saving Evaluation...'
                  : activeReview.status === 'COMPLETED'
                    ? 'Update Peer Review'
                    : 'Submit Double-Blind Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import { AlertTriangle, CheckCircle2, Download, Search, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, downloadAuthorizedCsv } from '../lib/api.ts';
import type {
  Assignment,
  GradebookEntry,
  InstructorReviewOverviewItem,
} from '../types.ts';

interface InstructorRoutingGradebookPanelProps {
  token: string;
  assignments: Assignment[];
}

interface InstructorGradebookResponse {
  assignment: {
    id: string;
    code: string;
    title: string;
    weights: { w1Test: number; w2Originality: number; w3PeerReview: number };
    plagiarismThreshold: number;
  };
  entries: GradebookEntry[];
}

export function InstructorRoutingGradebookPanel({
  token,
  assignments,
}: InstructorRoutingGradebookPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(assignments[0]?.id ?? '');
  const [gradebook, setGradebook] = useState<InstructorGradebookResponse | null>(null);
  const [routes, setRoutes] = useState<InstructorReviewOverviewItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [routing, setRouting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadData(assignmentId: string) {
    if (!assignmentId) return;
    setLoading(true);
    setError(null);
    try {
      const [gbRes, revRes] = await Promise.all([
        apiFetch<InstructorGradebookResponse>(`/api/assignments/${assignmentId}/gradebook`, {
          token,
        }),
        apiFetch<{ reviews: InstructorReviewOverviewItem[] }>(
          `/api/assignments/${assignmentId}/reviews/overview`,
          { token }
        ),
      ]);
      setGradebook(gbRes);
      setRoutes(revRes.reviews);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load gradebook.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData(selectedId);
  }, [selectedId, token]);

  async function handleRunRouting() {
    if (!selectedId) return;
    setRouting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        routedCount: number;
        participatingAuthors: number;
        peersPerSubmission: number;
      }>(`/api/assignments/${selectedId}/route-reviews`, {
        method: 'POST',
        token,
      });
      setNotice(
        `Double-blind derangement routed ${res.routedCount} assignments across ${res.participatingAuthors} authors (${res.peersPerSubmission} peer(s) per submission, zero self-reviews).`
      );
      await loadData(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Routing failed.');
    } finally {
      setRouting(false);
    }
  }

  async function handleExportCsv() {
    if (!gradebook) return;
    try {
      await downloadAuthorizedCsv(
        `/api/assignments/${gradebook.assignment.id}/gradebook/export`,
        token,
        `${gradebook.assignment.code}_gradebook.csv`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  }

  const filteredEntries = useMemo(() => {
    if (!gradebook) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return gradebook.entries;
    return gradebook.entries.filter(
      (e) =>
        e.studentName.toLowerCase().includes(q) ||
        e.universityId.toLowerCase().includes(q)
    );
  }, [gradebook, searchQuery]);

  if (assignments.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
        No assignments available.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white border border-amber-200/80 rounded-xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-amber-500 via-teal-500 to-indigo-600" />
        <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Composite Gradebook &amp; Double-Blind Peer Router
            </h2>
            <p className="text-xs text-indigo-700 mt-0.5">
              G = (w₁ × Functional) + (w₂ × (100 − PlagiarismIndex)) + (w₃ × PeerReviewAvg)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select assignment"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              {assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={routing}
              onClick={handleRunRouting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {routing ? 'Routing...' : 'Run Peer Routing'}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-800 bg-indigo-100 hover:bg-indigo-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 text-sm text-teal-900 bg-teal-50 border border-teal-200 rounded-xl">
          {notice}
        </div>
      )}

      {/* Batch Composite Gradebook Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-900">
            Batch 61[E] Composite Gradebook
            {gradebook && (
              <span className="ml-2 text-xs font-normal text-indigo-700 tabular-nums">
                (w₁={gradebook.assignment.weights.w1Test}, w₂=
                {gradebook.assignment.weights.w2Originality}, w₃=
                {gradebook.assignment.weights.w3PeerReview})
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter student or ID..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading gradebook...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold">ID</th>
                  <th className="py-2.5 px-4 font-semibold">Runtime</th>
                  <th className="py-2.5 px-4 font-semibold text-right text-sky-800">Functional</th>
                  <th className="py-2.5 px-4 font-semibold text-right text-violet-800">
                    Max AST Match
                  </th>
                  <th className="py-2.5 px-4 font-semibold text-right text-teal-800">Peer Avg</th>
                  <th className="py-2.5 px-4 font-semibold text-right text-indigo-900">
                    Composite G
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEntries.map((row) => (
                  <tr key={row.studentId} className="hover:bg-indigo-50/30">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.studentName}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {row.universityId}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-sky-700">
                      {row.language ? row.language.toUpperCase() : 'Not Submitted'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.submissionId ? `${row.functionalScore.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {!row.submissionId ? (
                        <span className="text-slate-400">—</span>
                      ) : row.isPlagiarismFlagged ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {row.maxPlagiarismIndex.toFixed(1)}% FLAG
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {row.maxPlagiarismIndex.toFixed(1)}%
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-teal-800">
                      {row.peerReviewAverage !== null
                        ? `${row.peerReviewAverage.toFixed(1)} (${row.completedReviewsReceived})`
                        : 'Pending'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-indigo-700">
                      {row.submissionId ? row.compositeGrade.toFixed(1) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Double-Blind Peer Review Routing Audit */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-teal-50/60 to-slate-50 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Double-Blind Routing Audit ({routes.length} Assignments)
            </h3>
            <p className="text-xs text-slate-500">
              Identities are shown strictly in this instructor audit view; students only see the
              anonymized target alias.
            </p>
          </div>
        </div>

        {routes.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Click &ldquo;Run Peer Routing&rdquo; above to assign each validated submission to two
            anonymous peer reviewers.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Assigned Reviewer</th>
                  <th className="py-2.5 px-4 font-semibold">Anonymized Target</th>
                  <th className="py-2.5 px-4 font-semibold">True Author (Instructor Only)</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Rubric Avg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {routes.map((r) => (
                  <tr key={r.id} className="hover:bg-teal-50/20">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {r.reviewerName}{' '}
                      <span className="font-mono text-slate-500">({r.reviewerUniversityId})</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-teal-700">
                      {r.targetAlias}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {r.authorName}{' '}
                      <span className="font-mono text-slate-500">({r.authorUniversityId})</span>
                    </td>
                    <td className="py-2.5 px-4">
                      {r.status === 'COMPLETED' ? (
                        <span className="text-emerald-700 font-semibold">COMPLETED</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">PENDING</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-indigo-800">
                      {r.averageScore !== null ? r.averageScore.toFixed(1) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

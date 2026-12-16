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
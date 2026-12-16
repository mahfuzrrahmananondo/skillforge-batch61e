import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Eye,
  Search,
  UserPlus,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { InstructorOverviewResponse, InstructorStudentSummary } from '../types.ts';

interface InstructorOverviewPanelProps {
  token: string;
  onNavigateTab: (tab: 'ast-matrix' | 'gradebook-routing' | 'assignments') => void;
}

export function InstructorOverviewPanel({
  token,
  onNavigateTab,
}: InstructorOverviewPanelProps) {
  const [data, setData] = useState<InstructorOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'FLAGGED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedSubId, setInspectedSubId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [batch, setBatch] = useState('Batch 61[E]');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await apiFetch<InstructorOverviewResponse>('/api/instructor/overview', {
        token,
      });
      setData(res);
      if (res.recentSubmissions.length > 0 && !inspectedSubId) {
        setInspectedSubId(res.recentSubmissions[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, [token]);

  async function handleEnrollStudent(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ student: InstructorStudentSummary }>('/api/instructor/students', {
        method: 'POST',
        token,
        body: { name, studentId, email, batch, password },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              stats: { ...prev.stats, enrolledStudents: prev.stats.enrolledStudents + 1 },
              students: [...prev.students, res.student],
            }
          : prev
      );
      setName('');
      setStudentId('');
      setEmail('');
      setPassword('');
      setNotice(`Enrolled ${res.student.name} (${res.student.studentId}) into ${res.student.batch}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enroll student.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStudent(student: InstructorStudentSummary) {
    setError(null);
    try {
      const res = await apiFetch<{ student: InstructorStudentSummary }>(
        `/api/instructor/students/${student.id}`,
        {
          method: 'PATCH',
          token,
          body: { active: !student.active },
        }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              students: prev.students.map((s) =>
                s.id === student.id ? { ...s, active: res.student.active } : s
              ),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update student status.');
    }
  }

  const visibleStudents = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.students.filter((s) => {
      if (filter === 'ACTIVE' && !s.active) return false;
      if (filter === 'FLAGGED' && s.flaggedCount === 0) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
      );
    });
  }, [data, filter, searchQuery]);

  const inspectedSubmission = useMemo(
    () => data?.recentSubmissions.find((s) => s.id === inspectedSubId) ?? null,
    [data, inspectedSubId]
  );

  return (
    <div className="space-y-6">
      {/* 5-Column Color-Coded KPI Command Strip */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4">
            <div className="text-xs font-medium text-sky-700">Enrolled Students</div>
            <div className="font-display text-2xl font-bold text-sky-950 tabular-nums mt-1">
              {data.stats.enrolledStudents}
            </div>
          </div>
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
            <div className="text-xs font-medium text-indigo-700">Lab Assignments</div>
            <div className="font-display text-2xl font-bold text-indigo-950 tabular-nums mt-1">
              {data.stats.totalAssignments}
            </div>
          </div>
          <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4">
            <div className="text-xs font-medium text-teal-700">Code Submissions</div>
            <div className="font-display text-2xl font-bold text-teal-950 tabular-nums mt-1">
              {data.stats.totalSubmissions}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('ast-matrix')}
            className="bg-rose-50/70 border border-rose-200 hover:border-rose-400 rounded-xl p-4 text-left transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-rose-700">Flagged AST Pairs</div>
            <div className="font-display text-2xl font-bold text-rose-800 tabular-nums mt-1">
              {data.stats.flaggedPairs}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('gradebook-routing')}
            className="bg-amber-50/70 border border-amber-200 hover:border-amber-400 rounded-xl p-4 text-left transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-amber-700">Peer Reviews Done</div>
            <div className="font-display text-2xl font-bold text-amber-950 tabular-nums mt-1">
              {data.stats.completedReviews} / {data.stats.totalReviews}
            </div>
          </button>
        </div>
      )}

      {/* Quick Action Bar */}
      <div className="bg-white border border-violet-200/80 rounded-xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-violet-600 via-indigo-600 to-teal-500" />
        <div className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Instructor Lab Command Console
            </h2>
            <p className="text-xs text-violet-700 mt-0.5">
              Enroll Batch 61[E] students, audit live submissions, and launch AST or peer routing
              workflows
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('ast-matrix')}
              className="px-3.5 py-2 text-xs font-medium text-violet-800 bg-violet-100 hover:bg-violet-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open AST Matrix
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('gradebook-routing')}
              className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-100 hover:bg-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Gradebook &amp; Routing
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('assignments')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Assignments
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
        <div className="px-4 py-3 text-sm text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-xl">
          {notice}
        </div>
      )}

      {/* Enroll Student Form + Student Roster Directory */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleEnrollStudent}
          className="lg:col-span-4 bg-white border border-indigo-200/80 rounded-xl overflow-hidden"
        >
          <div className="h-1 bg-gradient-to-r from-sky-500 to-violet-600" />
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
              <UserPlus className="w-4 h-4 text-indigo-700" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Enroll Student to Batch
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rafiqul Islam"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Student ID</label>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="2241081288"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Batch</label>
                <input
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                University Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rafiqul@batch61e.edu"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Initial Password (optional)
              </label>
              <input
                type="password"
                minLength={6}
                value={password}
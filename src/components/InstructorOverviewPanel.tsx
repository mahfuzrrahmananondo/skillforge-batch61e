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
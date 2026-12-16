import { RotateCcw, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { AdminStats, Role, UserProfile } from '../types.ts';

interface AdminConsolePanelProps {
  token: string;
  onDataReset: () => void;
}

export function AdminConsolePanel({ token, onDataReset }: AdminConsolePanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [loading, setLoading] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('STUDENT');
  const [batch, setBatch] = useState('Batch 61[E]');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: UserProfile[]; stats: AdminStats }>('/api/admin/users', {
        token,
      });
      setUsers(res.users);
      setStats(res.stats);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, [token]);

  async function handleProvision(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/admin/users', {
        method: 'POST',
        token,
        body: { name, studentId, email, role, batch, password },
      });
      setUsers((prev) => [...prev, res.user]);
      setName('');
      setStudentId('');
      setEmail('');
      setPassword('');
      setNotice(`Provisioned ${res.user.name} (${res.user.role}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to provision user.');
    }
  }

  async function handleToggleActive(user: UserProfile) {
    try {
      const res = await apiFetch<{ user: UserProfile }>(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        token,
        body: { active: !user.active },
      });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? res.user : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    }
  }

  async function handleResetDemo() {
    await apiFetch('/api/admin/reset-demo', { method: 'POST', token });
    setConfirmReset(false);
    setNotice('Batch 61[E] dataset reset to clean baseline.');
    await loadUsers();
    onDataReset();
  }

  const visibleUsers = useMemo(
    () => (roleFilter === 'ALL' ? users : users.filter((u) => u.role === roleFilter)),
    [users, roleFilter]
  );

  return (
    <div className="space-y-6">
      {/* Color-Coded System Overview Strip */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4">
            <div className="text-xs font-medium text-sky-700">Provisioned Users</div>
            <div className="font-display text-2xl font-bold text-sky-950 tabular-nums mt-1">
              {stats.totalUsers}
            </div>
          </div>
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
            <div className="text-xs font-medium text-indigo-700">Lab Assignments</div>
            <div className="font-display text-2xl font-bold text-indigo-950 tabular-nums mt-1">
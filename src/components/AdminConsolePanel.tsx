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
              {stats.totalAssignments}
            </div>
          </div>
          <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4">
            <div className="text-xs font-medium text-teal-700">Code Submissions</div>
            <div className="font-display text-2xl font-bold text-teal-950 tabular-nums mt-1">
              {stats.totalSubmissions}
            </div>
          </div>
          <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-4">
            <div className="text-xs font-medium text-rose-700">Flagged AST Pairs</div>
            <div className="font-display text-2xl font-bold text-rose-800 tabular-nums mt-1">
              {stats.flaggedPairs}
            </div>
          </div>
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
            <div className="text-xs font-medium text-amber-700">Peer Reviews Done</div>
            <div className="font-display text-2xl font-bold text-amber-950 tabular-nums mt-1">
              {stats.completedReviews} / {stats.totalReviews}
            </div>
          </div>
        </div>
      )}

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

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* User Provisioning Form */}
        <form
          onSubmit={handleProvision}
          className="lg:col-span-4 bg-white border border-amber-200/80 rounded-xl overflow-hidden"
        >
          <div className="h-1 bg-gradient-to-r from-amber-500 to-indigo-600" />
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
              <UserPlus className="w-4 h-4 text-indigo-700" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Provision Batch User
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tasnim Akter"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  University ID
                </label>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="2241081255"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="STUDENT">Student</option>
                  <option value="INSTRUCTOR">Instructor</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tasnim@batch61e.edu"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Batch</label>
                <input
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Initial Password
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg shadow-sm cursor-pointer"
            >
              Add User to Batch
            </button>

            <div className="pt-4 border-t border-slate-200">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Demo Dataset
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="flex-1 py-2 px-3 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="py-2 px-3 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Directory Table */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-indigo-50/40 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              RBAC User Directory
            </h3>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {(['ALL', 'STUDENT', 'INSTRUCTOR', 'ADMIN'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    roleFilter === r
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {r === 'ALL' ? 'All' : r.charAt(0) + r.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading directory...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                    <th className="py-2.5 px-4 font-semibold">Name</th>
                    <th className="py-2.5 px-4 font-semibold">ID</th>
                    <th className="py-2.5 px-4 font-semibold">Role</th>
                    <th className="py-2.5 px-4 font-semibold">Batch</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {visibleUsers.map((u) => {
                    const roleTone =
                      u.role === 'INSTRUCTOR'
                        ? 'text-violet-700'
                        : u.role === 'ADMIN'
                          ? 'text-amber-700'
                          : 'text-sky-700';
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{u.name}</div>
                          <div className="text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                          {u.studentId}
                        </td>
                        <td className={`py-2.5 px-4 font-semibold ${roleTone}`}>{u.role}</td>
                        <td className="py-2.5 px-4 text-slate-600">{u.batch}</td>
                        <td className="py-2.5 px-4">
                          {u.active ? (
                            <span className="text-emerald-700 font-semibold">ACTIVE</span>
                          ) : (
                            <span className="text-slate-400 font-semibold">SUSPENDED</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {u.role !== 'ADMIN' && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className="text-indigo-700 hover:underline font-medium cursor-pointer"
                            >
                              {u.active ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

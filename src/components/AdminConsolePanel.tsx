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
import {
  ArrowRight,
  Award,
  BookOpen,
  Code2,
  Download,
  GitCompare,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';

interface AuthGateProps {
  onAuthenticated: (token: string, user: UserProfile) => void;
}

type AuthTab = 'demo' | 'login' | 'register' | 'instructor' | 'admin';

const TEAM_MEMBERS = [
  { name: 'Mahfuzur Rahman', id: '2241081005', focus: 'Execution Runner & Gradebook Engine' },
  { name: 'Suchita Biswas', id: '2241081077', focus: 'Workspace UI, Peer Rubric & AST Matrix' },
  { name: 'Md Rahim Ahmmed', id: '2241081177', focus: 'AST Normalization & Jaccard Similarity' },
  { name: 'Sunit Mondol', id: '2241081161', focus: 'RBAC Auth & Double-Blind Derangement' },
  { name: 'Fahim Isteak', id: '2241081184', focus: 'Integration Verification & CI/CD Workflows' },
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('demo');
  const [demoProfiles, setDemoProfiles] = useState<UserProfile[]>([]);
  const [adminRequiresSetup, setAdminRequiresSetup] = useState(false);
  const [instructorRequiresInvite, setInstructorRequiresInvite] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regRole, setRegRole] = useState<'STUDENT' | 'INSTRUCTOR'>('STUDENT');
  const [regName, setRegName] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regBatch, setRegBatch] = useState('Batch 61[E]');
  const [regPassword, setRegPassword] = useState('');
  const [regInviteCode, setRegInviteCode] = useState('');

  const [adminPasscode, setAdminPasscode] = useState('');

  const [loading, setLoading] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ profiles: UserProfile[] }>('/api/auth/demo-profiles')
      .then((data) => setDemoProfiles(data.profiles))
      .catch(() => {});

    apiFetch<{ requiresSetup: boolean }>('/api/auth/admin-status')
      .then((data) => setAdminRequiresSetup(data.requiresSetup))
      .catch(() => {});

    apiFetch<{ requiresInviteCode: boolean }>('/api/auth/instructor-status')
      .then((data) => setInstructorRequiresInvite(data.requiresInviteCode))
      .catch(() => {});
  }, []);

  async function handleDemoEnter(userId: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/demo-session', {
        method: 'POST',
        body: { userId },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start session.');
    } finally {
      setLoading(false);
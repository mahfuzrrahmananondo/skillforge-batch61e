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
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { email: loginEmail, password: loginPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: {
          name: regName,
          studentId: regStudentId,
          email: regEmail,
          password: regPassword,
          batch: regBatch,
          role: regRole,
          inviteCode: regRole === 'INSTRUCTOR' ? regInviteCode : undefined,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/admin-login', {
        method: 'POST',
        body: { passcode: adminPasscode },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadZip() {
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/project-archive');
      if (!res.ok) throw new Error('Unable to download archive.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'skillforge-github-ready.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      window.location.href = '/skillforge-github-ready.zip';
    } finally {
      setDownloadingZip(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 flex flex-col">
      {/* Top Color Spectrum Hairline */}
      <div className="h-1 w-full bg-gradient-to-r from-sky-500 via-indigo-600 to-teal-500" />

      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 bg-clip-text text-transparent whitespace-nowrap shrink-0"
          >
            SkillForge
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#pipeline"
              className="hover:text-indigo-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pipeline
            </a>
            <a
              href="#formulation"
              className="hover:text-indigo-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              AST Scoring
            </a>
            <a
              href="#obe-mapping"
              className="hover:text-indigo-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              OBE Rubrics
            </a>
            <a
              href="#lab-team"
              className="hover:text-indigo-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Lab Team
            </a>
          </nav>

          <button
            type="button"
            onClick={() => {
              setActiveTab('demo');
              document.getElementById('workspace-access')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Workspace
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1">
        {/* Hero Split Section with Colorful Ambient Backdrop */}
        <section className="relative overflow-hidden bg-gradient-to-br from-sky-50/90 via-indigo-50/50 to-teal-50/70 border-b border-slate-200/80">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between gap-8 py-2">
              <div className="space-y-5">
                <p className="text-sm font-semibold text-indigo-700">
                  Software Engineering Lab · Batch 61[E]
                </p>
                <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
                  Automated Code Evaluation,{' '}
                  <span className="bg-gradient-to-r from-blue-700 via-indigo-600 to-teal-600 bg-clip-text text-transparent">
                    AST Integrity
                  </span>
                  , and Double-Blind Peer Review
                </h1>
                <p className="text-base lg:text-lg text-slate-600 leading-relaxed max-w-2xl">
                  SkillForge replaces manual grading pipelines with an isolated multi-language test
                  runner, structural Abstract Syntax Tree similarity indexing, and anonymized
                  two-peer rubric routing connected directly to a weighted composite gradebook.
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-5 pt-6 border-t border-indigo-200/60">
                <div className="bg-white/80 backdrop-blur-sm border border-sky-200 rounded-xl p-4">
                  <div className="font-display text-2xl font-bold text-sky-700 tabular-nums">
                    5 Runtimes
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Isolated Python, Node.js, C, C++, and Java execution with timeout guards
                  </p>
                </div>
                <div className="bg-white/80 backdrop-blur-sm border border-violet-200 rounded-xl p-4">
                  <div className="font-display text-2xl font-bold text-violet-700 tabular-nums">
                    &gt; 70% AST
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Structural token normalization catches renamed variables automatically
                  </p>
                </div>
                <div className="bg-white/80 backdrop-blur-sm border border-teal-200 rounded-xl p-4">
                  <div className="font-display text-2xl font-bold text-teal-700 tabular-nums">
                    2 Peers / Sub
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Derangement routing strips author identity and prevents self-review
                  </p>
                </div>
              </div>
            </div>

            {/* Right Auth & Role Switcher Card */}
            <div
              id="workspace-access"
              className="lg:col-span-5 bg-white border border-indigo-200/80 rounded-2xl shadow-sm overflow-hidden flex flex-col justify-between"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-sky-500 via-indigo-600 to-teal-500" />
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Workspace Access
                    </h2>
                    <span className="text-xs font-medium text-indigo-700">RBAC Session</span>
                  </div>

                  {/* Segmented Auth Tabs */}
                  <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                    {(
                      [
                        { id: 'demo', label: 'Demo' },
                        { id: 'login', label: 'Sign In' },
                        { id: 'register', label: 'Sign Up' },
                        { id: 'instructor', label: 'Instructor' },
                        { id: 'admin', label: 'Admin' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id);
                          setError(null);
                        }}
                        className={`py-2 px-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                          activeTab === tab.id
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mb-4 px-3.5 py-2.5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
                    >
                      {error}
                    </div>
                  )}

                  {activeTab === 'demo' && (
                    <div className="space-y-3">
                      <p className="text-sm text-slate-600 mb-3">
                        Select a pre-seeded Batch 61[E] lab profile to explore Student execution &amp;
                        peer review or Instructor AST auditing.
                      </p>
                      <div className="space-y-2">
                        {demoProfiles.map((profile, idx) => {
                          const isInstructor = profile.role === 'INSTRUCTOR';
                          const tone = isInstructor
                            ? 'border-violet-200 hover:border-violet-400 hover:bg-violet-50/60'
                            : idx % 2 === 0
                              ? 'border-sky-200 hover:border-sky-400 hover:bg-sky-50/60'
                              : 'border-teal-200 hover:border-teal-400 hover:bg-teal-50/60';
                          const iconBg = isInstructor
                            ? 'bg-violet-100 text-violet-700'
                            : idx % 2 === 0
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-teal-100 text-teal-700';

                          return (
                            <button
                              key={profile.id}
                              type="button"
                              disabled={loading}
                              onClick={() => handleDemoEnter(profile.id)}
                              className={`w-full px-3.5 py-3 bg-white border rounded-xl transition-all flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-60 ${tone}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}
                                >
                                  {isInstructor ? (
                                    <UserCheck className="w-4 h-4" />
                                  ) : (
                                    <GraduationCap className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-slate-900 truncate">
                                    {profile.name}
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                                    {isInstructor ? 'Course Instructor' : 'Student'} ·{' '}
                                    <span className="font-mono tabular-nums">
                                      {profile.studentId}
                                    </span>{' '}
                                    · {profile.batch}
                                  </div>
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 whitespace-nowrap shrink-0">
                                Enter <ArrowRight className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeTab === 'login' && (
                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <div>
                        <label
                          htmlFor="login-email"
                          className="block text-sm font-medium text-slate-700 mb-1.5"
                        >
                          University Email
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="student@batch61e.edu"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="login-password"
                          className="block text-sm font-medium text-slate-700 mb-1.5"
                        >
                          Password
                        </label>
                        <input
                          id="login-password"
                          type="password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg transition-all cursor-pointer disabled:opacity-60"
                      >
                        {loading ? 'Verifying...' : 'Sign In'}
                      </button>
                    </form>
                  )}

                  {activeTab === 'register' && (
                    <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                      <div>
                        <span className="block text-xs font-medium text-slate-700 mb-1.5">
                          Account Role
                        </span>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setRegRole('STUDENT');
                              setError(null);
                            }}
                            className={`py-1.5 px-2.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                              regRole === 'STUDENT'
                                ? 'bg-teal-600 text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <GraduationCap className="w-3.5 h-3.5" />
                            Student
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRegRole('INSTRUCTOR');
                              setError(null);
                            }}
                            className={`py-1.5 px-2.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                              regRole === 'INSTRUCTOR'
                                ? 'bg-violet-600 text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Instructor
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="reg-name"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Full Name
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            required
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            placeholder={
                              regRole === 'INSTRUCTOR' ? 'Dr. Nadia Rahman' : 'Ayesha Siddika'
                            }
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reg-sid"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            {regRole === 'INSTRUCTOR' ? 'Faculty / Staff ID' : 'Student ID'}
                          </label>
                          <input
                            id="reg-sid"
                            type="text"
                            required
                            value={regStudentId}
                            onChange={(e) => setRegStudentId(e.target.value)}
                            placeholder={regRole === 'INSTRUCTOR' ? 'FAC-CSE-09' : '2241081210'}
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="reg-email"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            University Email
                          </label>
                          <input
                            id="reg-email"
                            type="email"
                            required
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder={
                              regRole === 'INSTRUCTOR'
                                ? 'nadia.rahman@cse.edu'
                                : 'ayesha@batch61e.edu'
                            }
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reg-batch"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Batch / Section
                          </label>
                          <input
                            id="reg-batch"
                            type="text"
                            value={regBatch}
                            onChange={(e) => setRegBatch(e.target.value)}
                            placeholder="Batch 61[E]"
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-password"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Password (min 6 characters)
                        </label>
                        <input
                          id="reg-password"
                          type="password"
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Choose a password"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                        />
                      </div>

                      {regRole === 'INSTRUCTOR' && instructorRequiresInvite && (
                        <div>
                          <label
                            htmlFor="reg-invite-code"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Instructor Invite Code
                          </label>
                          <input
                            id="reg-invite-code"
                            type="password"
                            required
                            value={regInviteCode}
                            onChange={(e) => setRegInviteCode(e.target.value)}
                            placeholder="Enter department invite code"
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading}
                        className={`w-full py-2.5 px-4 text-sm font-medium text-white rounded-lg transition-all cursor-pointer disabled:opacity-60 ${
                          regRole === 'INSTRUCTOR'
                            ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700'
                            : 'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700'
                        }`}
                      >
                        {loading
                          ? 'Creating Account...'
                          : regRole === 'INSTRUCTOR'
                            ? 'Create Instructor Account'
                            : 'Create Student Account'}
                      </button>
                    </form>
                  )}

                  {activeTab === 'instructor' && (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-600">
                        Manage Batch 61[E] student rosters, inspect submissions, run AST plagiarism
                        scans, route double-blind peer reviews, and export composite grades.
                      </p>

                      {demoProfiles
                        .filter((p) => p.role === 'INSTRUCTOR')
                        .map((inst) => (
                          <button
                            key={inst.id}
                            type="button"
                            disabled={loading}
                            onClick={() => handleDemoEnter(inst.id)}
                            className="w-full px-4 py-3 bg-violet-50/70 hover:bg-violet-100/80 border border-violet-300 rounded-xl transition-all flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-60"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
                                <UserCheck className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 truncate">
                                  {inst.name}
                                </div>
                                <div className="text-xs text-violet-800 mt-0.5 truncate">
                                  Instructor Console ·{' '}
                                  <span className="font-mono">{inst.studentId}</span>
                                </div>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-800 whitespace-nowrap shrink-0">
                              Open Console <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        ))}

                      <form
                        onSubmit={handleLoginSubmit}
                        className="pt-3 border-t border-slate-200 space-y-3"
                      >
                        <div className="text-xs font-semibold text-slate-700">
                          Or sign in with Instructor credentials
                        </div>
                        <input
                          type="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="instructor@cse.edu"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                        />
                        <input
                          type="password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                        />
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2 px-4 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {loading ? 'Signing In...' : 'Sign In as Instructor'}
                        </button>
                      </form>

                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-600">New course instructor?</span>
                        <button
                          type="button"
                          onClick={() => {
                            setRegRole('INSTRUCTOR');
                            setActiveTab('register');
                            setError(null);
                          }}
                          className="text-xs font-semibold text-violet-700 hover:text-violet-900 hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
                        >
                          Create Instructor account
                        </button>
                      </div>
                    </div>
                  )}

                  {activeTab === 'admin' && (
                    <form onSubmit={handleAdminSubmit} className="space-y-4">
                      <p className="text-sm text-slate-600">
                        {adminRequiresSetup
                          ? 'First-run setup: choose an Admin passcode (at least 6 characters) to claim the Lab Systems Office console.'
                          : 'Enter the server Admin passcode to access user and batch provisioning.'}
                      </p>
                      <div>
                        <label
                          htmlFor="admin-passcode"
                          className="block text-sm font-medium text-slate-700 mb-1.5"
                        >
                          {adminRequiresSetup ? 'Create Admin Passcode' : 'Admin Passcode'}
                        </label>
                        <input
                          id="admin-passcode"
                          type="password"
                          required
                          minLength={6}
                          value={adminPasscode}
                          onChange={(e) => setAdminPasscode(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 text-sm font-medium text-white bg-gradient-to-r from-slate-800 to-indigo-900 hover:from-slate-900 hover:to-indigo-950 rounded-lg transition-all cursor-pointer disabled:opacity-60"
                      >
                        {loading
                          ? 'Authenticating...'
                          : adminRequiresSetup
                            ? 'Claim & Open Admin Console'
                            : 'Unlock Admin Console'}
                      </button>
                    </form>
                  )}
                </div>

                <p className="text-xs text-slate-500 mt-6 pt-4 border-t border-slate-200">
                  Authenticated sessions use server-signed Bearer tokens held strictly in memory.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* System Pipeline Section */}
        <section id="pipeline" className="bg-white py-14">
          <div className="max-w-[1280px] mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                01. Four-Stage Automated Lab Pipeline
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Every student code submission moves deterministically through isolated compilation,
                structural AST tokenization, anonymous peer routing, and weighted grade aggregation.
              </p>
            </div>

            <div className="grid md:grid-cols-4 gap-6">
              <div className="bg-sky-50/60 border border-sky-200 rounded-xl overflow-hidden">
                <div className="h-1 bg-sky-500" />
                <div className="p-5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                    <Code2 className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Isolated Test Runner
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Executes Python, JavaScript, C, C++, and Java against public and hidden
                    input/output suites with strict timeouts and stream truncation.
                  </p>
                </div>
              </div>

              <div className="bg-violet-50/60 border border-violet-200 rounded-xl overflow-hidden">
                <div className="h-1 bg-violet-500" />
                <div className="p-5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
                    <GitCompare className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    AST Similarity Index
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Strips comments, whitespace, and local variable identifiers into normalized
                    syntax tokens to flag structural matches exceeding 70%.
                  </p>
                </div>
              </div>

              <div className="bg-teal-50/60 border border-teal-200 rounded-xl overflow-hidden">
                <div className="h-1 bg-teal-500" />
                <div className="p-5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Double-Blind Routing
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Derangement permutation strips author metadata and assigns each submission to
                    two peers without self-review or reciprocal pairs.
                  </p>
                </div>
              </div>

              <div className="bg-amber-50/60 border border-amber-200 rounded-xl overflow-hidden">
                <div className="h-1 bg-amber-500" />
                <div className="p-5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Award className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Composite Gradebook
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Aggregates functional test scores, AST originality, and peer rubric averages
                    into instructor-auditable CSV grade reports.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mathematical Formulation & OBE Mapping */}
        <section id="formulation" className="border-t border-slate-200 bg-[#f4f7fb] py-14">
          <div className="max-w-[1280px] mx-auto px-6 grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-700" />
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  02. Scoring &amp; Similarity Formulations
                </h2>
              </div>
              <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-4">
                <div>
                  <div className="text-xs font-semibold text-blue-700 mb-1.5">
                    Composite Final Grade
                  </div>
                  <div className="font-mono text-sm text-blue-950 bg-blue-50 border border-blue-200 rounded-lg p-3 leading-relaxed">
                    G = (w₁ × Functional) + (w₂ × (100 − PlagiarismIndex)) + (w₃ × PeerReviewAvg)
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-violet-700 mb-1.5">
                    AST Jaccard Similarity Index
                  </div>
                  <div className="font-mono text-sm text-violet-950 bg-violet-50 border border-violet-200 rounded-lg p-3 leading-relaxed">
                    Similarity(A, B) = (|Tokens(A) ∩ Tokens(B)| / |Tokens(A) ∪ Tokens(B)|) × 100%
                  </div>
                </div>
              </div>
            </div>

            <div id="obe-mapping" className="lg:col-span-7 space-y-5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-700" />
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  03. Outcome-Based Education (OBE) Rubric Alignment
                </h2>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-indigo-50/50 text-slate-700">
                      <th className="py-3 px-4 font-semibold">PO Category</th>
                      <th className="py-3 px-4 font-semibold">Program Outcome Alignment</th>
                      <th className="py-3 px-4 font-semibold">SkillForge Implementation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700">
                    <tr>
                      <td className="py-3 px-4 font-mono font-bold text-sky-700 whitespace-nowrap">
                        PO-2
                      </td>
                      <td className="py-3 px-4">Problem Analysis &amp; Edge Case Handling</td>
                      <td className="py-3 px-4">
                        Hidden unit test suites &amp; runtime execution profiling
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-mono font-bold text-violet-700 whitespace-nowrap">
                        PO-3
                      </td>
                      <td className="py-3 px-4">Design &amp; Modularity of Solutions</td>
                      <td className="py-3 px-4">
                        Decoupled AST evaluation &amp; peer architecture scoring
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                        PO-10
                      </td>
                      <td className="py-3 px-4">Engineering Code Communication</td>
                      <td className="py-3 px-4">
                        Double-blind peer review rubric with mandatory written feedback
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Lab Team Attribution */}
        <section id="lab-team" className="border-t border-slate-200 bg-white py-12">
          <div className="max-w-[1280px] mx-auto px-6">
            <h2 className="font-display text-xl font-bold text-slate-900 mb-5">
              Batch 61[E] Engineering Team
            </h2>
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-sky-50/50 text-slate-700">
                    <th className="py-2.5 px-4 font-semibold">Team Member</th>
                    <th className="py-2.5 px-4 font-semibold">Student ID</th>
                    <th className="py-2.5 px-4 font-semibold">Module Ownership</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {TEAM_MEMBERS.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{m.name}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-indigo-700 font-medium">
                        {m.id}
                      </td>
                      <td className="py-2.5 px-4">{m.focus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-900 text-slate-300 py-6">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <span className="font-semibold text-white">
            SkillForge · Software Engineering Lab (Batch 61[E])
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-slate-400">
              Automated Code Evaluation, AST Plagiarism Detection &amp; Double-Blind Peer Review
            </span>
            <button
              type="button"
              disabled={downloadingZip}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingZip ? 'Preparing ZIP...' : 'Download GitHub ZIP'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

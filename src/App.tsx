import {
  Award,
  BookOpen,
  Code2,
  GitCompare,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminConsolePanel } from './components/AdminConsolePanel.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { InstructorAssignmentsPanel } from './components/InstructorAssignmentsPanel.tsx';
import { InstructorAstMatrixPanel } from './components/InstructorAstMatrixPanel.tsx';
import { InstructorOverviewPanel } from './components/InstructorOverviewPanel.tsx';
import { InstructorRoutingGradebookPanel } from './components/InstructorRoutingGradebookPanel.tsx';
import { StudentGradebookPanel } from './components/StudentGradebookPanel.tsx';
import { StudentPeerReviewPanel } from './components/StudentPeerReviewPanel.tsx';
import { StudentSubmissionLab } from './components/StudentSubmissionLab.tsx';
import { apiFetch } from './lib/api.ts';
import type {
  AssignedPeerReview,
  Assignment,
  Role,
  Submission,
  UserProfile,
} from './types.ts';

type WorkspaceView =
  | 'code-lab'
  | 'peer-reviews'
  | 'my-gradebook'
  | 'instructor-overview'
  | 'ast-matrix'
  | 'gradebook-routing'
  | 'assignments'
  | 'admin-users';

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: typeof Code2;
  iconColor: string;
}

function getNavForRole(role: Role): NavItem[] {
  if (role === 'STUDENT') {
    return [
      { id: 'code-lab', label: 'Code Lab', icon: Code2, iconColor: 'text-sky-400' },
      { id: 'peer-reviews', label: 'Peer Reviews', icon: Users, iconColor: 'text-teal-400' },
      { id: 'my-gradebook', label: 'My Gradebook', icon: Award, iconColor: 'text-amber-400' },
    ];
  }
  if (role === 'INSTRUCTOR') {
    return [
      {
        id: 'instructor-overview',
        label: 'Lab Overview',
        icon: LayoutDashboard,
        iconColor: 'text-indigo-300',
      },
      {
        id: 'ast-matrix',
        label: 'AST Plagiarism Matrix',
        icon: GitCompare,
        iconColor: 'text-violet-400',
      },
      {
        id: 'gradebook-routing',
        label: 'Gradebook & Routing',
        icon: Award,
        iconColor: 'text-amber-400',
      },
      {
        id: 'assignments',
        label: 'Assignments & Suites',
        icon: BookOpen,
        iconColor: 'text-sky-400',
      },
    ];
  }
  return [
    { id: 'admin-users', label: 'Users & Provisioning', icon: Shield, iconColor: 'text-amber-400' },
    {
      id: 'ast-matrix',
      label: 'AST Plagiarism Matrix',
      icon: GitCompare,
      iconColor: 'text-violet-400',
    },
    {
      id: 'gradebook-routing',
      label: 'Gradebook & Routing',
      icon: Award,
      iconColor: 'text-teal-400',
    },
    {
      id: 'assignments',
      label: 'Assignments & Suites',
      icon: BookOpen,
      iconColor: 'text-sky-400',
    },
  ];
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceView>('code-lab');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [mySubmissions, setMySubmissions] = useState<Submission[]>([]);
  const [assignedReviews, setAssignedReviews] = useState<AssignedPeerReview[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const loadWorkspaceData = useCallback(async (authToken: string, role: Role) => {
    setLoadingWorkspace(true);
    try {
      const asgRes = await apiFetch<{ assignments: Assignment[] }>('/api/assignments', {
        token: authToken,
      });
      setAssignments(asgRes.assignments);

      if (role === 'STUDENT') {
        const [subRes, revRes] = await Promise.all([
          apiFetch<{ submissions: Submission[] }>('/api/submissions/mine', { token: authToken }),
          apiFetch<{ reviews: AssignedPeerReview[] }>('/api/reviews/assigned', {
            token: authToken,
          }),
        ]);
        setMySubmissions(subRes.submissions);
        setAssignedReviews(revRes.reviews);
      }
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (token && user) {
      loadWorkspaceData(token, user.role);
    }
  }, [token, user, loadWorkspaceData]);

  function handleAuthenticated(nextToken: string, nextUser: UserProfile) {
    setToken(nextToken);
    setUser(nextUser);
    const defaultNav = getNavForRole(nextUser.role)[0]?.id ?? 'code-lab';
    setActiveView(defaultNav);
  }

  function handleSignOut() {
    setToken(null);
    setUser(null);
    setAssignments([]);
    setMySubmissions([]);
    setAssignedReviews([]);
    setMobileMenuOpen(false);
  }

  if (!token || !user) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  const navItems = getNavForRole(user.role);
  const currentNav = navItems.find((item) => item.id === activeView) ?? navItems[0];
  const pendingReviewCount = assignedReviews.filter((r) => r.status === 'PENDING').length;

  const roleAccentText =
    user.role === 'INSTRUCTOR'
      ? 'text-violet-300'
      : user.role === 'ADMIN'
        ? 'text-amber-300'
        : 'text-sky-300';

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 flex">
      {/* Desktop Indigo-Slate Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-gradient-to-b from-slate-900 via-slate-900 to-indigo-950 text-slate-100 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-800/80">
          <span className="font-display text-lg font-extrabold tracking-tight bg-gradient-to-r from-sky-400 via-indigo-300 to-teal-300 bg-clip-text text-transparent">
            SkillForge
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.iconColor}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'peer-reviews' && pendingReviewCount > 0 && (
                  <span className="font-mono text-xs font-bold text-teal-200 tabular-nums">
                    {pendingReviewCount}
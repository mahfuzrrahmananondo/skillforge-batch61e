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
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-950/30 space-y-3">
          <div>
            <div className="text-sm font-semibold text-white truncate">{user.name}</div>
            <div className="text-xs text-slate-300 mt-0.5 truncate">
              <span className={`font-medium ${roleAccentText}`}>
                {user.role.charAt(0) + user.role.slice(1).toLowerCase()}
              </span>{' '}
              · <span className="font-mono tabular-nums">{user.studentId}</span>
            </div>
            <div className="text-xs text-slate-400 truncate">{user.batch}</div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-gradient-to-b from-slate-900 to-indigo-950 text-slate-100 flex flex-col z-50">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-lg font-extrabold bg-gradient-to-r from-sky-400 to-teal-300 bg-clip-text text-transparent">
                SkillForge
              </span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                        : 'text-slate-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-white' : item.iconColor}`} />
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-3">
              <div className="text-xs text-slate-300">
                <div className="font-semibold text-white">{user.name}</div>
                <div className="font-mono">{user.studentId}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-white/10 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-1 w-full bg-gradient-to-r from-sky-500 via-indigo-600 to-teal-500" />
        <header className="h-15 bg-white/95 backdrop-blur border-b border-slate-200 px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="font-medium text-indigo-700">{user.batch}</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-display font-bold text-slate-900 truncate">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-slate-600">
              {user.name} ·{' '}
              <span className="text-indigo-700">
                {user.role.charAt(0) + user.role.slice(1).toLowerCase()}
              </span>
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1360px] w-full mx-auto">
          {loadingWorkspace ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
              Loading SkillForge workspace...
            </div>
          ) : (
            <>
              {activeView === 'code-lab' && (
                <StudentSubmissionLab
                  token={token}
                  assignments={assignments}
                  mySubmissions={mySubmissions}
                  onSubmissionCreated={(sub) =>
                    setMySubmissions((prev) => [sub, ...prev])
                  }
                />
              )}

              {activeView === 'peer-reviews' && (
                <StudentPeerReviewPanel
                  token={token}
                  reviews={assignedReviews}
                  onReviewSubmitted={(updated) =>
                    setAssignedReviews((prev) =>
                      prev.map((r) => (r.id === updated.id ? updated : r))
                    )
                  }
                />
              )}

              {activeView === 'my-gradebook' && (
                <StudentGradebookPanel token={token} assignments={assignments} />
              )}

              {activeView === 'instructor-overview' && (
                <InstructorOverviewPanel
                  token={token}
                  onNavigateTab={(tab) => setActiveView(tab)}
                />
              )}

              {activeView === 'ast-matrix' && (
                <InstructorAstMatrixPanel token={token} assignments={assignments} />
              )}

              {activeView === 'gradebook-routing' && (
                <InstructorRoutingGradebookPanel token={token} assignments={assignments} />
              )}

              {activeView === 'assignments' && (
                <InstructorAssignmentsPanel
                  token={token}
                  assignments={assignments}
                  onAssignmentCreated={(created) =>
                    setAssignments((prev) => [...prev, created])
                  }
                />
              )}

              {activeView === 'admin-users' && (
                <AdminConsolePanel
                  token={token}
                  onDataReset={() => loadWorkspaceData(token, user.role)}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

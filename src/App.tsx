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
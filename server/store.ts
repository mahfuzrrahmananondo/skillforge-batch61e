import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { computeAstJaccardSimilarity, tokenizeNormalizedAst } from './astEngine.ts';
import { hashPassword } from './auth.ts';
import { generateDoubleBlindPeerRoutes } from './peerRouter.ts';
import type {
  Assignment,
  GradebookEntry,
  Language,
  PeerReview,
  SimilarityPair,
  Submission,
  User,
} from './types.ts';

export interface SkillForgeDatabase {
  users: User[];
  assignments: Assignment[];
  submissions: Submission[];
  similarityPairs: SimilarityPair[];
  peerReviews: PeerReview[];
  adminClaimedHash: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'skillforge-store.json');

function createSeededDatabase(): SkillForgeDatabase {
  const now = new Date().toISOString();
  // Demo accounts have empty passwordHash until claimed/registered, or can sign in via demo-session for Student/Instructor
  const users: User[] = [
    {
      id: 'usr_mahfuzur',
      name: 'Mahfuzur Rahman',
      studentId: '2241081005',
      email: 'mahfuzur@batch61e.edu',
      role: 'STUDENT',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_suchita',
      name: 'Suchita Biswas',
      studentId: '2241081077',
      email: 'suchita@batch61e.edu',
      role: 'STUDENT',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_rahim',
      name: 'Md Rahim Ahmmed',
      studentId: '2241081177',
      email: 'rahim@batch61e.edu',
      role: 'STUDENT',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_sunit',
      name: 'Sunit Mondol',
      studentId: '2241081161',
      email: 'sunit@batch61e.edu',
      role: 'STUDENT',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_fahim',
      name: 'Fahim Isteak',
      studentId: '2241081184',
      email: 'fahim@batch61e.edu',
      role: 'STUDENT',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_nadia',
      name: 'Nadia Tabassum',
      studentId: '2241081192',
      email: 'nadia@batch61e.edu',
      role: 'STUDENT',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_instructor',
      name: 'Dr. Farhana Kabir',
      studentId: 'FAC-CSE-04',
      email: 'fkabir@cse.edu',
      role: 'INSTRUCTOR',
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
    {
      id: 'usr_admin',
      name: 'Lab Systems Office',
      studentId: 'ADM-CSE-01',
      email: 'admin@cse.edu',
      role: 'ADMIN',
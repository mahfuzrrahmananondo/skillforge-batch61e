export type Role = 'STUDENT' | 'INSTRUCTOR' | 'ADMIN';

export type Language = 'python' | 'javascript' | 'c' | 'cpp' | 'java';

export interface User {
  id: string;
  name: string;
  studentId: string;
  email: string;
  role: Role;
  batch: string;
  active: boolean;
  passwordHash: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  studentId: string;
  email: string;
  role: Role;
  batch: string;
  active: boolean;
  createdAt: string;
}

export interface TestCase {
  id: string;
  label: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface Assignment {
  id: string;
  code: string;
  title: string;
  description: string;
  batch: string;
  dueDate: string;
  allowedLanguages: Language[];
  starterCode: Record<Language, string>;
  weights: {
    w1Test: number;
    w2Originality: number;
    w3PeerReview: number;
  };
  plagiarismThreshold: number;
  testCases: TestCase[];
  createdBy: string;
  createdAt: string;
}

export type ExecutionVerdict = 'PASS' | 'FAIL' | 'TLE' | 'COMPILE_ERROR' | 'RUNTIME_ERROR' | 'UNSUPPORTED';

export interface ExecutionCaseResult {
  testCaseId: string;
  label: string;
  isHidden: boolean;
  verdict: ExecutionVerdict;
  durationMs: number;
  inputPreview?: string;
  expectedOutput?: string;
  actualOutput?: string;
  errorMessage?: string;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  anonymizedAlias: string;
  language: Language;
  sourceCode: string;
  functionalScore: number;
  passedCount: number;
  totalCount: number;
  avgRuntimeMs: number;
  executionStatus: 'PASSED' | 'PARTIAL' | 'FAILED' | 'ERROR';
  executionResults: ExecutionCaseResult[];
  normalizedAstTokens: string[];
  submittedAt: string;
}

export interface SimilarityPair {
  id: string;
  assignmentId: string;
  submissionAId: string;
  submissionBId: string;
  studentAId: string;
  studentBId: string;
  similarityPercent: number;
  intersectionCount: number;
  unionCount: number;
  flagged: boolean;
  sharedPatterns: string[];
  analyzedAt: string;
}

export interface PeerRubricScores {
  po2ProblemAnalysis: number; // 0-100
  po3DesignStructure: number; // 0-100
  po10Communication: number; // 0-100
}

export interface PeerReview {
  id: string;
  assignmentId: string;
  submissionId: string;
  targetAlias: string;
  authorId: string;
  reviewerId: string;
  status: 'PENDING' | 'COMPLETED';
  rubric: PeerRubricScores | null;
  averageScore: number | null;
  feedback: string;
  assignedAt: string;
  completedAt: string | null;
}

export interface GradebookEntry {
  studentId: string;
  studentName: string;
  universityId: string;
  submissionId: string | null;
  language: Language | null;
  functionalScore: number;
  maxPlagiarismIndex: number;
  isPlagiarismFlagged: boolean;
  peerReviewAverage: number | null;
  completedReviewsReceived: number;
  compositeGrade: number;
  submittedAt: string | null;
}

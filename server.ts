import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { computeAstJaccardSimilarity, tokenizeNormalizedAst } from './server/astEngine.ts';
import {
  hashPassword,
  requireAuth,
  requireRole,
  sanitizeUser,
  signJwtToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { generateDoubleBlindPeerRoutes } from './server/peerRouter.ts';
import { executeSubmissionAgainstSuite } from './server/runner.ts';
import { store } from './server/store.ts';
import type { Assignment, Language, Role, SimilarityPair, Submission, TestCase } from './server/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const VALID_LANGUAGES: Language[] = ['python', 'javascript', 'c', 'cpp', 'java'];

function isValidLanguage(lang: unknown): lang is Language {
  return typeof lang === 'string' && VALID_LANGUAGES.includes(lang as Language);
}

function sanitizeAssignmentForRole(assignment: Assignment, role: Role) {
  if (role === 'INSTRUCTOR' || role === 'ADMIN') {
    return assignment;
  }
  return {
    ...assignment,
    testCases: assignment.testCases.map((tc) =>
      tc.isHidden
        ? {
            id: tc.id,
            label: tc.label,
            input: '[Hidden test input]',
            expectedOutput: '[Hidden expected output]',
            isHidden: true,
          }
        : tc
    ),
  };
}

function getLatestSubmissionsForAssignment(assignmentId: string): Submission[] {
  const db = store.getSnapshot();
  const latestMap = new Map<string, Submission>();
  for (const sub of db.submissions) {
    if (sub.assignmentId !== assignmentId) continue;
    const prev = latestMap.get(sub.studentId);
    if (!prev || sub.submittedAt > prev.submittedAt) {
      latestMap.set(sub.studentId, sub);
    }
  }
  return Array.from(latestMap.values());
}

function recomputeAssignmentSimilarity(assignment: Assignment): SimilarityPair[] {
  const db = store.getSnapshot();
  const latest = getLatestSubmissionsForAssignment(assignment.id);

  // Remove stale similarity records for this assignment
  db.similarityPairs = db.similarityPairs.filter((p) => p.assignmentId !== assignment.id);

  const now = new Date().toISOString();
  const created: SimilarityPair[] = [];

  for (let i = 0; i < latest.length; i++) {
    for (let j = i + 1; j < latest.length; j++) {
      const a = latest[i];
      const b = latest[j];
      const cmp = computeAstJaccardSimilarity(a.normalizedAstTokens, b.normalizedAstTokens);
      const pair: SimilarityPair = {
        id: `sim_${a.id}_${b.id}`,
        assignmentId: assignment.id,
        submissionAId: a.id,
        submissionBId: b.id,
        studentAId: a.studentId,
        studentBId: b.studentId,
        similarityPercent: cmp.similarityPercent,
        intersectionCount: cmp.intersectionCount,
        unionCount: cmp.unionCount,
        flagged: cmp.similarityPercent > assignment.plagiarismThreshold,
        sharedPatterns: cmp.sharedPatterns,
        analyzedAt: now,
      };
      created.push(pair);
      db.similarityPairs.push(pair);
    }
  }

  store.persist();
  return created;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // ---------------------------------------------------------------------------
  // Authentication & Session Routes
  // ---------------------------------------------------------------------------
  app.get('/api/auth/demo-profiles', (_req, res) => {
    const db = store.getSnapshot();
    const profiles = db.users
      .filter((u) => u.active && (u.role === 'STUDENT' || u.role === 'INSTRUCTOR'))
      .slice(0, 4)
      .map(sanitizeUser);
    res.json({ profiles });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    const db = store.getSnapshot();
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    const claimed = Boolean(db.adminClaimedHash);
    res.json({
      requiresSetup: !envConfigured && !claimed,
      envConfigured,
    });
  });

  app.get('/api/auth/instructor-status', (_req, res) => {
    const requiresInviteCode = Boolean(
      process.env.INSTRUCTOR_INVITE_CODE && process.env.INSTRUCTOR_INVITE_CODE.trim()
    );
    res.json({ requiresInviteCode });
  });

  app.post('/api/auth/demo-session', (req, res) => {
    const { userId } = req.body as { userId?: string };
    if (!userId || typeof userId !== 'string') {
      res.status(400).json({ error: 'userId is required.' });
      return;
    }
    const db = store.getSnapshot();
    const user = db.users.find((u) => u.id === userId && u.active);
    if (!user) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    if (user.role === 'ADMIN') {
      res.status(403).json({ error: 'Admin sign-in requires passcode verification.' });
      return;
    }
    const token = signJwtToken(user);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    const trimmed = passcode.trim();
    const db = store.getSnapshot();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      const a = Buffer.from(trimmed);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else if (db.adminClaimedHash) {
      if (!verifyPassword(trimmed, db.adminClaimedHash)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else {
      // First-run atomic admin passcode claim
      store.setAdminClaimHash(trimmed);
    }

    const adminUser = db.users.find((u) => u.role === 'ADMIN' && u.active);
    if (!adminUser) {
      res.status(404).json({ error: 'No active admin account configured.' });
      return;
    }
    const token = signJwtToken(adminUser);
    res.json({ token, user: sanitizeUser(adminUser) });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, studentId, email, password, batch, role, inviteCode } = req.body as {
      name?: string;
      studentId?: string;
      email?: string;
      password?: string;
      batch?: string;
      role?: string;
      inviteCode?: string;
    };

    if (role === 'ADMIN') {
      res.status(403).json({ error: 'Admin accounts cannot be self-registered.' });
      return;
    }

    if (role !== undefined && role !== 'STUDENT' && role !== 'INSTRUCTOR') {
      res.status(400).json({ error: 'Invalid account role.' });
      return;
    }

    const targetRole: Role = role === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'STUDENT';

    if (targetRole === 'INSTRUCTOR') {
      const envInvite = process.env.INSTRUCTOR_INVITE_CODE?.trim();
      if (envInvite) {
        const supplied = typeof inviteCode === 'string' ? inviteCode.trim() : '';
        const a = Buffer.from(supplied);
        const b = Buffer.from(envInvite);
        if (!supplied || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          res.status(401).json({ error: 'Invalid or missing instructor invite code.' });
          return;
        }
      }
    }

    if (!name?.trim() || !studentId?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({
        error:
          targetRole === 'INSTRUCTOR'
            ? 'Name, faculty ID, valid email, and password (min 6 chars) are required.'
            : 'Name, student ID, valid email, and password (min 6 chars) are required.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const db = store.getSnapshot();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const newUser = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      studentId: studentId.trim(),
      email: normalizedEmail,
      role: targetRole,
      batch: batch?.trim() || 'Batch 61[E]',
      active: true,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    store.persist();

    const token = signJwtToken(newUser);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const db = store.getSnapshot();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail && u.active);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signJwtToken(user);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = store.getSnapshot();
    const user = db.users.find((u) => u.id === req.authUser?.sub && u.active);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  // ---------------------------------------------------------------------------
  // Assignment & Test Suite Routes
  // ---------------------------------------------------------------------------
  app.get('/api/assignments', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = store.getSnapshot();
    const role = req.authUser!.role;
    const assignments = db.assignments.map((a) => sanitizeAssignmentForRole(a, role));
    res.json({ assignments });
  });

  app.post('/api/assignments', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), (req: AuthenticatedRequest, res) => {
    const {
      code,
      title,
      description,
      dueDate,
      allowedLanguages,
      weights,
      plagiarismThreshold,
      testCases,
    } = req.body as {
      code?: string;
      title?: string;
      description?: string;
      dueDate?: string;
      allowedLanguages?: Language[];
      weights?: { w1Test: number; w2Originality: number; w3PeerReview: number };
      plagiarismThreshold?: number;
      testCases?: Array<Omit<TestCase, 'id'>>;
    };

    if (!code?.trim() || !title?.trim() || !description?.trim()) {
      res.status(400).json({ error: 'Assignment code, title, and description are required.' });
      return;
    }

    const langs = (allowedLanguages ?? ['python', 'javascript', 'c', 'cpp', 'java']).filter(isValidLanguage);
    if (langs.length === 0) {
      res.status(400).json({ error: 'At least one supported language is required.' });
      return;
    }

    const validTests = (testCases ?? [])
      .filter((tc) => tc.label?.trim() && typeof tc.input === 'string' && typeof tc.expectedOutput === 'string')
      .map((tc) => ({
        id: `tc_${crypto.randomUUID().slice(0, 8)}`,
        label: tc.label.trim(),
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        isHidden: Boolean(tc.isHidden),
      }));

    if (validTests.length === 0) {
      res.status(400).json({ error: 'At least one test case is required.' });
      return;
    }

    const w1 = Number(weights?.w1Test ?? 0.5);
    const w2 = Number(weights?.w2Originality ?? 0.25);
    const w3 = Number(weights?.w3PeerReview ?? 0.25);
    if (Math.abs(w1 + w2 + w3 - 1) > 0.02 || w1 < 0 || w2 < 0 || w3 < 0) {
      res.status(400).json({ error: 'Composite weights (w1 + w2 + w3) must sum to 1.0.' });
      return;
    }

    const threshold = Math.min(100, Math.max(10, Number(plagiarismThreshold ?? 70)));

    const newAssignment: Assignment = {
      id: `asg_${crypto.randomUUID().slice(0, 8)}`,
      code: code.trim(),
      title: title.trim(),
      description: description.trim(),
      batch: 'Batch 61[E]',
      dueDate: dueDate || '2026-12-28',
      allowedLanguages: langs,
      starterCode: {
        python: '# Write your Python 3 solution reading from stdin\nimport sys\n\n',
        javascript: "const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\n",
        c: '#include <stdio.h>\n\nint main() {\n    return 0;\n}\n',
        cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n',
        java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n    }\n}\n',
      },
      weights: { w1Test: w1, w2Originality: w2, w3PeerReview: w3 },
      plagiarismThreshold: threshold,
      testCases: validTests,
      createdBy: req.authUser!.sub,
      createdAt: new Date().toISOString(),
    };

    const db = store.getSnapshot();
    db.assignments.push(newAssignment);
    store.persist();
    res.status(201).json({ assignment: newAssignment });
  });

  app.put('/api/assignments/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), (req, res) => {
    const db = store.getSnapshot();
    const assignment = db.assignments.find((a) => a.id === req.params.id);
    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    const { plagiarismThreshold, weights, testCases } = req.body as {
      plagiarismThreshold?: number;
      weights?: { w1Test: number; w2Originality: number; w3PeerReview: number };
      testCases?: TestCase[];
    };

    if (typeof plagiarismThreshold === 'number' && plagiarismThreshold >= 10 && plagiarismThreshold <= 100) {
      assignment.plagiarismThreshold = plagiarismThreshold;
    }
    if (weights) {
      const sum = weights.w1Test + weights.w2Originality + weights.w3PeerReview;
      if (Math.abs(sum - 1) <= 0.02 && weights.w1Test >= 0 && weights.w2Originality >= 0 && weights.w3PeerReview >= 0) {
        assignment.weights = weights;
      }
    }
    if (Array.isArray(testCases) && testCases.length > 0) {
      assignment.testCases = testCases.map((tc) => ({
        id: tc.id || `tc_${crypto.randomUUID().slice(0, 8)}`,
        label: tc.label.trim(),
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        isHidden: Boolean(tc.isHidden),
      }));
    }

    recomputeAssignmentSimilarity(assignment);
    store.persist();
    res.json({ assignment });
  });

  // ---------------------------------------------------------------------------
  // Isolated Code Execution Runner & Submission Routes
  // ---------------------------------------------------------------------------
  app.post('/api/submissions/run', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { assignmentId, language, sourceCode } = req.body as {
      assignmentId?: string;
      language?: Language;
      sourceCode?: string;
    };

    if (!assignmentId || !isValidLanguage(language) || typeof sourceCode !== 'string' || !sourceCode.trim()) {
      res.status(400).json({ error: 'assignmentId, valid language, and non-empty sourceCode are required.' });
      return;
    }

    const db = store.getSnapshot();
    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    const publicTests = assignment.testCases.filter((tc) => !tc.isHidden);
    const summary = await executeSubmissionAgainstSuite(
      language,
      sourceCode,
      publicTests.length > 0 ? publicTests : assignment.testCases.slice(0, 1)
    );
    const astTokens = tokenizeNormalizedAst(sourceCode, language);

    res.json({
      dryRun: true,
      summary,
      astTokenCount: astTokens.length,
      astPreview: astTokens.slice(0, 36),
    });
  });

  app.post('/api/submissions', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { assignmentId, language, sourceCode } = req.body as {
      assignmentId?: string;
      language?: Language;
      sourceCode?: string;
    };

    if (!assignmentId || !isValidLanguage(language) || typeof sourceCode !== 'string' || !sourceCode.trim()) {
      res.status(400).json({ error: 'assignmentId, valid language, and non-empty sourceCode are required.' });
      return;
    }

    const db = store.getSnapshot();
    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    if (!assignment.allowedLanguages.includes(language)) {
      res.status(400).json({ error: `Language ${language} is not enabled for this assignment.` });
      return;
    }

    const summary = await executeSubmissionAgainstSuite(language, sourceCode, assignment.testCases);
    const normalizedAstTokens = tokenizeNormalizedAst(sourceCode, language);

    const existingSub = db.submissions.find(
      (s) => s.assignmentId === assignmentId && s.studentId === req.authUser!.sub
    );
    const anonymizedAlias =
      existingSub?.anonymizedAlias ??
      `ANON-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const submission: Submission = {
      id: `sub_${crypto.randomUUID().slice(0, 8)}`,
      assignmentId,
      studentId: req.authUser!.sub,
      anonymizedAlias,
      language,
      sourceCode,
      functionalScore: summary.functionalScore,
      passedCount: summary.passedCount,
      totalCount: summary.totalCount,
      avgRuntimeMs: summary.avgRuntimeMs,
      executionStatus: summary.executionStatus,
      executionResults: summary.results,
      normalizedAstTokens,
      submittedAt: new Date().toISOString(),
    };

    db.submissions.push(submission);
    recomputeAssignmentSimilarity(assignment);
    store.persist();

    res.status(201).json({ submission });
  });

  app.get('/api/submissions/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = store.getSnapshot();
    const mine = db.submissions
      .filter((s) => s.studentId === req.authUser!.sub)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    res.json({ submissions: mine });
  });

  app.get(
    '/api/assignments/:id/submissions',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const db = store.getSnapshot();
      const latest = getLatestSubmissionsForAssignment(String(req.params.id)).map((sub) => {
        const student = db.users.find((u) => u.id === sub.studentId);
        return {
          ...sub,
          studentName: student?.name ?? 'Unknown Student',
          universityId: student?.studentId ?? '-',
        };
      });
      res.json({ submissions: latest });
    }
  );

  // ---------------------------------------------------------------------------
  // AST Structural Plagiarism Detection Matrix Routes
  // ---------------------------------------------------------------------------
  app.post(
    '/api/assignments/:id/analyze-plagiarism',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const db = store.getSnapshot();
      const assignment = db.assignments.find((a) => a.id === req.params.id);
      if (!assignment) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }
      const pairs = recomputeAssignmentSimilarity(assignment);
      res.json({
        analyzedPairs: pairs.length,
        flaggedCount: pairs.filter((p) => p.flagged).length,
        threshold: assignment.plagiarismThreshold,
      });
    }
  );

  app.get(
    '/api/assignments/:id/plagiarism',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const db = store.getSnapshot();
      const assignmentId = String(req.params.id);
      const assignment = db.assignments.find((a) => a.id === assignmentId);
      if (!assignment) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }

      const latestSubs = getLatestSubmissionsForAssignment(assignmentId).map((sub) => {
        const user = db.users.find((u) => u.id === sub.studentId);
        return {
          id: sub.id,
          studentId: sub.studentId,
          studentName: user?.name ?? 'Unknown',
          universityId: user?.studentId ?? '-',
          anonymizedAlias: sub.anonymizedAlias,
          language: sub.language,
          sourceCode: sub.sourceCode,
          normalizedAstTokens: sub.normalizedAstTokens,
          functionalScore: sub.functionalScore,
        };
      });

      const pairs = db.similarityPairs
        .filter((p) => p.assignmentId === assignmentId)
        .sort((a, b) => b.similarityPercent - a.similarityPercent);

      res.json({
        threshold: assignment.plagiarismThreshold,
        submissions: latestSubs,
        pairs,
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Double-Blind Peer Review Routing & Rubric Submission Routes
  // ---------------------------------------------------------------------------
  app.post(
    '/api/assignments/:id/route-reviews',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const db = store.getSnapshot();
      const assignmentId = String(req.params.id);
      const assignment = db.assignments.find((a) => a.id === assignmentId);
      if (!assignment) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }

      const latestSubs = getLatestSubmissionsForAssignment(assignmentId);
      if (latestSubs.length < 2) {
        res.status(400).json({
          error: 'At least 2 student submissions are required to run double-blind routing.',
        });
        return;
      }

      // Preserve already-completed reviews if re-routing? Cleanly reset pending reviews and regenerate full derangement if none completed, or replace assignment routes cleanly
      db.peerReviews = db.peerReviews.filter((pr) => pr.assignmentId !== assignmentId);
      const generated = generateDoubleBlindPeerRoutes(assignmentId, latestSubs);
      db.peerReviews.push(...generated);
      store.persist();

      res.json({
        routedCount: generated.length,
        participatingAuthors: latestSubs.length,
        peersPerSubmission: latestSubs.length >= 3 ? 2 : 1,
      });
    }
  );

  app.get(
    '/api/assignments/:id/reviews/overview',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const db = store.getSnapshot();
      const assignmentId = String(req.params.id);
      const reviews = db.peerReviews
        .filter((pr) => pr.assignmentId === assignmentId)
        .map((pr) => {
          const reviewer = db.users.find((u) => u.id === pr.reviewerId);
          const author = db.users.find((u) => u.id === pr.authorId);
          return {
            ...pr,
            reviewerName: reviewer?.name ?? 'Unknown',
            reviewerUniversityId: reviewer?.studentId ?? '-',
            authorName: author?.name ?? 'Unknown',
            authorUniversityId: author?.studentId ?? '-',
          };
        });
      res.json({ reviews });
    }
  );

  app.get('/api/reviews/assigned', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = store.getSnapshot();
    const myId = req.authUser!.sub;

    const assigned = db.peerReviews
      .filter((pr) => pr.reviewerId === myId)
      .map((pr) => {
        const sub = db.submissions.find((s) => s.id === pr.submissionId);
        const assignment = db.assignments.find((a) => a.id === pr.assignmentId);
        // CRITICAL DOUBLE-BLIND ISOLATION: never return authorId, studentName, or studentId!
        return {
          id: pr.id,
          assignmentId: pr.assignmentId,
          assignmentCode: assignment?.code ?? '',
          assignmentTitle: assignment?.title ?? '',
          submissionId: pr.submissionId,
          targetAlias: pr.targetAlias,
          status: pr.status,
          rubric: pr.rubric,
          averageScore: pr.averageScore,
          feedback: pr.feedback,
          assignedAt: pr.assignedAt,
          completedAt: pr.completedAt,
          language: sub?.language ?? 'python',
          sourceCode: sub?.sourceCode ?? '',
          functionalScore: sub?.functionalScore ?? 0,
          passedCount: sub?.passedCount ?? 0,
          totalCount: sub?.totalCount ?? 0,
          avgRuntimeMs: sub?.avgRuntimeMs ?? 0,
        };
      });

    res.json({ reviews: assigned });
  });

  app.post('/api/reviews/:reviewId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const { po2ProblemAnalysis, po3DesignStructure, po10Communication, feedback } = req.body as {
      po2ProblemAnalysis?: number;
      po3DesignStructure?: number;
      po10Communication?: number;
      feedback?: string;
    };

    const db = store.getSnapshot();
    const review = db.peerReviews.find((pr) => pr.id === req.params.reviewId);
    if (!review) {
      res.status(404).json({ error: 'Peer review task not found.' });
      return;
    }
    if (review.reviewerId !== req.authUser!.sub) {
      res.status(403).json({ error: 'You are not assigned to this peer review.' });
      return;
    }

    const s1 = Number(po2ProblemAnalysis);
    const s2 = Number(po3DesignStructure);
    const s3 = Number(po10Communication);
    if (
      [s1, s2, s3].some((v) => Number.isNaN(v) || v < 0 || v > 100) ||
      !feedback ||
      feedback.trim().length < 20
    ) {
      res.status(400).json({
        error: 'All three OBE rubric scores (0–100) and constructive feedback (min 20 characters) are required.',
      });
      return;
    }

    const avg = Math.round(((s1 + s2 + s3) / 3) * 10) / 10;
    review.rubric = {
      po2ProblemAnalysis: s1,
      po3DesignStructure: s2,
      po10Communication: s3,
    };
    review.averageScore = avg;
    review.feedback = feedback.trim();
    review.status = 'COMPLETED';
    review.completedAt = new Date().toISOString();
    store.persist();

    res.json({
      review: {
        id: review.id,
        status: review.status,
        rubric: review.rubric,
        averageScore: review.averageScore,
        feedback: review.feedback,
        completedAt: review.completedAt,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Composite Gradebook & Feedback Routes
  // ---------------------------------------------------------------------------
  app.get('/api/assignments/:id/gradebook', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = store.getSnapshot();
    const assignmentId = String(req.params.id);
    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    const allEntries = store.computeGradebookForAssignment(assignmentId);
    const role = req.authUser!.role;

    if (role === 'INSTRUCTOR' || role === 'ADMIN') {
      res.json({
        assignment: {
          id: assignment.id,
          code: assignment.code,
          title: assignment.title,
          weights: assignment.weights,
          plagiarismThreshold: assignment.plagiarismThreshold,
        },
        entries: allEntries,
      });
      return;
    }

    // Student only sees their own gradebook entry + anonymized peer feedback received
    const myEntry = allEntries.find((e) => e.studentId === req.authUser!.sub) ?? null;
    const receivedFeedback = db.peerReviews
      .filter(
        (pr) =>
          pr.assignmentId === assignmentId &&
          pr.authorId === req.authUser!.sub &&
          pr.status === 'COMPLETED'
      )
      .map((pr, index) => ({
        id: pr.id,
        reviewerLabel: `Anonymous Peer Reviewer #${index + 1}`,
        rubric: pr.rubric,
        averageScore: pr.averageScore,
        feedback: pr.feedback,
        completedAt: pr.completedAt,
      }));

    res.json({
      assignment: {
        id: assignment.id,
        code: assignment.code,
        title: assignment.title,
        weights: assignment.weights,
        plagiarismThreshold: assignment.plagiarismThreshold,
      },
      myEntry,
      receivedFeedback,
    });
  });

  app.get(
    '/api/assignments/:id/gradebook/export',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const db = store.getSnapshot();
      const assignmentId = String(req.params.id);
      const assignment = db.assignments.find((a) => a.id === assignmentId);
      if (!assignment) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }

      const entries = store.computeGradebookForAssignment(assignmentId);
      const escapeCsv = (val: string | number | null) => {
        const str = val === null ? '' : String(val);
        if (/[,"\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
        return str;
      };

      const header = [
        'Student ID',
        'Student Name',
        'Language',
        'Functional Test Score (%)',
        'Max AST Similarity (%)',
        'Plagiarism Flagged',
        'Peer Review Avg',
        'Reviews Received',
        'Composite Final Grade',
      ].join(',');

      const rows = entries.map((e) =>
        [
          escapeCsv(e.universityId),
          escapeCsv(e.studentName),
          escapeCsv(e.language ?? 'Not Submitted'),
          escapeCsv(e.functionalScore),
          escapeCsv(e.maxPlagiarismIndex),
          escapeCsv(e.isPlagiarismFlagged ? 'FLAGGED (>70%)' : 'CLEAN'),
          escapeCsv(e.peerReviewAverage ?? 'Pending'),
          escapeCsv(e.completedReviewsReceived),
          escapeCsv(e.compositeGrade),
        ].join(',')
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${assignment.code}_gradebook.csv"`);
      res.send([header, ...rows].join('\n'));
    }
  );

  // ---------------------------------------------------------------------------
  // Instructor Console & Student Roster Management Routes
  // ---------------------------------------------------------------------------
  app.get(
    '/api/instructor/overview',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (_req, res) => {
      const db = store.getSnapshot();
      const studentUsers = db.users.filter((u) => u.role === 'STUDENT');

      const students = studentUsers.map((u) => {
        const subs = db.submissions.filter((s) => s.studentId === u.id);
        const avgFunctionalScore =
          subs.length > 0
            ? Math.round(
                (subs.reduce((acc, s) => acc + s.functionalScore, 0) / subs.length) * 10
              ) / 10
            : null;
        const flaggedCount = db.similarityPairs.filter(
          (p) => p.flagged && (p.studentAId === u.id || p.studentBId === u.id)
        ).length;

        return {
          ...sanitizeUser(u),
          submissionCount: subs.length,
          avgFunctionalScore,
          flaggedCount,
        };
      });

      const recentSubmissions = [...db.submissions]
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
        .slice(0, 10)
        .map((sub) => {
          const author = db.users.find((u) => u.id === sub.studentId);
          const asg = db.assignments.find((a) => a.id === sub.assignmentId);
          return {
            ...sub,
            studentName: author?.name ?? 'Unknown Student',
            universityId: author?.studentId ?? '-',
            assignmentCode: asg?.code ?? '',
            assignmentTitle: asg?.title ?? '',
          };
        });

      res.json({
        stats: {
          enrolledStudents: studentUsers.length,
          totalAssignments: db.assignments.length,
          totalSubmissions: db.submissions.length,
          flaggedPairs: db.similarityPairs.filter((p) => p.flagged).length,
          completedReviews: db.peerReviews.filter((pr) => pr.status === 'COMPLETED').length,
          totalReviews: db.peerReviews.length,
        },
        students,
        recentSubmissions,
      });
    }
  );

  app.post(
    '/api/instructor/students',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const { name, studentId, email, batch, password } = req.body as {
        name?: string;
        studentId?: string;
        email?: string;
        batch?: string;
        password?: string;
      };

      if (!name?.trim() || !studentId?.trim() || !email?.trim()) {
        res.status(400).json({ error: 'Student name, university ID, and email are required.' });
        return;
      }

      const db = store.getSnapshot();
      const normalizedEmail = email.trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }

      const newStudent = {
        id: `usr_${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        studentId: studentId.trim(),
        email: normalizedEmail,
        role: 'STUDENT' as Role,
        batch: batch?.trim() || 'Batch 61[E]',
        active: true,
        passwordHash: password && password.length >= 6 ? hashPassword(password) : '',
        createdAt: new Date().toISOString(),
      };

      db.users.push(newStudent);
      store.persist();
      res.status(201).json({
        student: {
          ...sanitizeUser(newStudent),
          submissionCount: 0,
          avgFunctionalScore: null,
          flaggedCount: 0,
        },
      });
    }
  );

  app.patch(
    '/api/instructor/students/:id',
    requireAuth,
    requireRole('INSTRUCTOR', 'ADMIN'),
    (req, res) => {
      const { active } = req.body as { active?: boolean };
      const db = store.getSnapshot();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      if (target.role !== 'STUDENT') {
        res.status(403).json({ error: 'Instructors can only manage Student accounts.' });
        return;
      }
      if (typeof active === 'boolean') {
        target.active = active;
      }
      store.persist();
      res.json({ student: sanitizeUser(target) });
    }
  );

  // ---------------------------------------------------------------------------
  // Admin User Provisioning & System Policy Routes
  // ---------------------------------------------------------------------------
  app.get('/api/admin/users', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = store.getSnapshot();
    res.json({
      users: db.users.map(sanitizeUser),
      stats: {
        totalUsers: db.users.length,
        totalAssignments: db.assignments.length,
        totalSubmissions: db.submissions.length,
        flaggedPairs: db.similarityPairs.filter((p) => p.flagged).length,
        completedReviews: db.peerReviews.filter((pr) => pr.status === 'COMPLETED').length,
        totalReviews: db.peerReviews.length,
      },
    });
  });

  app.post('/api/admin/users', requireAuth, requireRole('ADMIN'), (req, res) => {
    const { name, studentId, email, role, batch, password } = req.body as {
      name?: string;
      studentId?: string;
      email?: string;
      role?: Role;
      batch?: string;
      password?: string;
    };

    if (!name?.trim() || !studentId?.trim() || !email?.trim() || !['STUDENT', 'INSTRUCTOR', 'ADMIN'].includes(role ?? '')) {
      res.status(400).json({ error: 'Name, ID, email, and valid role are required.' });
      return;
    }

    const db = store.getSnapshot();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'Email already provisioned.' });
      return;
    }

    const newUser = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      studentId: studentId.trim(),
      email: normalizedEmail,
      role: role as Role,
      batch: batch?.trim() || 'Batch 61[E]',
      active: true,
      passwordHash: password && password.length >= 6 ? hashPassword(password) : '',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    store.persist();
    res.status(201).json({ user: sanitizeUser(newUser) });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const { active, role } = req.body as { active?: boolean; role?: Role };
    const db = store.getSnapshot();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (typeof active === 'boolean') user.active = active;
    if (role && ['STUDENT', 'INSTRUCTOR', 'ADMIN'].includes(role)) user.role = role;
    store.persist();
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/admin/reset-demo', requireAuth, requireRole('ADMIN'), (_req, res) => {
    store.resetDemo();
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Project Archive Download Route (Dynamic In-Memory ZIP)
  // ---------------------------------------------------------------------------
  const ARCHIVE_EXCLUDED_DIRS = new Set([
    'node_modules',
    'dist',
    'build',
    'data',
    '.git',
    '.aistudio',
    'coverage',
  ]);

  async function buildProjectArchiveBuffer(): Promise<Buffer> {
    const zip = new JSZip();
    const rootDir = process.cwd();

    const walk = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');

        if (entry.isDirectory()) {
          if (
            ARCHIVE_EXCLUDED_DIRS.has(entry.name) ||
            relPath.startsWith('public/assets/aistudio')
          ) {
            continue;
          }
          walk(fullPath);
          continue;
        }

        if (entry.name.endsWith('.zip')) continue;
        if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;

        zip.file(relPath, fs.readFileSync(fullPath));
      }
    };

    walk(rootDir);
    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }

  const sendArchive = async (_req: express.Request, res: express.Response) => {
    try {
      const zipBuffer = await buildProjectArchiveBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="skillforge-github-ready.zip"');
      res.setHeader('Content-Length', String(zipBuffer.byteLength));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to build project archive.',
      });
    }
  };

  app.get('/skillforge-github-ready.zip', sendArchive);
  app.get('/api/project-archive', sendArchive);

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware / Production Static Assets
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillForge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SkillForge server:', err);
  process.exit(1);
});

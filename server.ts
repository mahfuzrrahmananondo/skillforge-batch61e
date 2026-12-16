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
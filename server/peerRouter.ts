import crypto from 'node:crypto';
import type { PeerReview, Submission } from './types.ts';

/**
 * Generates double-blind peer review assignments:
 * - Strips author identity via anonymizedAlias.
 * - Assigns each participating student exactly 2 peer submissions (when N >= 3).
 * - Guarantees zero self-reviews (reviewer != author).
 * - Guarantees zero reciprocal 2-cycles (A -> B and B -> A) when N >= 4 via cyclic shifts +1 and +2
 *   on a shuffled ring of unique authors.
 */
export function generateDoubleBlindPeerRoutes(
  assignmentId: string,
  submissions: Submission[]
): PeerReview[] {
  // Keep latest submission per unique student
  const latestByStudent = new Map<string, Submission>();
  for (const sub of submissions) {
    const existing = latestByStudent.get(sub.studentId);
    if (!existing || sub.submittedAt > existing.submittedAt) {
      latestByStudent.set(sub.studentId, sub);
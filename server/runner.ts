import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ExecutionCaseResult, ExecutionVerdict, Language, TestCase } from './types.ts';

const EXECUTION_TIMEOUT_MS = 2000;
const JAVA_EXECUTION_TIMEOUT_MS = 4000;
const COMPILE_TIMEOUT_MS = 8000;
const MAX_OUTPUT_BYTES = 16 * 1024;

interface ProcessOutput {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  durationMs: number;
  spawnErrorCode?: string;
}

function runSubprocess(
  command: string,
  args: string[],
  cwd: string,
  stdinData: string,
  timeoutMs: number
): Promise<ProcessOutput> {
  return new Promise((resolve) => {
    const start = performance.now();
    let stdout = '';
    let stderr = '';
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;
    let settled = false;

    const mergedPath = Array.from(
      new Set(
        `${process.env.PATH ?? ''}:/usr/local/bin:/usr/bin:/bin`
          .split(':')
          .filter(Boolean)
      )
    ).join(':');

    const child = spawn(command, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        PATH: mergedPath,
        LANG: 'C.UTF-8',
        LC_ALL: 'C.UTF-8',
        PYTHONIOENCODING: 'utf-8',
      },
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdin.on('error', () => {
      // Ignore EPIPE / stream destroyed when child exits before consuming stdin
    });

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdoutTruncated) return;
      stdout += chunk.toString('utf8');
      if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) {
        stdout = Buffer.from(stdout, 'utf8').subarray(0, MAX_OUTPUT_BYTES).toString('utf8') + '\n[stdout truncated]';
        stdoutTruncated = true;
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrTruncated) return;
      stderr += chunk.toString('utf8');
      if (Buffer.byteLength(stderr, 'utf8') > MAX_OUTPUT_BYTES) {
        stderr = Buffer.from(stderr, 'utf8').subarray(0, MAX_OUTPUT_BYTES).toString('utf8') + '\n[stderr truncated]';
        stderrTruncated = true;
      }
    });

    child.on('error', (err: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: 1,
        signal: null,
        stdout,
        stderr: err.message,
        timedOut: false,
        durationMs: Math.round(performance.now() - start),
        spawnErrorCode: err.code,
      });
    });

    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code,
        signal,
        stdout,
        stderr,
        timedOut,
        durationMs: Math.round(performance.now() - start),
      });
    });

    try {
      child.stdin.write(stdinData);
      child.stdin.end();
    } catch {
      // Ignore broken pipe if process exited immediately
    }
  });
}

function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

function stripCStyleComments(sourceCode: string): string {
  return sourceCode
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ');
}

function detectJavaTarget(sourceCode: string): { packageName: string | null; className: string } {
  const withoutComments = stripCStyleComments(sourceCode);
  const pkgMatch = withoutComments.match(/^\s*package\s+([A-Za-z_][A-Za-z0-9_.]*)\s*;/m);
  const packageName = pkgMatch?.[1] ?? null;

  const publicMatch = withoutComments.match(
    /\bpublic\s+(?:(?:final|abstract|strictfp)\s+)*class\s+([A-Za-z_][A-Za-z0-9_]*)/
  );
  if (publicMatch?.[1]) {
    return { packageName, className: publicMatch[1] };
  }

  // If multiple non-public classes exist, pick the last class declared before main()
  const mainIndex = withoutComments.search(/\bstatic\s+void\s+main\s*\(/);
  const classMatches = Array.from(
    withoutComments.matchAll(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)/g)
  );
  if (classMatches.length > 0) {
    if (mainIndex !== -1) {
      let chosen: string | null = null;
      for (const m of classMatches) {
        if ((m.index ?? 0) < mainIndex) {
          chosen = m[1];
        }
      }
      if (chosen) return { packageName, className: chosen };
    }
    return { packageName, className: classMatches[0][1] };
  }

  return { packageName, className: 'Main' };
}

function isJavaScriptEsm(sourceCode: string): boolean {
  const withoutComments = stripCStyleComments(sourceCode);
  return (
    /^\s*(import\s+[\w*{'"\s,]+\s+from\s+|import\s+['"]|export\s+(?:default|const|let|var|function|async\s+function|class|\{|\*))/m.test(
      withoutComments
    ) || /\bimport\.meta\b/.test(withoutComments)
  );
}

export interface ExecutionSummary {
  results: ExecutionCaseResult[];
  functionalScore: number;
  passedCount: number;
  totalCount: number;
  avgRuntimeMs: number;
  executionStatus: 'PASSED' | 'PARTIAL' | 'FAILED' | 'ERROR';
}

interface WandboxResponse {
  status?: string;
  signal?: string;
  compiler_error?: string;
  compiler_message?: string;
  program_output?: string;
  program_error?: string;
  program_message?: string;
}

const WANDBOX_ENDPOINT = 'https://wandbox.org/api/compile.json';
const WANDBOX_TIMEOUT_MS = 18000;

function mapExitStatusSignal(statusNum: number): string | null {
  if (statusNum === 139) return 'SIGSEGV (Segmentation fault)';
  if (statusNum === 136) return 'SIGFPE (Floating point exception)';
  if (statusNum === 134) return 'SIGABRT (Aborted)';
  if (statusNum === 137) return 'SIGKILL';
  return null;
}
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

const JUDGE0_BATCH_URL = 'https://ce.judge0.com/submissions/batch?base64_encoded=true';
const JUDGE0_TIMEOUT_MS = 20000;

const JUDGE0_LANGUAGE_IDS: Record<Language, number> = {
  python: 109,     // Python 3.13.2
  javascript: 102, // Node.js 22.08.0
  c: 103,          // C (GCC 14.1.0)
  cpp: 105,        // C++ (GCC 14.1.0)
  java: 91,        // Java (JDK 17.0.6)
};

interface Judge0SubmissionResult {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  status?: { id: number; description?: string };
}

function toBase64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

function fromBase64(b64: string | null | undefined): string {
  if (!b64) return '';
  return Buffer.from(b64, 'base64').toString('utf8');
}

function prepareJavaForJudge0(sourceCode: string): string {
  const { className } = detectJavaTarget(sourceCode);
  let prepared = sourceCode.replace(/^\s*package\s+[A-Za-z_][A-Za-z0-9_.]*\s*;/m, '');
  if (className !== 'Main') {
    prepared = prepared.replace(new RegExp(`\\bclass\\s+${className}\\b`), 'class Main');
  }
  return prepared;
}

async function executeViaJudge0Batch(
  language: Language,
  sourceCode: string,
  testCases: TestCase[]
): Promise<ExecutionSummary> {
  const languageId = JUDGE0_LANGUAGE_IDS[language];
  const preparedSource = language === 'java' ? prepareJavaForJudge0(sourceCode) : sourceCode;
  const compilerOptions =
    language === 'c' ? '-O2 -std=c11 -lm' : language === 'cpp' ? '-O2 -std=c++17' : undefined;

  const submissionsPayload = testCases.map((tc) => ({
    language_id: languageId,
    source_code: toBase64(preparedSource),
    stdin: toBase64(tc.input),
    ...(compilerOptions ? { compiler_options: compilerOptions } : {}),
  }));

  const createRes = await fetch(JUDGE0_BATCH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ submissions: submissionsPayload }),
    signal: AbortSignal.timeout(JUDGE0_TIMEOUT_MS),
  });

  if (!createRes.ok) {
    throw new Error(`Judge0 batch create returned HTTP ${createRes.status}`);
  }

  const tokenList = (await createRes.json()) as Array<{ token?: string }>;
  const tokens = tokenList.map((t) => t.token).filter((t): t is string => Boolean(t));
  if (tokens.length !== testCases.length) {
    throw new Error('Judge0 batch did not return expected tokens.');
  }

  const pollUrl = `${JUDGE0_BATCH_URL}&tokens=${encodeURIComponent(tokens.join(','))}&fields=token,stdout,stderr,compile_output,message,status,time`;
  const startedAt = Date.now();
  let completed: Judge0SubmissionResult[] | null = null;

  while (Date.now() - startedAt < JUDGE0_TIMEOUT_MS) {
    await new Promise((r) => setTimeout(r, 650));
    const pollRes = await fetch(pollUrl, {
      signal: AbortSignal.timeout(JUDGE0_TIMEOUT_MS),
    });
    if (!pollRes.ok) {
      throw new Error(`Judge0 poll returned HTTP ${pollRes.status}`);
    }
    const pollData = (await pollRes.json()) as { submissions?: Judge0SubmissionResult[] };
    const list = pollData.submissions ?? [];
    if (list.length === testCases.length && list.every((s) => (s.status?.id ?? 0) >= 3)) {
      completed = list;
      break;
    }
  }

  if (!completed) {
    throw new Error('Judge0 execution polling timed out.');
  }

  const results: ExecutionCaseResult[] = [];
  let passedCount = 0;
  let totalRuntime = 0;

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const item = completed[i];
    const statusId = item.status?.id ?? 13;
    const durationMs = Math.max(1, Math.round(Number.parseFloat(item.time ?? '0.01') * 1000) || 1);
    totalRuntime += durationMs;

    const stdout = fromBase64(item.stdout);
    const stderr = fromBase64(item.stderr);
    const compileOutput = fromBase64(item.compile_output);
    const sysMsg = fromBase64(item.message);
    const actual = normalizeOutput(stdout);
    const expected = normalizeOutput(tc.expectedOutput);

    let verdict: ExecutionVerdict = 'FAIL';
    let errorMessage: string | undefined;

    if (statusId === 6) {
      verdict = 'COMPILE_ERROR';
      errorMessage = compileOutput.trim() || item.status?.description || 'Compilation failed.';
    } else if (statusId === 5) {
      verdict = 'TLE';
      errorMessage = 'Time limit exceeded in sandbox';
    } else if (statusId >= 7) {
      verdict = 'RUNTIME_ERROR';
      errorMessage =
        stderr.trim() || sysMsg.trim() || item.status?.description || 'Runtime error in sandbox';
    } else if (actual === expected) {
      verdict = 'PASS';
      passedCount++;
    } else {
      verdict = 'FAIL';
    }

    results.push({
      testCaseId: tc.id,
      label: tc.label,
      isHidden: tc.isHidden,
      verdict,
      durationMs,
      inputPreview: tc.isHidden ? undefined : tc.input,
      expectedOutput: tc.isHidden ? undefined : expected,
      actualOutput: tc.isHidden ? undefined : actual,
      errorMessage: tc.isHidden && verdict === 'FAIL' ? 'Hidden test case mismatch' : errorMessage,
    });
  }

  const totalCount = testCases.length;
  const functionalScore = Math.round((passedCount / totalCount) * 1000) / 10;
  const avgRuntimeMs = Math.round(totalRuntime / totalCount);

  let executionStatus: 'PASSED' | 'PARTIAL' | 'FAILED' | 'ERROR' = 'FAILED';
  if (passedCount === totalCount) executionStatus = 'PASSED';
  else if (passedCount > 0) executionStatus = 'PARTIAL';
  else if (
    results.some(
      (r) => r.verdict === 'COMPILE_ERROR' || r.verdict === 'RUNTIME_ERROR' || r.verdict === 'TLE'
    )
  ) {
    executionStatus = 'ERROR';
  }

  return {
    results,
    functionalScore,
    passedCount,
    totalCount,
    avgRuntimeMs,
    executionStatus,
  };
}

async function runWandboxCase(
  language: Language,
  sourceCode: string,
  stdinData: string
): Promise<{
  durationMs: number;
  compileError?: string;
  timedOut: boolean;
  runtimeError?: string;
  stdout: string;
}> {
  const start = performance.now();
  let payload: Record<string, unknown>;

  if (language === 'python') {
    payload = {
      code: sourceCode,
      compiler: 'cpython-3.14.10',
      stdin: stdinData,
    };
  } else if (language === 'c') {
    payload = {
      code: sourceCode,
      compiler: 'gcc-13.2.0-c',
      'compiler-option-raw': '-O2\n-std=c11\n-lm',
      stdin: stdinData,
    };
  } else if (language === 'cpp') {
    payload = {
      code: sourceCode,
      compiler: 'gcc-13.2.0',
      'compiler-option-raw': '-O2\n-std=c++17',
      stdin: stdinData,
    };
  } else if (language === 'java') {
    const { className } = detectJavaTarget(sourceCode);
    const sanitizedJava = sourceCode.replace(/^\s*package\s+[A-Za-z_][A-Za-z0-9_.]*\s*;/m, '');
    const fileName = `${className}.java`;
    payload = {
      code: '',
      codes: [{ file: fileName, code: sanitizedJava }],
      compiler: 'openjdk-jdk-22+36',
      'compiler-option-raw': fileName,
      stdin: stdinData,
    };
  } else {
    payload = {
      code: sourceCode,
      compiler: 'nodejs-20.17.0',
      stdin: stdinData,
    };
  }

  let res: Response | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(WANDBOX_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(WANDBOX_TIMEOUT_MS),
    });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
  }

  const durationMs = Math.round(performance.now() - start);
  if (!res || !res.ok) {
    throw new Error(`Remote compiler service returned HTTP ${res?.status ?? 'error'}.`);
  }

  const data = (await res.json()) as WandboxResponse;
  const compilerError = (data.compiler_error ?? '').trim();
  const statusStr = data.status ?? '0';
  const statusNum = Number.parseInt(statusStr, 10);
  const signal = (data.signal ?? '').trim();

  if (compilerError && statusStr !== '0' && !data.program_output && !data.program_error) {
    return {
      durationMs,
      compileError: compilerError,
      timedOut: false,
      stdout: '',
    };
  }

  if (signal === 'SIGXCPU' || signal === 'SIGKILL' || statusNum === 137) {
    return {
      durationMs,
      timedOut: true,
      stdout: data.program_output ?? '',
    };
  }

  if (signal) {
    return {
      durationMs,
      timedOut: false,
      runtimeError: (data.program_error ?? '').trim() || `Terminated by signal ${signal}`,
      stdout: data.program_output ?? '',
    };
  }

  if (statusStr !== '0') {
    const mapped = Number.isNaN(statusNum) ? null : mapExitStatusSignal(statusNum);
    return {
      durationMs,
      timedOut: false,
      runtimeError:
        (data.program_error ?? '').trim() ||
        (mapped ? `Terminated by signal ${mapped}` : `Exited with status ${statusStr}`),
      stdout: data.program_output ?? '',
    };
  }

  return {
    durationMs,
    timedOut: false,
    stdout: data.program_output ?? '',
  };
}

export async function executeViaRemoteSandbox(
  language: Language,
  sourceCode: string,
  testCases: TestCase[]
): Promise<ExecutionSummary> {
  try {
    return await executeViaJudge0Batch(language, sourceCode, testCases);
  } catch {
    // Fallback to Wandbox sequential if Judge0 CE is unreachable
  }

  try {
    const first = await runWandboxCase(language, sourceCode, testCases[0].input);
    if (first.compileError) {
      const results: ExecutionCaseResult[] = testCases.map((tc) => ({
        testCaseId: tc.id,
        label: tc.label,
        isHidden: tc.isHidden,
        verdict: 'COMPILE_ERROR',
        durationMs: first.durationMs,
        errorMessage: first.compileError,
      }));
      return {
        results,
        functionalScore: 0,
        passedCount: 0,
        totalCount: testCases.length,
        avgRuntimeMs: first.durationMs,
        executionStatus: 'ERROR',
      };
    }

    const caseOutcomes: Array<{
      tc: TestCase;
      out: Awaited<ReturnType<typeof runWandboxCase>>;
    }> = [{ tc: testCases[0], out: first }];

    // Run sequentially with a short pause to avoid rate limiting
    for (let i = 1; i < testCases.length; i++) {
      await new Promise((r) => setTimeout(r, 300));
      const out = await runWandboxCase(language, sourceCode, testCases[i].input);
      caseOutcomes.push({ tc: testCases[i], out });
    }

    const results: ExecutionCaseResult[] = [];
    let passedCount = 0;
    let totalRuntime = 0;

    for (const { tc, out } of caseOutcomes) {
      totalRuntime += out.durationMs;
      const actual = normalizeOutput(out.stdout);
      const expected = normalizeOutput(tc.expectedOutput);

      let verdict: ExecutionVerdict = 'FAIL';
      let errorMessage: string | undefined;

      if (out.timedOut) {
        verdict = 'TLE';
        errorMessage = 'Time limit exceeded in sandbox';
      } else if (out.runtimeError) {
        verdict = 'RUNTIME_ERROR';
        errorMessage = out.runtimeError;
      } else if (actual === expected) {
        verdict = 'PASS';
        passedCount++;
      } else {
        verdict = 'FAIL';
      }

      results.push({
        testCaseId: tc.id,
        label: tc.label,
        isHidden: tc.isHidden,
        verdict,
        durationMs: out.durationMs,
        inputPreview: tc.isHidden ? undefined : tc.input,
        expectedOutput: tc.isHidden ? undefined : expected,
        actualOutput: tc.isHidden ? undefined : actual,
        errorMessage: tc.isHidden && verdict === 'FAIL' ? 'Hidden test case mismatch' : errorMessage,
      });
    }

    const totalCount = testCases.length;
    const functionalScore = Math.round((passedCount / totalCount) * 1000) / 10;
    const avgRuntimeMs = Math.round(totalRuntime / totalCount);

    let executionStatus: 'PASSED' | 'PARTIAL' | 'FAILED' | 'ERROR' = 'FAILED';
    if (passedCount === totalCount) executionStatus = 'PASSED';
    else if (passedCount > 0) executionStatus = 'PARTIAL';
    else if (results.some((r) => r.verdict === 'RUNTIME_ERROR' || r.verdict === 'TLE')) {
      executionStatus = 'ERROR';
    }

    return {
      results,
      functionalScore,
      passedCount,
      totalCount,
      avgRuntimeMs,
      executionStatus,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Compiler sandbox unavailable.';
    const results: ExecutionCaseResult[] = testCases.map((tc) => ({
      testCaseId: tc.id,
      label: tc.label,
      isHidden: tc.isHidden,
      verdict: 'UNSUPPORTED',
      durationMs: 0,
      errorMessage: `${language.toUpperCase()} local compiler is absent and fallback sandbox failed: ${message}`,
    }));
    return {
      results,
      functionalScore: 0,
      passedCount: 0,
      totalCount: testCases.length,
      avgRuntimeMs: 0,
      executionStatus: 'ERROR',
    };
  }
}

export async function executeSubmissionAgainstSuite(
  language: Language,
  sourceCode: string,
  testCases: TestCase[]
): Promise<ExecutionSummary> {
  if (testCases.length === 0) {
    return {
      results: [],
      functionalScore: 0,
      passedCount: 0,
      totalCount: 0,
      avgRuntimeMs: 0,
      executionStatus: 'ERROR',
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillforge-exec-'));

  try {
    let runCmd = '';
    let runArgs: string[] = [];
    let caseTimeoutMs = EXECUTION_TIMEOUT_MS;

    if (language === 'python') {
      const filePath = path.join(tmpDir, 'solution.py');
      fs.writeFileSync(filePath, sourceCode, 'utf8');
      runCmd = 'python3';
      runArgs = ['-I', filePath];
    } else if (language === 'javascript') {
      const usesEsm = isJavaScriptEsm(sourceCode);
      const filePath = path.join(tmpDir, usesEsm ? 'solution.mjs' : 'solution.cjs');
      fs.writeFileSync(filePath, sourceCode, 'utf8');
      runCmd = process.execPath;
      runArgs = ['--max-old-space-size=128', filePath];
    } else if (language === 'c' || language === 'cpp') {
      const ext = language === 'c' ? 'c' : 'cpp';
      const compiler = language === 'c' ? 'gcc' : 'g++';
      const srcPath = path.join(tmpDir, `solution.${ext}`);
      const binPath = path.join(tmpDir, 'solution');
      fs.writeFileSync(srcPath, sourceCode, 'utf8');

      const compileRes = await runSubprocess(
        compiler,
        language === 'cpp'
          ? ['-O2', '-std=c++17', srcPath, '-o', binPath]
          : ['-O2', '-std=c11', srcPath, '-o', binPath, '-lm'],
        tmpDir,
        '',
        COMPILE_TIMEOUT_MS
      );

      if (compileRes.spawnErrorCode === 'ENOENT') {
        return await executeViaRemoteSandbox(language, sourceCode, testCases);
      }

      if (compileRes.timedOut || compileRes.code !== 0) {
        const compileErrorMsg = compileRes.timedOut
          ? `Compilation exceeded ${COMPILE_TIMEOUT_MS}ms limit.`
          : (compileRes.stderr || 'Compilation failed with non-zero exit code.').trim();
        const results: ExecutionCaseResult[] = testCases.map((tc) => ({
          testCaseId: tc.id,
          label: tc.label,
          isHidden: tc.isHidden,
          verdict: 'COMPILE_ERROR',
          durationMs: compileRes.durationMs,
          errorMessage: compileErrorMsg,
        }));
        return {
          results,
          functionalScore: 0,
          passedCount: 0,
          totalCount: testCases.length,
          avgRuntimeMs: compileRes.durationMs,
          executionStatus: 'ERROR',
        };
      }

      runCmd = binPath;
      runArgs = [];
    } else if (language === 'java') {
      const { packageName, className } = detectJavaTarget(sourceCode);
      const srcPath = path.join(tmpDir, `${className}.java`);
      fs.writeFileSync(srcPath, sourceCode, 'utf8');

      const compileRes = await runSubprocess(
        'javac',
        ['-encoding', 'UTF-8', '-d', tmpDir, srcPath],
        tmpDir,
        '',
        COMPILE_TIMEOUT_MS
      );

      if (compileRes.spawnErrorCode === 'ENOENT') {
        return await executeViaRemoteSandbox(language, sourceCode, testCases);
      }

      if (compileRes.timedOut || compileRes.code !== 0) {
        const compileErrorMsg = compileRes.timedOut
          ? `Java compilation exceeded ${COMPILE_TIMEOUT_MS}ms limit.`
          : (compileRes.stderr || 'Java compilation failed with non-zero exit code.').trim();
        const results: ExecutionCaseResult[] = testCases.map((tc) => ({
          testCaseId: tc.id,
          label: tc.label,
          isHidden: tc.isHidden,
          verdict: 'COMPILE_ERROR',
          durationMs: compileRes.durationMs,
          errorMessage: compileErrorMsg,
        }));
        return {
          results,
          functionalScore: 0,
          passedCount: 0,
          totalCount: testCases.length,
          avgRuntimeMs: compileRes.durationMs,
          executionStatus: 'ERROR',
        };
      }

      const fqcn = packageName ? `${packageName}.${className}` : className;
      runCmd = 'java';
      runArgs = ['-Xmx128m', '-cp', tmpDir, fqcn];
      caseTimeoutMs = JAVA_EXECUTION_TIMEOUT_MS;
    }

    const results: ExecutionCaseResult[] = [];
    let passedCount = 0;
    let totalRuntime = 0;

    for (const tc of testCases) {
      const runOut = await runSubprocess(runCmd, runArgs, tmpDir, tc.input, caseTimeoutMs);
      if (runOut.spawnErrorCode === 'ENOENT' && language !== 'javascript') {
        return await executeViaRemoteSandbox(language, sourceCode, testCases);
      }
      totalRuntime += runOut.durationMs;

      const actual = normalizeOutput(runOut.stdout);
      const expected = normalizeOutput(tc.expectedOutput);

      let verdict: ExecutionVerdict = 'FAIL';
      let errorMessage: string | undefined;

      if (runOut.timedOut) {
        verdict = 'TLE';
        errorMessage = `Time limit exceeded (${caseTimeoutMs}ms)`;
      } else if (runOut.spawnErrorCode === 'ENOENT') {
        verdict = 'UNSUPPORTED';
        errorMessage = `Runtime binary (${runCmd}) was not found on this host.`;
      } else if (runOut.signal) {
        verdict = 'RUNTIME_ERROR';
        errorMessage = runOut.stderr.trim() || `Terminated by signal ${runOut.signal}`;
      } else if (runOut.code !== 0) {
        verdict = 'RUNTIME_ERROR';
        errorMessage = runOut.stderr.trim() || `Exited with status ${runOut.code}`;
      } else if (actual === expected) {
        verdict = 'PASS';
        passedCount++;
      } else {
        verdict = 'FAIL';
      }

      results.push({
        testCaseId: tc.id,
        label: tc.label,
        isHidden: tc.isHidden,
        verdict,
        durationMs: runOut.durationMs,
        inputPreview: tc.isHidden ? undefined : tc.input,
        expectedOutput: tc.isHidden ? undefined : expected,
        actualOutput: tc.isHidden ? undefined : actual,
        errorMessage: tc.isHidden && verdict === 'FAIL' ? 'Hidden test case mismatch' : errorMessage,
      });
    }

    const totalCount = testCases.length;
    const functionalScore = Math.round((passedCount / totalCount) * 1000) / 10;
    const avgRuntimeMs = Math.round(totalRuntime / totalCount);

    let executionStatus: 'PASSED' | 'PARTIAL' | 'FAILED' | 'ERROR' = 'FAILED';
    if (passedCount === totalCount) executionStatus = 'PASSED';
    else if (passedCount > 0) executionStatus = 'PARTIAL';
    else if (results.some((r) => r.verdict === 'RUNTIME_ERROR' || r.verdict === 'TLE')) {
      executionStatus = 'ERROR';
    }

    return {
      results,
      functionalScore,
      passedCount,
      totalCount,
      avgRuntimeMs,
      executionStatus,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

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
      batch: 'Batch 61[E]',
      active: true,
      passwordHash: '',
      createdAt: now,
    },
  ];

  const assignments: Assignment[] = [
    {
      id: 'asg_two_sum',
      code: 'CSE-312-L01',
      title: 'Two Sum & Hash Index Lookup',
      description:
        'Given an integer n, a target integer T, and n space-separated integers on the next line, output the 0-based indices i j (i < j) of the two numbers that sum to T, or -1 if no pair exists.',
      batch: 'Batch 61[E]',
      dueDate: '2026-12-10',
      allowedLanguages: ['python', 'javascript', 'c', 'cpp', 'java'],
      weights: { w1Test: 0.5, w2Originality: 0.25, w3PeerReview: 0.25 },
      plagiarismThreshold: 70,
      createdBy: 'usr_instructor',
      createdAt: now,
      starterCode: {
        python: `import sys\n\ndef solve():\n    data = sys.stdin.read().strip().split()\n    if not data:\n        return\n    n = int(data[0])\n    target = int(data[1])\n    nums = [int(x) for x in data[2:2+n]]\n    seen = {}\n    for idx, val in enumerate(nums):\n        need = target - val\n        if need in seen:\n            print(seen[need], idx)\n            return\n        seen[val] = idx\n    print(-1)\n\nsolve()\n`,
        javascript: `const fs = require('fs');\nconst tokens = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconst n = tokens[0];\nconst target = tokens[1];\nconst nums = tokens.slice(2, 2 + n);\nconst map = new Map();\nlet found = false;\nfor (let i = 0; i < nums.length; i++) {\n  const comp = target - nums[i];\n  if (map.has(comp)) {\n    console.log(map.get(comp) + ' ' + i);\n    found = true;\n    break;\n  }\n  map.set(nums[i], i);\n}\nif (!found) console.log(-1);\n`,
        c: `#include <stdio.h>\n\nint main() {\n    int n, target;\n    if (scanf("%d %d", &n, &target) != 2) return 0;\n    int nums[1000];\n    for (int i = 0; i < n; i++) scanf("%d", &nums[i]);\n    for (int i = 0; i < n; i++) {\n        for (int j = i + 1; j < n; j++) {\n            if (nums[i] + nums[j] == target) {\n                printf("%d %d\\n", i, j);\n                return 0;\n            }\n        }\n    }\n    printf("-1\\n");\n    return 0;\n}\n`,
        cpp: `#include <iostream>\n#include <unordered_map>\n#include <vector>\nusing namespace std;\n\nint main() {\n    int n, target;\n    if (!(cin >> n >> target)) return 0;\n    vector<int> nums(n);\n    for (int i = 0; i < n; i++) cin >> nums[i];\n    unordered_map<int, int> seen;\n    for (int i = 0; i < n; i++) {\n        int need = target - nums[i];\n        if (seen.count(need)) {\n            cout << seen[need] << " " << i << "\\n";\n            return 0;\n        }\n        seen[nums[i]] = i;\n    }\n    cout << -1 << "\\n";\n    return 0;\n}\n`,
        java: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int target = sc.nextInt();\n        int[] nums = new int[n];\n        for (int i = 0; i < n; i++) nums[i] = sc.nextInt();\n        Map<Integer, Integer> map = new HashMap<>();\n        for (int i = 0; i < n; i++) {\n            int need = target - nums[i];\n            if (map.containsKey(need)) {\n                System.out.println(map.get(need) + " " + i);\n                return;\n            }\n            map.put(nums[i], i);\n        }\n        System.out.println(-1);\n    }\n}\n`,
      },
      testCases: [
        { id: 'tc_ts_1', label: 'Public Sample 1 (Standard Pair)', input: '4 9\n2 7 11 15\n', expectedOutput: '0 1', isHidden: false },
        { id: 'tc_ts_2', label: 'Public Sample 2 (Middle Pair)', input: '3 6\n3 2 4\n', expectedOutput: '1 2', isHidden: false },
        { id: 'tc_ts_3', label: 'Public Sample 3 (No Solution)', input: '3 10\n1 2 3\n', expectedOutput: '-1', isHidden: false },
        { id: 'tc_ts_4', label: 'Hidden Duplicate Values', input: '2 6\n3 3\n', expectedOutput: '0 1', isHidden: true },
        { id: 'tc_ts_5', label: 'Hidden Negative Values', input: '5 -2\n4 -5 1 3 9\n', expectedOutput: '1 3', isHidden: true },
      ],
    },
    {
      id: 'asg_parens',
      code: 'CSE-312-L02',
      title: 'Balanced Parentheses Stack Validator',
      description:
        'Read a single string of bracket characters (), [], {}. Output VALID if all brackets are properly nested and balanced, or INVALID otherwise.',
      batch: 'Batch 61[E]',
      dueDate: '2026-12-14',
      allowedLanguages: ['python', 'javascript', 'c', 'cpp', 'java'],
      weights: { w1Test: 0.5, w2Originality: 0.25, w3PeerReview: 0.25 },
      plagiarismThreshold: 70,
      createdBy: 'usr_instructor',
      createdAt: now,
      starterCode: {
        python: `import sys\n\ns = sys.stdin.read().strip()\nstack = []\npairs = {')': '(', ']': '[', '}': '{'}\nvalid = True\nfor ch in s:\n    if ch in '([{':\n        stack.append(ch)\n    elif ch in pairs:\n        if not stack or stack[-1] != pairs[ch]:\n            valid = False\n            break\n        stack.pop()\nprint('VALID' if valid and not stack else 'INVALID')\n`,
        javascript: `const fs = require('fs');\nconst s = fs.readFileSync(0, 'utf8').trim();\nconst stack = [];\nconst pairs = { ')': '(', ']': '[', '}': '{' };\nlet ok = true;\nfor (const ch of s) {\n  if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);\n  else if (pairs[ch]) {\n    if (stack.pop() !== pairs[ch]) { ok = false; break; }\n  }\n}\nconsole.log(ok && stack.length === 0 ? 'VALID' : 'INVALID');\n`,
        c: `#include <stdio.h>\n#include <string.h>\n\nint main() {\n    char s[2048];\n    if (scanf("%2047s", s) != 1) return 0;\n    char st[2048];\n    int top = 0;\n    for (int i = 0; s[i]; i++) {\n        char c = s[i];\n        if (c == '(' || c == '[' || c == '{') st[top++] = c;\n        else {\n            if (top == 0) { printf("INVALID\\n"); return 0; }\n            char open = st[--top];\n            if ((c == ')' && open != '(') || (c == ']' && open != '[') || (c == '}' && open != '{')) {\n                printf("INVALID\\n");\n                return 0;\n            }\n        }\n    }\n    printf(top == 0 ? "VALID\\n" : "INVALID\\n");\n    return 0;\n}\n`,
        cpp: `#include <iostream>\n#include <stack>\n#include <string>\nusing namespace std;\n\nint main() {\n    string s;\n    if (!(cin >> s)) return 0;\n    stack<char> st;\n    for (char c : s) {\n        if (c == '(' || c == '[' || c == '{') st.push(c);\n        else {\n            if (st.empty()) { cout << "INVALID\\n"; return 0; }\n            char top = st.top(); st.pop();\n            if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {\n                cout << "INVALID\\n";\n                return 0;\n            }\n        }\n    }\n    cout << (st.empty() ? "VALID" : "INVALID") << "\\n";\n    return 0;\n}\n`,
        java: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.next();\n        Deque<Character> st = new ArrayDeque<>();\n        for (char c : s.toCharArray()) {\n            if (c == '(' || c == '[' || c == '{') st.push(c);\n            else {\n                if (st.isEmpty()) { System.out.println("INVALID"); return; }\n                char top = st.pop();\n                if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {\n                    System.out.println("INVALID"); return;\n                }\n            }\n        }\n        System.out.println(st.isEmpty() ? "VALID" : "INVALID");\n    }\n}\n`,
      },
      testCases: [
        { id: 'tc_bp_1', label: 'Public Nested Valid', input: '({[]})', expectedOutput: 'VALID', isHidden: false },
        { id: 'tc_bp_2', label: 'Public Mismatched Order', input: '([)]', expectedOutput: 'INVALID', isHidden: false },
        { id: 'tc_bp_3', label: 'Hidden Unclosed Stack', input: '((({}[]))', expectedOutput: 'INVALID', isHidden: true },
        { id: 'tc_bp_4', label: 'Hidden Multi-Group Valid', input: '()[]{}([])', expectedOutput: 'VALID', isHidden: true },
      ],
    },
    {
      id: 'asg_inversions',
      code: 'CSE-312-L03',
      title: 'Array Inversion Count (Divide & Conquer)',
      description:
        'Given integer n followed by n space-separated integers, compute and print the total number of inversions (pairs i < j with a[i] > a[j]).',
      batch: 'Batch 61[E]',
      dueDate: '2026-12-19',
      allowedLanguages: ['python', 'javascript', 'c', 'cpp', 'java'],
      weights: { w1Test: 0.5, w2Originality: 0.25, w3PeerReview: 0.25 },
      plagiarismThreshold: 70,
      createdBy: 'usr_instructor',
      createdAt: now,
      starterCode: {
        python: `import sys\n\ndef merge_count(arr):\n    if len(arr) <= 1:\n        return arr, 0\n    mid = len(arr) // 2\n    left, c1 = merge_count(arr[:mid])\n    right, c2 = merge_count(arr[mid:])\n    merged = []\n    i = j = 0\n    inv = c1 + c2\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]:\n            merged.append(left[i])\n            i += 1\n        else:\n            merged.append(right[j])\n            inv += len(left) - i\n            j += 1\n    merged.extend(left[i:])\n    merged.extend(right[j:])\n    return merged, inv\n\ndata = list(map(int, sys.stdin.read().split()))\nif data:\n    _, total = merge_count(data[1:1+data[0]])\n    print(total)\n`,
        javascript: `const fs = require('fs');\nconst vals = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconst arr = vals.slice(1, 1 + vals[0]);\nlet count = 0;\nfunction sortCount(a) {\n  if (a.length <= 1) return a;\n  const mid = Math.floor(a.length / 2);\n  const left = sortCount(a.slice(0, mid));\n  const right = sortCount(a.slice(mid));\n  const out = [];\n  let i = 0, j = 0;\n  while (i < left.length && j < right.length) {\n    if (left[i] <= right[j]) out.push(left[i++]);\n    else { out.push(right[j++]); count += left.length - i; }\n  }\n  return out.concat(left.slice(i), right.slice(j));\n}\nsortCount(arr);\nconsole.log(count);\n`,
        c: `#include <stdio.h>\n\nint main() {\n    int n;\n    if (scanf("%d", &n) != 1) return 0;\n    int a[1000];\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    long long inv = 0;\n    for (int i = 0; i < n; i++)\n        for (int j = i + 1; j < n; j++)\n            if (a[i] > a[j]) inv++;\n    printf("%lld\\n", inv);\n    return 0;\n}\n`,
        cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    int n;\n    if (!(cin >> n)) return 0;\n    vector<int> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n    long long inv = 0;\n    for (int i = 0; i < n; i++)\n        for (int j = i + 1; j < n; j++)\n            if (a[i] > a[j]) inv++;\n    cout << inv << "\\n";\n    return 0;\n}\n`,
        java: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int n = sc.nextInt();\n        int[] a = new int[n];\n        for (int i = 0; i < n; i++) a[i] = sc.nextInt();\n        long inv = 0;\n        for (int i = 0; i < n; i++) {\n            for (int j = i + 1; j < n; j++) {\n                if (a[i] > a[j]) inv++;\n            }\n        }\n        System.out.println(inv);\n    }\n}\n`,
      },
      testCases: [
        { id: 'tc_inv_1', label: 'Public Sample 1', input: '5\n2 4 1 3 5\n', expectedOutput: '3', isHidden: false },
        { id: 'tc_inv_2', label: 'Public Sorted Array', input: '4\n1 2 3 4\n', expectedOutput: '0', isHidden: false },
        { id: 'tc_inv_3', label: 'Hidden Reverse Sorted', input: '5\n5 4 3 2 1\n', expectedOutput: '10', isHidden: true },
      ],
    },
  ];

  // Pre-seed 6 student submissions on Lab 01 (Two Sum) including a realistic renamed-variable AST plagiarism pair (>70%)
  const mahfuzurCode = `import sys

def find_pair():
    raw = sys.stdin.read().strip().split()
    if not raw:
        return
    count = int(raw[0])
    goal = int(raw[1])
    arr = [int(x) for x in raw[2:2+count]]
    lookup = {}
    for pos, num in enumerate(arr):
        diff = goal - num
        if diff in lookup:
            print(lookup[diff], pos)
            return
        lookup[num] = pos
    print(-1)

find_pair()`;

  // Renamed variables + added decoy comments from Mahfuzur's code -> structurally identical AST (>85% similarity!)
  const nadiaRenamedCode = `# Student implementation for Two Sum
import sys

def compute_indices():
    # Read stdin tokens
    tokens = sys.stdin.read().strip().split()
    if not tokens:
        return
    length = int(tokens[0])
    desired = int(tokens[1])
    values = [int(item) for item in tokens[2:2+length]]
    visited = {}
    for cursor, element in enumerate(values):
        remainder = desired - element
        if remainder in visited:
            print(visited[remainder], cursor)
            return
        visited[element] = cursor
    print(-1)

compute_indices()`;

  const suchitaCode = `const fs = require('fs');

function locatePair(nums, target) {
  const indexMap = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const partner = target - nums[i];
    if (indexMap.has(partner)) {
      return [indexMap.get(partner), i];
    }
    indexMap.set(nums[i], i);
  }
  return null;
}

const input = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);
if (input.length >= 2) {
  const n = input[0];
  const target = input[1];
  const res = locatePair(input.slice(2, 2 + n), target);
  console.log(res ? res[0] + ' ' + res[1] : '-1');
}`;

  const rahimCode = `#include <iostream>
#include <unordered_map>
#include <vector>
using namespace std;

int main() {
    int n, target;
    if (!(cin >> n >> target)) return 0;
    vector<int> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];
    unordered_map<int, int> mp;
    for (int i = 0; i < n; i++) {
        int rem = target - a[i];
        if (mp.find(rem) != mp.end()) {
            cout << mp[rem] << " " << i << "\\n";
            return 0;
        }
        mp[a[i]] = i;
    }
    cout << -1 << "\\n";
    return 0;
}`;

  const sunitCode = `#include <stdio.h>

int main() {
    int n, target;
    if (scanf("%d %d", &n, &target) != 2) return 0;
    int arr[1024];
    for (int i = 0; i < n; i++) {
        scanf("%d", &arr[i]);
    }
    for (int left = 0; left < n; left++) {
        for (int right = left + 1; right < n; right++) {
            if (arr[left] + arr[right] == target) {
                printf("%d %d\\n", left, right);
                return 0;
            }
        }
    }
    printf("-1\\n");
    return 0;
}`;

  // Fahim wrote a two-pointer sorted-index solution in Python (different AST structure)
  const fahimCode = `import sys

def two_sum_sorted():
    parts = list(map(int, sys.stdin.read().split()))
    if len(parts) < 2:
        return
    n = parts[0]
    target = parts[1]
    indexed = sorted((val, idx) for idx, val in enumerate(parts[2:2+n]))
    lo = 0
    hi = len(indexed) - 1
    while lo < hi:
        total = indexed[lo][0] + indexed[hi][0]
        if total == target:
            a, b = sorted([indexed[lo][1], indexed[hi][1]])
            print(f"{a} {b}")
            return
        elif total < target:
            lo += 1
        else:
            hi -= 1
    print(-1)

two_sum_sorted()`;

  const rawSubs: Array<{
    id: string;
    studentId: string;
    alias: string;
    language: Language;
    code: string;
    score: number;
    passed: number;
    runtime: number;
  }> = [
    { id: 'sub_l01_mahfuzur', studentId: 'usr_mahfuzur', alias: 'ANON-4A92', language: 'python', code: mahfuzurCode, score: 100, passed: 5, runtime: 19 },
    { id: 'sub_l01_suchita', studentId: 'usr_suchita', alias: 'ANON-7C18', language: 'javascript', code: suchitaCode, score: 100, passed: 5, runtime: 24 },
    { id: 'sub_l01_rahim', studentId: 'usr_rahim', alias: 'ANON-2F64', language: 'cpp', code: rahimCode, score: 100, passed: 5, runtime: 6 },
    { id: 'sub_l01_sunit', studentId: 'usr_sunit', alias: 'ANON-9D03', language: 'c', code: sunitCode, score: 100, passed: 5, runtime: 4 },
    { id: 'sub_l01_fahim', studentId: 'usr_fahim', alias: 'ANON-5E81', language: 'python', code: fahimCode, score: 100, passed: 5, runtime: 21 },
    { id: 'sub_l01_nadia', studentId: 'usr_nadia', alias: 'ANON-8B35', language: 'python', code: nadiaRenamedCode, score: 100, passed: 5, runtime: 20 },
  ];

  const submissions: Submission[] = rawSubs.map((s, idx) => ({
    id: s.id,
    assignmentId: 'asg_two_sum',
    studentId: s.studentId,
    anonymizedAlias: s.alias,
    language: s.language,
    sourceCode: s.code,
    functionalScore: s.score,
    passedCount: s.passed,
    totalCount: 5,
    avgRuntimeMs: s.runtime,
    executionStatus: 'PASSED',
    executionResults: [
      { testCaseId: 'tc_ts_1', label: 'Public Sample 1 (Standard Pair)', isHidden: false, verdict: 'PASS', durationMs: s.runtime, inputPreview: '4 9\n2 7 11 15', expectedOutput: '0 1', actualOutput: '0 1' },
      { testCaseId: 'tc_ts_2', label: 'Public Sample 2 (Middle Pair)', isHidden: false, verdict: 'PASS', durationMs: s.runtime, inputPreview: '3 6\n3 2 4', expectedOutput: '1 2', actualOutput: '1 2' },
      { testCaseId: 'tc_ts_3', label: 'Public Sample 3 (No Solution)', isHidden: false, verdict: 'PASS', durationMs: s.runtime, inputPreview: '3 10\n1 2 3', expectedOutput: '-1', actualOutput: '-1' },
      { testCaseId: 'tc_ts_4', label: 'Hidden Duplicate Values', isHidden: true, verdict: 'PASS', durationMs: s.runtime },
      { testCaseId: 'tc_ts_5', label: 'Hidden Negative Values', isHidden: true, verdict: 'PASS', durationMs: s.runtime },
    ],
    normalizedAstTokens: tokenizeNormalizedAst(s.code, s.language),
    submittedAt: new Date(Date.now() - (6 - idx) * 3600_000).toISOString(),
  }));

  // Compute initial AST pairwise similarity pairs for Lab 01
  const similarityPairs: SimilarityPair[] = [];
  for (let i = 0; i < submissions.length; i++) {
    for (let j = i + 1; j < submissions.length; j++) {
      const a = submissions[i];
      const b = submissions[j];
      const cmp = computeAstJaccardSimilarity(a.normalizedAstTokens, b.normalizedAstTokens);
      similarityPairs.push({
        id: `sim_${a.id}_${b.id}`,
        assignmentId: 'asg_two_sum',
        submissionAId: a.id,
        submissionBId: b.id,
        studentAId: a.studentId,
        studentBId: b.studentId,
        similarityPercent: cmp.similarityPercent,
        intersectionCount: cmp.intersectionCount,
        unionCount: cmp.unionCount,
        flagged: cmp.similarityPercent > 70,
        sharedPatterns: cmp.sharedPatterns,
        analyzedAt: now,
      });
    }
  }

  // Generate double-blind peer routes for Lab 01 and mark a realistic mix of completed & pending reviews
  const peerReviews = generateDoubleBlindPeerRoutes('asg_two_sum', submissions);
  peerReviews.forEach((pr, idx) => {
    // Keep Mahfuzur's 2 assigned peer reviews PENDING so the student evaluator can complete them live!
    // Complete most other peer reviews so gradebook averages are populated out of the box.
    if (pr.reviewerId !== 'usr_mahfuzur' && idx % 3 !== 0) {
      const po2 = 86 + (idx % 10);
      const po3 = 84 + ((idx * 3) % 12);
      const po10 = 88 + ((idx * 2) % 9);
      const avg = Math.round(((po2 + po3 + po10) / 3) * 10) / 10;
      pr.status = 'COMPLETED';
      pr.rubric = { po2ProblemAnalysis: po2, po3DesignStructure: po3, po10Communication: po10 };
      pr.averageScore = avg;
      pr.feedback =
        'Clean linear-time or deterministic lookup logic with proper early termination on match. Boundary case handling for negative numbers and missing pairs is verified.';
      pr.completedAt = now;
    }
  });

  return {
    users,
    assignments,
    submissions,
    similarityPairs,
    peerReviews,
    adminClaimedHash: null,
  };
}

class StoreManager {
  private db: SkillForgeDatabase;

  constructor() {
    this.db = this.loadOrSeed();
  }

  private loadOrSeed(): SkillForgeDatabase {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as SkillForgeDatabase;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.assignments)) {
          const invAsg = parsed.assignments.find((a) => a.id === 'asg_inversions');
          if (invAsg && !invAsg.allowedLanguages.includes('java')) {
            invAsg.allowedLanguages.push('java');
            if (!invAsg.starterCode.java) {
              invAsg.starterCode.java = `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int n = sc.nextInt();\n        int[] a = new int[n];\n        for (int i = 0; i < n; i++) a[i] = sc.nextInt();\n        long inv = 0;\n        for (int i = 0; i < n; i++) {\n            for (int j = i + 1; j < n; j++) {\n                if (a[i] > a[j]) inv++;\n            }\n        }\n        System.out.println(inv);\n    }\n}\n`;
            }
            this.save(parsed);
          }
          return parsed;
        }
      }
    } catch {
      // Fallback to clean seed if store file is missing or unreadable
    }
    const seeded = createSeededDatabase();
    this.save(seeded);
    return seeded;
  }

  private save(data: SkillForgeDatabase): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempFile = `${DB_FILE}.${crypto.randomUUID().slice(0, 8)}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tempFile, DB_FILE);
    } catch {
      // Non-fatal in read-only edge cases; in-memory state stays authoritative
    }
  }

  getSnapshot(): SkillForgeDatabase {
    return this.db;
  }

  persist(): void {
    this.save(this.db);
  }

  resetDemo(): SkillForgeDatabase {
    this.db = createSeededDatabase();
    this.save(this.db);
    return this.db;
  }

  setAdminClaimHash(passcode: string): void {
    this.db.adminClaimedHash = hashPassword(passcode);
    this.persist();
  }

  computeGradebookForAssignment(assignmentId: string): GradebookEntry[] {
    const assignment = this.db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) return [];

    const students = this.db.users.filter((u) => u.role === 'STUDENT' && u.active);
    const { w1Test, w2Originality, w3PeerReview } = assignment.weights;

    return students.map((student) => {
      // Latest submission for this student on this assignment
      const studentSubs = this.db.submissions
        .filter((s) => s.assignmentId === assignmentId && s.studentId === student.id)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
      const latestSub = studentSubs[0] ?? null;

      const functionalScore = latestSub ? latestSub.functionalScore : 0;

      // Max pairwise similarity index involving this student on this assignment
      const pairs = this.db.similarityPairs.filter(
        (p) =>
          p.assignmentId === assignmentId &&
          (p.studentAId === student.id || p.studentBId === student.id)
      );
      const maxPlagiarismIndex =
        pairs.length > 0 ? Math.max(...pairs.map((p) => p.similarityPercent)) : 0;
      const isPlagiarismFlagged = maxPlagiarismIndex > assignment.plagiarismThreshold;

      // Completed peer reviews received for this student's submission
      const receivedReviews = this.db.peerReviews.filter(
        (pr) =>
          pr.assignmentId === assignmentId &&
          pr.authorId === student.id &&
          pr.status === 'COMPLETED' &&
          pr.averageScore !== null
      );
      const peerReviewAverage =
        receivedReviews.length > 0
          ? Math.round(
              (receivedReviews.reduce((acc, r) => acc + (r.averageScore ?? 0), 0) /
                receivedReviews.length) *
                10
            ) / 10
          : null;

      // Formula: G = (w1 * Functional) + (w2 * (100 - PlagiarismIndex)) + (w3 * PeerReviewAvg)
      const effectivePeerScore = peerReviewAverage ?? (latestSub ? functionalScore : 0);
      const originalityScore = latestSub ? Math.max(0, 100 - maxPlagiarismIndex) : 0;
      const compositeGrade = latestSub
        ? Math.round(
            (w1Test * functionalScore +
              w2Originality * originalityScore +
              w3PeerReview * effectivePeerScore) *
              10
          ) / 10
        : 0;

      return {
        studentId: student.id,
        studentName: student.name,
        universityId: student.studentId,
        submissionId: latestSub?.id ?? null,
        language: latestSub?.language ?? null,
        functionalScore,
        maxPlagiarismIndex,
        isPlagiarismFlagged,
        peerReviewAverage,
        completedReviewsReceived: receivedReviews.length,
        compositeGrade,
        submittedAt: latestSub?.submittedAt ?? null,
      };
    });
  }
}

export const store = new StoreManager();

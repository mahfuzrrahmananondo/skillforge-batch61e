import type { Language } from './types.ts';

const KEYWORDS = new Set([
  'if', 'else', 'elif', 'for', 'while', 'do', 'switch', 'case', 'default',
  'break', 'continue', 'return', 'function', 'def', 'class', 'struct',
  'try', 'catch', 'except', 'finally', 'throw', 'raise', 'import', 'from',
  'include', 'using', 'namespace', 'public', 'private', 'protected', 'static',
  'void', 'int', 'long', 'float', 'double', 'char', 'bool', 'boolean', 'string',
  'var', 'let', 'const', 'auto', 'new', 'in', 'of', 'range', 'len', 'print',
  'printf', 'scanf', 'cout', 'cin', 'console', 'true', 'false', 'null', 'none',
  'and', 'or', 'not',
]);

const KEYWORD_TOKEN_MAP: Record<string, string> = {
  if: 'BRANCH_IF',
  else: 'BRANCH_ELSE',
  elif: 'BRANCH_ELIF',
  for: 'LOOP_FOR',
  while: 'LOOP_WHILE',
  do: 'LOOP_DO',
  switch: 'BRANCH_SWITCH',
  case: 'BRANCH_CASE',
  default: 'BRANCH_DEFAULT',
  break: 'CTRL_BREAK',
  continue: 'CTRL_CONTINUE',
  return: 'STMT_RETURN',
  function: 'DECL_FN',
  def: 'DECL_FN',
  class: 'DECL_CLASS',
  struct: 'DECL_STRUCT',
  try: 'ERR_TRY',
  catch: 'ERR_CATCH',
  except: 'ERR_CATCH',
  finally: 'ERR_FINALLY',
  var: 'DECL_VAR',
  let: 'DECL_VAR',
  const: 'DECL_CONST',
  int: 'TYPE_INT',
  long: 'TYPE_LONG',
  float: 'TYPE_FLOAT',
  double: 'TYPE_DOUBLE',
  char: 'TYPE_CHAR',
  bool: 'TYPE_BOOL',
  boolean: 'TYPE_BOOL',
  string: 'TYPE_STR',
  void: 'TYPE_VOID',
  auto: 'TYPE_AUTO',
  import: 'MOD_IMPORT',
  from: 'MOD_FROM',
  include: 'MOD_INCLUDE',
  true: 'LIT_BOOL',
  false: 'LIT_BOOL',
  null: 'LIT_NULL',
  none: 'LIT_NULL',
  in: 'OP_IN',
  of: 'OP_OF',
  and: 'OP_LOGIC',
  or: 'OP_LOGIC',
  not: 'OP_LOGIC',
};

function stripCommentsAndNormalize(code: string, language: Language): string {
  let cleaned = code.replace(/\r\n/g, '\n');

  if (language === 'python') {
    // Strip triple-quoted docstrings and # comments outside quotes
    cleaned = cleaned.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, ' ');
    cleaned = cleaned.replace(/#.*$/gm, ' ');
  } else {
    // Strip /* ... */ and // ... comments for C, C++, Java, JS
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, ' ');
    cleaned = cleaned.replace(/\/\/.*$/gm, ' ');
    // Strip preprocessor includes/imports boilerplate lightly while keeping structure
    cleaned = cleaned.replace(/^\s*#\s*include\s*<[^>]+>/gm, 'MOD_INCLUDE');
  }

  return cleaned;
}

/**
 * Converts source code into a normalized structural AST token sequence.
 * Local variable and function identifiers are canonicalized into structural roles
 * ($ID_DECL, $ID_CALL, $ID_REF) so variable renaming does not evade similarity checks.
 */
export function tokenizeNormalizedAst(sourceCode: string, language: Language): string[] {
  const cleaned = stripCommentsAndNormalize(sourceCode, language);
  const rawTokens: string[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];

    // Skip whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literals
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      while (i < cleaned.length && cleaned[i] !== quote) {
        if (cleaned[i] === '\\') i++;
        i++;
      }
      i++;
      rawTokens.push('LIT_STR');
      continue;
    }

    // Numeric literals
    if (/[0-9]/.test(ch)) {
      while (i < cleaned.length && /[0-9._xXa-fA-F]/.test(cleaned[i])) {
        i++;
      }
      rawTokens.push('LIT_NUM');
      continue;
    }

    // Identifiers and keywords
    if (/[A-Za-z_$]/.test(ch)) {
      let word = '';
      while (i < cleaned.length && /[A-Za-z0-9_$]/.test(cleaned[i])) {
        word += cleaned[i];
        i++;
      }

      if (word === 'MOD_INCLUDE') {
        rawTokens.push('MOD_INCLUDE');
        continue;
      }

      const lower = word.toLowerCase();
      if (KEYWORDS.has(lower)) {
        rawTokens.push(KEYWORD_TOKEN_MAP[lower] ?? `KW_${lower.toUpperCase()}`);
      } else {
        // Look ahead to see if this identifier is followed by '(' (function call/declaration)
        let look = i;
        while (look < cleaned.length && /\s/.test(cleaned[look])) look++;
        if (cleaned[look] === '(') {
          rawTokens.push('ID_CALL');
        } else if (cleaned[look] === '=' && cleaned[look + 1] !== '=') {
          rawTokens.push('ID_TARGET');
        } else {
          rawTokens.push('ID_REF');
        }
      }
      continue;
    }

    // Multi-char operators
    const twoChar = cleaned.slice(i, i + 2);
    const threeChar = cleaned.slice(i, i + 3);
    if (threeChar === '===' || threeChar === '!==') {
      rawTokens.push('OP_COMP');
      i += 3;
      continue;
    }
    if (['==', '!=', '<=', '>='].includes(twoChar)) {
      rawTokens.push('OP_COMP');
      i += 2;
      continue;
    }
    if (['&&', '||'].includes(twoChar)) {
      rawTokens.push('OP_LOGIC');
      i += 2;
      continue;
    }
    if (['++', '--', '+=', '-=', '*=', '/='].includes(twoChar)) {
      rawTokens.push('OP_COMPOUND_ASSIGN');
      i += 2;
      continue;
    }
    if (twoChar === '->' || twoChar === '=>') {
      rawTokens.push('OP_ARROW');
      i += 2;
      continue;
    }

    // Single-char operators & structural punctuation
    if (ch === '{') rawTokens.push('BLOCK_OPEN');
    else if (ch === '}') rawTokens.push('BLOCK_CLOSE');
    else if (ch === '(') rawTokens.push('PAREN_OPEN');
    else if (ch === ')') rawTokens.push('PAREN_CLOSE');
    else if (ch === '[') rawTokens.push('INDEX_OPEN');
    else if (ch === ']') rawTokens.push('INDEX_CLOSE');
    else if (ch === '=') rawTokens.push('OP_ASSIGN');
    else if (['+', '-', '*', '/', '%'].includes(ch)) rawTokens.push('OP_ARITH');
    else if (['<', '>'].includes(ch)) rawTokens.push('OP_COMP');
    else if (ch === '!') rawTokens.push('OP_LOGIC');
    else if (ch === ';') rawTokens.push('STMT_END');
    else if (ch === ':') rawTokens.push('COLON');
    else if (ch === ',') rawTokens.push('SEP');
    else if (ch === '.') rawTokens.push('MEMBER_ACCESS');

    i++;
  }

  return rawTokens;
}

/**
 * Builds indexed structural 3-gram AST fingerprints so Jaccard set similarity
 * captures structural subtree flow rather than mere bag-of-keywords overlap.
 */
export function buildAstShingles(tokens: string[], windowSize = 3): string[] {
  if (tokens.length === 0) return [];
  if (tokens.length < windowSize) return [tokens.join(' -> ')];

  const counts = new Map<string, number>();
  const shingles: string[] = [];

  for (let i = 0; i <= tokens.length - windowSize; i++) {
    const gram = tokens.slice(i, i + windowSize).join(' -> ');
    const occurrence = (counts.get(gram) ?? 0) + 1;
    counts.set(gram, occurrence);
    // Indexing repeated structural patterns preserves multiset cardinality in set Jaccard
    shingles.push(`${gram} #${occurrence}`);
  }

  return shingles;
}

export interface AstComparisonResult {
  similarityPercent: number;
  intersectionCount: number;
  unionCount: number;
  sharedPatterns: string[];
}

export function computeAstJaccardSimilarity(tokensA: string[], tokensB: string[]): AstComparisonResult {
  const shinglesA = new Set(buildAstShingles(tokensA));
  const shinglesB = new Set(buildAstShingles(tokensB));

  if (shinglesA.size === 0 && shinglesB.size === 0) {
    return {
      similarityPercent: 0,
      intersectionCount: 0,
      unionCount: 0,
      sharedPatterns: [],
    };
  }

  const intersection: string[] = [];
  for (const s of shinglesA) {
    if (shinglesB.has(s)) {
      intersection.push(s);
    }
  }

  const unionSet = new Set([...shinglesA, ...shinglesB]);
  const similarityPercent = unionSet.size === 0
    ? 0
    : Math.round((intersection.length / unionSet.size) * 1000) / 10;

  // Deduplicate display patterns without the #occurrence suffix
  const uniqueReadablePatterns = Array.from(
    new Set(intersection.map((s) => s.replace(/ #\d+$/, '')))
  ).slice(0, 8);

  return {
    similarityPercent,
    intersectionCount: intersection.length,
    unionCount: unionSet.size,
    sharedPatterns: uniqueReadablePatterns,
  };
}

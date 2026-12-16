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
/**
 * Safe formula evaluator — no eval, no Function constructor.
 * Supports: field(), arithmetic (+,-,*,/), if(), concat(), round(), sum(), daysBetween()
 */

export interface FormulaContext {
  fields: Record<string, unknown>;
}

export interface FormulaResult {
  result: unknown;
  error?: string;
}

// ──────────────────────── Tokenizer ────────────────────────

type TokenKind =
  | 'NUMBER' | 'STRING' | 'IDENT' | 'LPAREN' | 'RPAREN'
  | 'COMMA' | 'PLUS' | 'MINUS' | 'STAR' | 'SLASH'
  | 'EQ' | 'NEQ' | 'LT' | 'LTE' | 'GT' | 'GTE'
  | 'EOF';

interface Token {
  kind: TokenKind;
  value: string;
  pos: number;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    // skip whitespace
    if (/\s/.test(expr[i])) { i++; continue; }

    // numbers
    if (/[0-9]/.test(expr[i]) || (expr[i] === '-' && /[0-9]/.test(expr[i + 1] ?? ''))) {
      let num = '';
      if (expr[i] === '-') num += expr[i++];
      while (i < expr.length && /[0-9.]/.test(expr[i])) num += expr[i++];
      tokens.push({ kind: 'NUMBER', value: num, pos: i });
      continue;
    }

    // strings
    if (expr[i] === '"' || expr[i] === "'") {
      const quote = expr[i++];
      let str = '';
      while (i < expr.length && expr[i] !== quote) {
        if (expr[i] === '\\' && i + 1 < expr.length) { i++; str += expr[i++]; }
        else str += expr[i++];
      }
      i++; // consume closing quote
      tokens.push({ kind: 'STRING', value: str, pos: i });
      continue;
    }

    // identifiers / keywords
    if (/[a-zA-Z_]/.test(expr[i])) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) ident += expr[i++];
      tokens.push({ kind: 'IDENT', value: ident, pos: i });
      continue;
    }

    // operators
    if (expr[i] === '(') { tokens.push({ kind: 'LPAREN', value: '(', pos: i++ }); continue; }
    if (expr[i] === ')') { tokens.push({ kind: 'RPAREN', value: ')', pos: i++ }); continue; }
    if (expr[i] === ',') { tokens.push({ kind: 'COMMA', value: ',', pos: i++ }); continue; }
    if (expr[i] === '+') { tokens.push({ kind: 'PLUS', value: '+', pos: i++ }); continue; }
    if (expr[i] === '*') { tokens.push({ kind: 'STAR', value: '*', pos: i++ }); continue; }
    if (expr[i] === '/') { tokens.push({ kind: 'SLASH', value: '/', pos: i++ }); continue; }
    if (expr[i] === '-') { tokens.push({ kind: 'MINUS', value: '-', pos: i++ }); continue; }
    if (expr.startsWith('!=', i)) { tokens.push({ kind: 'NEQ', value: '!=', pos: i }); i += 2; continue; }
    if (expr.startsWith('<=', i)) { tokens.push({ kind: 'LTE', value: '<=', pos: i }); i += 2; continue; }
    if (expr.startsWith('>=', i)) { tokens.push({ kind: 'GTE', value: '>=', pos: i }); i += 2; continue; }
    if (expr[i] === '<') { tokens.push({ kind: 'LT', value: '<', pos: i++ }); continue; }
    if (expr[i] === '>') { tokens.push({ kind: 'GT', value: '>', pos: i++ }); continue; }
    if (expr.startsWith('==', i)) { tokens.push({ kind: 'EQ', value: '==', pos: i }); i += 2; continue; }

    throw new Error(`Unexpected character '${expr[i]}' at pos ${i}`);
  }

  tokens.push({ kind: 'EOF', value: '', pos: i });
  return tokens;
}

// ──────────────────────── Parser / Evaluator ────────────────────────

class FormulaParser {
  private tokens: Token[];
  private pos: number;
  private ctx: FormulaContext;

  constructor(tokens: Token[], ctx: FormulaContext) {
    this.tokens = tokens;
    this.pos = 0;
    this.ctx = ctx;
  }

  private peek(): Token { return this.tokens[this.pos]; }
  private consume(): Token { return this.tokens[this.pos++]; }

  private expect(kind: TokenKind): Token {
    const tok = this.consume();
    if (tok.kind !== kind) throw new Error(`Expected ${kind}, got ${tok.kind} ('${tok.value}')`);
    return tok;
  }

  // ── Grammar: expr = comparison (lowest precedence) ──

  parse(): unknown {
    const val = this.parseAddSub();
    const tok = this.peek();
    if (tok.kind === 'EQ' || tok.kind === 'NEQ' || tok.kind === 'LT' || tok.kind === 'LTE' || tok.kind === 'GT' || tok.kind === 'GTE') {
      this.consume();
      const right = this.parseAddSub();
      return this.compare(tok.kind, val, right);
    }
    return val;
  }

  private compare(op: TokenKind, a: unknown, b: unknown): boolean {
    const na = Number(a); const nb = Number(b);
    switch (op) {
      case 'EQ':  return String(a) === String(b);
      case 'NEQ': return String(a) !== String(b);
      case 'LT':  return na < nb;
      case 'LTE': return na <= nb;
      case 'GT':  return na > nb;
      case 'GTE': return na >= nb;
      default: return false;
    }
  }

  private parseAddSub(): unknown {
    let left = this.parseMulDiv();
    while (this.peek().kind === 'PLUS' || this.peek().kind === 'MINUS') {
      const op = this.consume().kind;
      const right = this.parseMulDiv();
      if (op === 'PLUS') {
        // String concat if either side is a string
        if (typeof left === 'string' || typeof right === 'string') {
          left = String(left) + String(right);
        } else {
          left = (left as number) + (right as number);
        }
      } else {
        left = (left as number) - (right as number);
      }
    }
    return left;
  }

  private parseMulDiv(): unknown {
    let left = this.parseUnary();
    while (this.peek().kind === 'STAR' || this.peek().kind === 'SLASH') {
      const op = this.consume().kind;
      const right = this.parseUnary();
      if (op === 'STAR') left = (left as number) * (right as number);
      else {
        const rn = right as number;
        if (rn === 0) throw new Error('Division by zero');
        left = (left as number) / rn;
      }
    }
    return left;
  }

  private parseUnary(): unknown {
    if (this.peek().kind === 'MINUS') {
      this.consume();
      return -(this.parsePrimary() as number);
    }
    return this.parsePrimary();
  }

  private parsePrimary(): unknown {
    const tok = this.peek();

    if (tok.kind === 'NUMBER') {
      this.consume();
      return parseFloat(tok.value);
    }

    if (tok.kind === 'STRING') {
      this.consume();
      return tok.value;
    }

    if (tok.kind === 'LPAREN') {
      this.consume();
      const val = this.parse();
      this.expect('RPAREN');
      return val;
    }

    if (tok.kind === 'IDENT') {
      this.consume();
      const name = tok.value.toLowerCase();

      // Check if it's a function call
      if (this.peek().kind === 'LPAREN') {
        this.consume(); // consume LPAREN
        const args = this.parseArgList();
        this.expect('RPAREN');
        return this.callBuiltin(name, args);
      }

      // bare identifier — treat as boolean literal or field lookup
      if (name === 'true') return true;
      if (name === 'false') return false;
      if (name === 'null') return null;

      // look up in fields
      return this.ctx.fields[tok.value] ?? null;
    }

    throw new Error(`Unexpected token: ${tok.kind} ('${tok.value}')`);
  }

  private parseArgList(): unknown[] {
    const args: unknown[] = [];
    if (this.peek().kind === 'RPAREN') return args;
    args.push(this.parse());
    while (this.peek().kind === 'COMMA') {
      this.consume();
      args.push(this.parse());
    }
    return args;
  }

  private callBuiltin(name: string, args: unknown[]): unknown {
    switch (name) {
      case 'field': {
        const fieldName = String(args[0]);
        return this.ctx.fields[fieldName] ?? null;
      }

      case 'if': {
        if (args.length < 3) throw new Error('if() requires 3 arguments');
        return args[0] ? args[1] : args[2];
      }

      case 'concat': {
        return args.map(a => String(a ?? '')).join('');
      }

      case 'round': {
        const n = Number(args[0]);
        const decimals = args[1] !== undefined ? Number(args[1]) : 0;
        const factor = Math.pow(10, decimals);
        return Math.round(n * factor) / factor;
      }

      case 'sum': {
        // sum(a, b, ...) or sum(array)
        let items = args.flat();
        if (items.length === 1 && Array.isArray(items[0])) items = items[0] as unknown[];
        return items.reduce((acc: number, v) => acc + Number(v ?? 0), 0);
      }

      case 'min': {
        const nums = args.flat().map(v => Number(v));
        return Math.min(...nums);
      }

      case 'max': {
        const nums = args.flat().map(v => Number(v));
        return Math.max(...nums);
      }

      case 'abs': {
        return Math.abs(Number(args[0]));
      }

      case 'floor': {
        return Math.floor(Number(args[0]));
      }

      case 'ceil': {
        return Math.ceil(Number(args[0]));
      }

      case 'daysbetween': {
        const d1 = new Date(String(args[0]));
        const d2 = new Date(String(args[1]));
        const diffMs = d2.getTime() - d1.getTime();
        return Math.round(diffMs / (1000 * 60 * 60 * 24));
      }

      case 'now': {
        return new Date().toISOString();
      }

      case 'today': {
        return new Date().toISOString().split('T')[0];
      }

      case 'len':
      case 'length': {
        const val = args[0];
        if (typeof val === 'string') return val.length;
        if (Array.isArray(val)) return val.length;
        return 0;
      }

      case 'lower': return String(args[0] ?? '').toLowerCase();
      case 'upper': return String(args[0] ?? '').toUpperCase();

      case 'contains': {
        const haystack = String(args[0] ?? '');
        const needle = String(args[1] ?? '');
        return haystack.includes(needle);
      }

      default:
        throw new Error(`Unknown function: ${name}()`);
    }
  }
}

// ──────────────────────── Public API ────────────────────────

export function evaluateFormula(expression: string, context: FormulaContext): FormulaResult {
  if (!expression?.trim()) return { result: null, error: 'Empty expression' };

  // Safety: reject suspicious patterns
  const forbidden = /\b(eval|Function|require|import|process|global|window|document|__proto__|prototype)\b/;
  if (forbidden.test(expression)) {
    return { result: null, error: 'Forbidden expression' };
  }

  try {
    const tokens = tokenize(expression);
    const parser = new FormulaParser(tokens, context);
    const result = parser.parse();
    // Ensure we consumed everything
    if (parser['peek']().kind !== 'EOF') {
      return { result: null, error: 'Unexpected content after expression' };
    }
    return { result };
  } catch (err) {
    return { result: null, error: err instanceof Error ? err.message : String(err) };
  }
}

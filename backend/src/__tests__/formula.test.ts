import { evaluateFormula } from '../utils/formula';

describe('evaluateFormula', () => {
  it('evaluates arithmetic', () => {
    expect(evaluateFormula('2 + 3', { fields: {} })).toEqual({ result: 5 });
    expect(evaluateFormula('10 - 4', { fields: {} })).toEqual({ result: 6 });
    expect(evaluateFormula('3 * 4', { fields: {} })).toEqual({ result: 12 });
    expect(evaluateFormula('10 / 4', { fields: {} })).toEqual({ result: 2.5 });
  });

  it('evaluates nested arithmetic', () => {
    expect(evaluateFormula('(2 + 3) * 4', { fields: {} })).toEqual({ result: 20 });
    expect(evaluateFormula('10 / 2 + 3', { fields: {} })).toEqual({ result: 8 });
  });

  it('evaluates field() lookup', () => {
    const ctx = { fields: { cost: 50, qty: 3 } };
    expect(evaluateFormula('field("cost") * field("qty")', ctx)).toEqual({ result: 150 });
  });

  it('evaluates bare field identifiers', () => {
    const ctx = { fields: { price: 99 } };
    expect(evaluateFormula('price', ctx)).toEqual({ result: 99 });
  });

  it('evaluates if()', () => {
    expect(evaluateFormula('if(1 > 0, "yes", "no")', { fields: {} })).toEqual({ result: 'yes' });
    expect(evaluateFormula('if(0 > 1, "yes", "no")', { fields: {} })).toEqual({ result: 'no' });
  });

  it('evaluates concat()', () => {
    expect(evaluateFormula('concat("hello", " ", "world")', { fields: {} })).toEqual({ result: 'hello world' });
  });

  it('evaluates round()', () => {
    expect(evaluateFormula('round(3.567, 2)', { fields: {} })).toEqual({ result: 3.57 });
    expect(evaluateFormula('round(3.567)', { fields: {} })).toEqual({ result: 4 });
  });

  it('evaluates sum()', () => {
    expect(evaluateFormula('sum(1, 2, 3)', { fields: {} })).toEqual({ result: 6 });
  });

  it('evaluates min() and max()', () => {
    expect(evaluateFormula('min(5, 3, 8)', { fields: {} })).toEqual({ result: 3 });
    expect(evaluateFormula('max(5, 3, 8)', { fields: {} })).toEqual({ result: 8 });
  });

  it('evaluates abs()', () => {
    expect(evaluateFormula('abs(-7)', { fields: {} })).toEqual({ result: 7 });
  });

  it('evaluates floor() and ceil()', () => {
    expect(evaluateFormula('floor(3.9)', { fields: {} })).toEqual({ result: 3 });
    expect(evaluateFormula('ceil(3.1)', { fields: {} })).toEqual({ result: 4 });
  });

  it('evaluates daysBetween()', () => {
    const result = evaluateFormula('daysBetween("2024-01-01", "2024-01-08")', { fields: {} });
    expect(result).toEqual({ result: 7 });
  });

  it('evaluates lower() and upper()', () => {
    expect(evaluateFormula('lower("Hello")', { fields: {} })).toEqual({ result: 'hello' });
    expect(evaluateFormula('upper("Hello")', { fields: {} })).toEqual({ result: 'HELLO' });
  });

  it('evaluates contains()', () => {
    expect(evaluateFormula('contains("hello world", "world")', { fields: {} })).toEqual({ result: true });
    expect(evaluateFormula('contains("hello world", "xyz")', { fields: {} })).toEqual({ result: false });
  });

  it('evaluates len()', () => {
    expect(evaluateFormula('len("hello")', { fields: {} })).toEqual({ result: 5 });
  });

  it('evaluates comparison operators', () => {
    expect(evaluateFormula('5 > 3', { fields: {} })).toEqual({ result: true });
    expect(evaluateFormula('3 >= 3', { fields: {} })).toEqual({ result: true });
    expect(evaluateFormula('2 < 1', { fields: {} })).toEqual({ result: false });
    expect(evaluateFormula('2 <= 2', { fields: {} })).toEqual({ result: true });
    expect(evaluateFormula('"a" == "a"', { fields: {} })).toEqual({ result: true });
    expect(evaluateFormula('"a" != "b"', { fields: {} })).toEqual({ result: true });
  });

  it('returns error on division by zero', () => {
    const r = evaluateFormula('10 / 0', { fields: {} });
    expect(r.error).toMatch(/zero/i);
  });

  it('rejects forbidden expressions', () => {
    const r = evaluateFormula('eval("1+1")', { fields: {} });
    expect(r.error).toMatch(/forbidden/i);
  });

  it('returns null for empty expression', () => {
    const r = evaluateFormula('', { fields: {} });
    expect(r.result).toBeNull();
  });

  it('returns null for missing field', () => {
    expect(evaluateFormula('field(missing)', { fields: {} })).toEqual({ result: null });
  });

  it('returns error for unknown function', () => {
    const r = evaluateFormula('sqrt(9)', { fields: {} });
    expect(r.error).toMatch(/unknown function/i);
  });
});

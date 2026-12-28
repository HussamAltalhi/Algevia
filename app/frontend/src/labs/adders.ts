// B09: adding with gates. A ripple-carry adder is a chain of full adders; with every bit of B inverted and a first
// carry of 1 it subtracts (two's complement). The two formulas of the full adder are the ones the circuit draws.
import { evalBool, parseBool } from '../viz/models.ts';

export const HALF = { S: parseBool('A ⊕ B'), C: parseBool('AB') };
/** K is the carry that arrives, as in the lesson on logic circuits. */
export const FULL = { S: parseBool('A ⊕ B ⊕ K', 'ABK'), C: parseBool('AB + K(A ⊕ B)', 'ABK') };

export interface Place {
  a: number;
  /** the bit of B as it enters the adder: inverted when subtracting */
  b: number;
  carryIn: number;
  sum: number;
  carryOut: number;
}
export interface Ripple {
  /** from the lowest place (index 0) upwards */
  places: Place[];
  /** the `width` bits of the result as an unsigned number */
  result: number;
  carry: number;
  /** the result read in two's complement does not equal the true value */
  overflow: boolean;
}
export function ripple(a: number, b: number, width: number, subtract = false): Ripple {
  const places: Place[] = [];
  let carry = subtract ? 1 : 0;
  for (let i = 0; i < width; i++) {
    const env = { A: (a >> i) & 1, B: ((b >> i) & 1) ^ (subtract ? 1 : 0), K: carry };
    const [sum, carryOut] = [evalBool(FULL.S, env), evalBool(FULL.C, env)];
    places.push({ a: env.A, b: env.B, carryIn: carry, sum, carryOut });
    carry = carryOut;
  }
  return {
    places,
    result: places.reduce((s, p, i) => s + p.sum * 2 ** i, 0),
    carry,
    overflow: places[width - 1].carryIn !== carry,
  };
}
/** The value of a pattern of `width` bits in two's complement. */
export const signed = (v: number, width: number) => (v >= 2 ** (width - 1) ? v - 2 ** width : v);

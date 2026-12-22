import { compileCalculation } from "./calculator.ts";

export function percent(p: number, n: number) {
  return compileCalculation(`${p}% of ${n}`);
}

export function order(a: number, b: number, c: number, d: number) {
  return compileCalculation(`${a} + ${b} × ${c} − ${d}`);
}

import { compileCalculation } from "./calculator.ts";

export function sum(a: number, b: number, c: number, d: number, subtract: boolean) {
  return compileCalculation(`${a}/${b} ${subtract ? "−" : "+"} ${c}/${d}`);
}

export function product(a: number, b: number, c: number, d: number, divide: boolean) {
  return compileCalculation(`${a}/${b} ${divide ? "÷" : "×"} ${c}/${d}`);
}

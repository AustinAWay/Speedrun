import { order, percent } from "./arithmetic.ts";
import type { Problem } from "./diagnosis.ts";
import { bothSides, distribute, linear } from "./equations.ts";
import { product, sum } from "./fractions.ts";

export const skills = {
  linear: "Two-step equations",
  distribute: "Equations with parentheses",
  both: "Variables on both sides",
  add: "Add fractions",
  subtract: "Subtract fractions",
  multiply: "Multiply fractions",
  divide: "Divide fractions",
  percent: "Percent of a number",
  order: "Order of operations",
};
export type Skill = keyof typeof skills;
export const skillIds = Object.keys(skills) as Skill[];

export interface Track {
  skill: Skill;
  title: string;
  topicId: string;
  topicIds?: string[];
  atomIds: string[];
  problems: Problem[];
}

function fractions(skill: "add" | "subtract" | "multiply" | "divide", i: number) {
  const b = 2 + (i % 9);
  const d = 2 + ((b - 1 + (Math.floor(i / 9) % 8)) % 9);
  const a = 1 + (Math.floor(i / 3) % (b - 1));
  const c = 1 + (Math.floor(i / 7) % (d - 1));
  if (a * d === b * c) return null;
  if (skill === "add") return sum(a, b, c, d, false);
  if (skill === "subtract") return a * d > c * b ? sum(a, b, c, d, true) : sum(c, d, a, b, true);
  return product(a, b, c, d, skill === "divide");
}

function candidate(skill: Skill, i: number) {
  const a = 2 + (i % 7);
  const b = (i % 2 ? -1 : 1) * (2 + ((i + 2) % 8));
  const x = 2 + ((2 + 5 * i + Math.floor(i / 9)) % 11);
  switch (skill) {
    case "linear":
      return linear(a, b, x);
    case "distribute":
      return distribute(a, b, x);
    case "both":
      return bothSides(a, b, x, 2 + (i % 4));
    case "percent":
      return percent(5 + 5 * (i % 18), 20 + (Math.floor(i / 3) % 14) * 20);
    case "order":
      return order(x, a, Math.abs(b), 2 + (i % 5));
    default:
      return fractions(skill, i);
  }
}

export function generate(
  skill: Skill,
  count: number,
  exclude: (expression: string) => boolean = () => false,
) {
  const unique = new Map<string, Problem>();
  for (let i = 0; i < 720 && unique.size < count; i++) {
    const p = candidate(skill, i);
    if (!p || unique.has(p.expression) || exclude(p.expression)) continue;
    unique.set(p.expression, p);
  }
  return [...unique.values()];
}

export function demoTracks(ids = skillIds): Track[] {
  return ids.map((skill) => ({
    skill,
    title: skills[skill],
    topicId: "demo",
    atomIds: [],
    problems: generate(skill, 12),
  }));
}

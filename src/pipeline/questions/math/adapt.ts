import type { QuestionDraft } from "../types.ts";
import { order, percent } from "./arithmetic.ts";
import { type Problem, parseAnswer } from "./diagnosis.ts";
import { bothSides, distribute, linear } from "./equations.ts";
import { product, sum } from "./fractions.ts";
import type { Skill } from "./generate.ts";

interface Match {
  skill: Skill;
  problem: Problem;
}

function algebra(s: string): Match | null {
  const simple = /^(\d{1,2})x([+-]\d{1,2})=(-?\d{1,4})$/u.exec(s);
  const grouped = /^(\d{1,2})\(x([+-]\d{1,2})\)=(-?\d{1,4})$/u.exec(s);
  const both = /^(\d{1,2})x([+-]\d{1,2})=(\d{1,2})x\+(\d{1,4})$/u.exec(s);
  const match = simple ?? grouped ?? both;
  if (!match) return null;
  const k = both ? Number(both[3]) : 0;
  const a = Number(match[1]) - k;
  const b = Number(match[2]);
  const c = Number(match.at(-1));
  const x = grouped ? c / a - b : (c - b) / a;
  if (a < 2 || !b || !Number.isInteger(x) || !x || (both && !k)) return null;
  if (both) return { skill: "both", problem: bothSides(a, b, x, k) };
  if (grouped) return { skill: "distribute", problem: distribute(a, b, x) };
  return { skill: "linear", problem: linear(a, b, x) };
}

function arithmetic(s: string): Match | null {
  const pct = /^(\d{1,2})%of(\d{1,4})$/u.exec(s);
  if (pct) {
    const p = Number(pct[1]),
      n = Number(pct[2]);
    if (p && n && (p * n) % 100 === 0) return { skill: "percent", problem: percent(p, n) };
  }
  const expr = /^(\d{1,3})\+(\d{1,3})\*(\d{1,3})-(\d{1,3})$/u.exec(s);
  if (expr)
    return {
      skill: "order",
      problem: order(Number(expr[1]), Number(expr[2]), Number(expr[3]), Number(expr[4])),
    };
  const f = /^(\d{1,2})\/(\d{1,2})([+*÷-])(\d{1,2})\/(\d{1,2})$/u.exec(s);
  if (!f) return null;
  const a = Number(f[1]),
    b = Number(f[2]),
    c = Number(f[4]),
    d = Number(f[5]);
  if (!a || !c || a >= b || c >= d || b === d) return null;
  if (f[3] === "+") return { skill: "add", problem: sum(a, b, c, d, false) };
  if (f[3] === "-") return { skill: "subtract", problem: sum(a, b, c, d, true) };
  if (f[3] === "*") return { skill: "multiply", problem: product(a, b, c, d, false) };
  return { skill: "divide", problem: product(a, b, c, d, true) };
}

// Only adopt a bank question when both its complete stem and its checked key agree.
// A narrative, units, rounding requirements or extra constraints stay in the ordinary quiz.
export function adapt(draft: QuestionDraft, bankId: string) {
  if (draft.type !== "number" || draft.numberKey.unit.trim()) return null;
  const variant = draft.numberKey.variants[0];
  if (!variant) return null;
  const text = draft.stem
    .toLowerCase()
    .trim()
    .replace(/^(?:solve(?: for x)?|find x|calculate|what is|evaluate)\s*:?\s*/u, "")
    .replace(/[?.]$/u, "")
    .replaceAll("−", "-")
    .replaceAll("×", "*");
  if (/\d\s+\d/u.test(text)) return null;
  const body = text.replaceAll(/\s/gu, "");
  const match = body.includes("=") ? algebra(body) : arithmetic(body);
  if (!match || parseAnswer(String(variant.key)) !== match.problem.answer) return null;
  return { ...match, problem: { ...match.problem, bankId }, atomIds: draft.plan.atomIds };
}

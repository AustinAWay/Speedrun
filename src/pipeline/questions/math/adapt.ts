import { fillTemplate } from "../formula.ts";
import type { QuestionDraft } from "../types.ts";
import { category, compile } from "./compiler.ts";
import { parseAnswer } from "./diagnosis.ts";

function exactKey(d: QuestionDraft) {
  if (d.type === "number") {
    if (d.numberKey.unit.trim()) return null;
    return parseAnswer(String(d.numberKey.variants[0]?.key));
  }
  if (d.type === "written") return parseAnswer(d.modelAnswer, true);
  if (d.type === "choice")
    return parseAnswer(d.options.find((o) => o.id === d.key)?.text ?? "", true);
  return null;
}

// Only admit a whole mathematical stem whose independently computed key
// agrees with the approved answer. Never strip conditions, units or prose.
export function adapt(draft: QuestionDraft, bankId: string) {
  const key = exactKey(draft);
  if (key === null || draft.plan.disputed) return null;
  const text = draft.stem
    .trim()
    .replace(/^(?:solve(?: for x)?|find x|calculate|what is|evaluate)\b\s*:?\s*/iu, "")
    .replace(/[?.]$/u, "")
    .replace(/\s+for x$/iu, "");
  if (/\d\s+\d/u.test(text)) return null;
  try {
    const p = compile(text);
    if (p.answer !== key) return null;
    return { skill: category(p), problem: { ...p, bankId }, atomIds: draft.plan.atomIds };
  } catch {
    return null;
  }
}

// The bank stores additional numerical questions as substitutions, not stems.
// Rebuild each actual question and check its own key before tutoring it.
export function adaptAll(draft: QuestionDraft, bankId: string) {
  const first = adapt(draft, bankId);
  if (!first) return [];
  const matches = [first];
  if (draft.type === "number") {
    const { template, variants } = draft.numberKey;
    for (const [i, v] of variants.entries()) {
      if (!i) continue;
      const stem = fillTemplate(template, v.givens);
      const candidate = adapt(
        { ...draft, stem, numberKey: { ...draft.numberKey, variants: [v] } },
        bankId,
      );
      if (candidate)
        matches.push({ ...candidate, problem: { ...candidate.problem, variant: i + 1 } });
    }
  }
  return matches;
}

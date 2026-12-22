import type { QuestionDraft, QuestionTopic } from "../types.ts";
import { adapt } from "./adapt.ts";
import { generate, type Skill, skills, type Track } from "./generate.ts";

const operators = [
  ["add", /\b(?:add|adding|addition|sum)\b/u],
  ["subtract", /\b(?:subtract|subtracting|subtraction|difference)\b/u],
  ["multiply", /\b(?:multiply|multiplying|multiplication|product)\b/u],
  ["divide", /\b(?:divide|dividing|division|quotient)\b/u],
] as const;

export function matchSkills(label: string): Skill[] {
  const text = label.toLowerCase().replaceAll(/[-‐‑–]/gu, " ");
  if (
    /\b(?:quadratic|systems?|inequalities|exponential|polynomial|graphing|slope|rational expressions?|mixed numbers?)\b/u.test(
      text,
    )
  )
    return [];
  if (
    /\b(?:linear|two step|solv\w*)\b.*\bequations?\b|\bequations?\b.*\b(?:parentheses|both sides|distribution)\b/u.test(
      text,
    )
  ) {
    return equationSkills(text);
  }
  if (/\bfractions?\b/u.test(text)) {
    if (
      /\b(?:like|same|equal|common) denominators?\b/u.test(text) &&
      !/\b(?:unlike|different|find\w*|least)\b/u.test(text)
    )
      return [];
    return operators.filter(([, re]) => re.test(text)).map(([skill]) => skill);
  }
  if (
    /\b(?:percent(?:age)?s? of (?:a |the )?(?:number|quantity|amount|whole|value)|find\w* (?:a |the )?percent(?:age)? of)\b/u.test(
      text,
    )
  )
    return ["percent"];
  if (/\b(?:order of operations|pemdas|bodmas)\b/u.test(text)) return ["order"];
  return [];
}

export function mathTracks(
  topics: readonly QuestionTopic[],
  drafts: readonly QuestionDraft[],
  reserved: (expression: string) => boolean,
  inBank: (expression: string) => boolean,
) {
  const result = new Map<Skill, Track>();
  const bank = drafts
    .map((d, i) => adapt(d, `b${i + 1}`))
    .filter((q) => q !== null)
    .filter((q) => !reserved(q.problem.expression));
  for (const topic of topics) {
    const claims = topic.atoms.filter((a) => a.kind !== "misconception" && a.status !== "disputed");
    if (!claims.length) continue;
    const label = [topic.name, topic.learnerCan].join(". ");
    const items = bank.filter((q) => q.atomIds.some((id) => claims.some((c) => c.id === id)));
    for (const skill of new Set([...items.map((q) => q.skill), ...matchSkills(label)])) {
      if (result.has(skill)) continue;
      const existing = items.filter((q) => q.skill === skill).map((q) => q.problem);
      const adopted = new Map(existing.map((q) => [q.expression, q]));
      const extra = generate(
        skill,
        12 - adopted.size,
        (text) => adopted.has(text) || reserved(text) || inBank(text),
      );
      const problems = [...adopted.values(), ...extra];
      if (!problems.length) continue;
      result.set(skill, {
        skill,
        title: skills[skill],
        topicId: topic.id,
        atomIds: claims.map((a) => a.id),
        problems,
      });
    }
  }
  return [...result.values()];
}

function equationSkills(text: string): Skill[] {
  if (/\b(?:one step|single step|fractions?|decimals?|two variables)\b/u.test(text)) return [];
  if (/\b(?:variables?|unknowns?|x|terms?) on both sides\b/u.test(text)) return ["both"];
  if (/\b(?:distribut\w*|parentheses|brackets)\b/u.test(text)) return ["distribute"];
  if (/\b(?:linear|two step)\b/u.test(text)) return ["linear"];
  return [];
}

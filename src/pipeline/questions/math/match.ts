import type { QuestionDraft, QuestionTopic } from "../types.ts";
import { adaptAll } from "./adapt.ts";
import { variants } from "./compiler.ts";
import { generate, type Skill, skills, type Track } from "./generate.ts";
import { probeSources } from "./probe.ts";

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
    .flatMap((d, i) => adaptAll(d, `b${i + 1}`))
    .filter((q) => !reserved(q.problem.expression));
  for (const topic of topics) {
    const claims = topic.atoms.filter((a) => a.kind !== "misconception" && a.status !== "disputed");
    if (!claims.length) continue;
    const label = [topic.name, topic.learnerCan].join(". ");
    const items = bank.filter((q) => q.atomIds.some((id) => claims.some((c) => c.id === id)));
    for (const skill of new Set([...items.map((q) => q.skill), ...matchSkills(label)])) {
      const existing = items.filter((q) => q.skill === skill).map((q) => q.problem);
      const track = result.get(skill) ?? {
        skill,
        title: skills[skill],
        topicId: topic.id,
        atomIds: [],
        problems: [],
      };
      const adopted = new Map([...track.problems, ...existing].map((q) => [q.expression, q]));
      track.topicIds = [...new Set([...(track.topicIds ?? []), topic.id])];
      track.atomIds = [...new Set([...track.atomIds, ...claims.map((a) => a.id)])];
      track.problems = [...adopted.values()];
      result.set(skill, track);
    }
  }
  const tracks = [...result.values()];
  for (const track of tracks) completeTrack(track, reserved, inBank);
  return tracks.filter((t) => t.problems.length);
}

function completeTrack(t: Track, reserved: (e: string) => boolean, inBank: (e: string) => boolean) {
  const used = new Set(t.problems.map((p) => p.expression));
  const blocked = (s: string) => used.has(s) || reserved(s) || inBank(s);
  const seed = t.problems[0];
  if (seed && t.problems.length < 12) {
    const extra = variants(seed, 12 - t.problems.length, blocked);
    t.problems.push(...extra);
    for (const p of extra) used.add(p.expression);
  }
  if (!seed) t.problems.push(...generate(t.skill, 12, blocked));
  for (const q of t.problems) used.add(q.expression);
  for (const q of t.problems) q.probeSources = probeSources(q, blocked);
  if (seed && t.skill === "linear") t.title = "Linear equations";
}

function equationSkills(text: string): Skill[] {
  if (/\b(?:one step|single step|fractions?|decimals?|two variables)\b/u.test(text)) return [];
  if (/\b(?:variables?|unknowns?|x|terms?) on both sides\b/u.test(text)) return ["both"];
  if (/\b(?:distribut\w*|parentheses|brackets)\b/u.test(text)) return ["distribute"];
  if (/\b(?:linear|two step)\b/u.test(text)) return ["linear"];
  return [];
}

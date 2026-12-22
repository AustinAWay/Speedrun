import { feedback } from "./coaching.ts";
import { type Problem, parseAnswer, type Route } from "./diagnosis.ts";
import { confirmed, type Feedback } from "./feedback.ts";
import { checkWork } from "./work.ts";

export interface Paper {
  lines: string[];
  draft: string;
  assisted: boolean;
  revealed: boolean;
  hint: number;
  issue: Feedback | null;
  code: string;
  done: boolean;
}

export function blank(): Paper {
  return {
    lines: [],
    draft: "",
    assisted: false,
    revealed: false,
    hint: 0,
    issue: null,
    code: "",
    done: false,
  };
}

function append(p: Problem, paper: Paper, entries: string[]) {
  for (const text of entries) {
    if (!text) continue;
    const algebra = p.ask === "Solve for x";
    const line = algebra && parseAnswer(text) !== null ? `x = ${text}` : text;
    paper.lines.push(line);
  }
}

function discardFirst(paper: Paper) {
  paper.draft = paper.draft.split("\n").slice(1).join("\n");
}

export function choose(p: Problem, paper: Paper, index: number) {
  const r = paper.issue?.options?.[index];
  if (!r) return;
  paper.code = r.code;
  if (r.before?.length) append(p, paper, r.before);
  paper.issue = { ...confirmed(r), location: paper.lines.length + 1 };
  discardFirst(paper);
  paper.hint = 0;
}

// A small repair has its own answer space. Only a fully verified corrected
// line may enter the main notebook. Never insert the final answer for a hint.
export function repair(p: Problem, paper: Paper, value: string) {
  const r = paper.issue?.match;
  if (!r?.focus || parseAnswer(value) !== r.focus.value) return false;
  let body = "Now use that result to fix the line in your work.";
  const fix = r.correction;
  if (r.code === "combine-both" || r.code === "keep-left" || r.code === "keep-right")
    body = `Use ${r.focus.value} as the denominator. Rewrite both fractions, then enter the whole expression.`;
  if (
    fix &&
    p.ask === "Solve for x" &&
    r.focus.value === p.answer &&
    checkWork(p, fix).kind === "complete" &&
    !paper.draft.includes("\n")
  ) {
    paper.draft = fix;
    submit(p, paper);
    return true;
  }
  if (fix && checkWork(p, fix).kind === "continue" && p.ask === "Solve for x") {
    append(p, paper, [fix]);
    body = "That fixes this step. Continue from the checked line.";
    if (paper.draft.trim()) discardFirst(paper);
  }
  paper.issue = { title: "That part is correct", body, corrected: true };
  return true;
}

function issue(
  p: Problem,
  paper: Paper,
  lines: string[],
  result: Extract<ReturnType<typeof checkWork>, { kind: "wrong" | "invalid" }>,
) {
  const i = result.line - 1;
  const location = paper.lines.length + result.line;
  append(p, paper, lines.slice(0, i));
  const bad = lines[i] ?? "";
  paper.draft = lines.slice(i).join("\n");

  if (result.kind === "invalid") {
    paper.issue = { title: "Check the notation", body: result.reason, location };
    return;
  }
  paper.assisted = true;
  const note = feedback(p, paper.lines, bad, result.value, result.reason);
  paper.issue = { ...note, location };
  if (note.code) paper.code = note.code;
}

export function submit(p: Problem, paper: Paper) {
  if (paper.done) return;
  const text = paper.draft.trim();
  const lines = text.split(/\r?\n/u).map((x) => x.trim());
  const result = checkWork(p, text, paper.lines.at(-1));
  paper.issue = null;
  paper.hint = 0;
  if (result.kind === "invalid" || result.kind === "wrong") return issue(p, paper, lines, result);
  append(p, paper, lines);
  paper.draft = "";
  paper.done = result.kind === "complete";
}

export function revise(paper: Paper, index: number) {
  if (paper.done || !paper.lines[index]) return;
  const tail = paper.lines.splice(index);
  paper.draft = [...tail, paper.draft].filter(Boolean).join("\n");
  paper.issue = null;
  paper.hint = 0;
}

export function routeLabel(r: Route) {
  const from = r.before?.at(-1);
  if (from) return `${from} → ${r.line}`;
  return r.line;
}

import { type Problem, parseAnswer, type Route } from "./diagnosis.ts";
import type { Feedback } from "./feedback.ts";
import {
  type Book,
  freshSet,
  practiceSet,
  type RecordBook,
  type Section,
  start,
} from "./practice.ts";
import type { Paper } from "./tutor.ts";
import { checkWork } from "./work.ts";

function limited(text: unknown) {
  return typeof text === "string" && text.length <= 2000;
}
function validRoute(r: Route, p: Problem) {
  if (![r.code, r.line, r.answer, r.repair].every(limited)) return false;
  if (r.focus && (!limited(r.focus.prompt) || !limited(r.focus.value))) return false;
  if (r.correction && !limited(r.correction)) return false;
  if (r.before && (!Array.isArray(r.before) || !r.before.every(limited))) return false;
  const lines = r.before ?? [];
  const check = checkWork(p, [...lines, r.line].join("\n"));
  return check.kind === "wrong" && check.line === lines.length + 1 && check.value === r.answer;
}

function validIssue(f: Feedback, p: Problem) {
  if (!limited(f.title) || !limited(f.body)) return false;
  if (f.trial && (!limited(f.trial) || parseAnswer(f.trial) === null)) return false;
  if (f.options && (!Array.isArray(f.options) || !f.options.every((r) => validRoute(r, p))))
    return false;
  return !f.match || validRoute(f.match, p);
}

function validPaper(paper: Paper, p: Problem | undefined) {
  if (!paper || typeof paper.draft !== "string" || paper.draft.length > 10000) return false;
  if (!Array.isArray(paper.lines) || paper.lines.length > 100 || !paper.lines.every(limited))
    return false;
  if (![paper.done, paper.revealed, paper.assisted].every((v) => typeof v === "boolean"))
    return false;
  if (!Number.isInteger(paper.hint) || paper.hint < 0 || paper.hint > 3 || !limited(paper.code))
    return false;
  if (!p) return !paper.done && !paper.lines.length;
  if (paper.issue && !validIssue(paper.issue, p)) paper.issue = null;
  return checkedLines(paper, p);
}

function checkedLines(paper: Paper, p: Problem) {
  let from = p.expression,
    complete = false;
  for (const line of paper.lines) {
    const result = checkWork(p, line, from);
    if (result.kind !== "complete" && result.kind !== "continue") return false;
    from = line;
    complete = result.kind === "complete";
  }
  return !paper.done || complete;
}

function validRecord(record: RecordBook, track: Section, demo: boolean) {
  const { queue, round, results } = record;
  if (
    !Number.isSafeInteger(round) ||
    round < 0 ||
    round > 100000 ||
    ((!demo || track.custom) && round)
  )
    return false;
  if (
    !Array.isArray(queue) ||
    new Set(queue).size !== queue.length ||
    queue.some((i) => !Number.isInteger(i) || !track.problems[i])
  )
    return false;
  if (!Array.isArray(results) || results.length + queue.length !== track.problems.length)
    return false;
  if (results.some((r) => !["solo", "guided", "shown"].includes(r))) return false;
  if (round) track.problems = freshSet(track, round);
  for (const [key, paper] of Object.entries(record.paused)) {
    const n = Number(key);
    if (!queue.includes(n) || n === queue[0] || !validPaper(paper, track.problems[n])) return false;
  }
  const id = queue[0];
  return validPaper(record.paper, id === undefined ? undefined : track.problems[id]);
}

export function restore(tracks: Section[], raw: string | null, demo: boolean): Book {
  if (!raw) return start(tracks);
  try {
    const saved: Book = JSON.parse(raw);
    const copies = tracks.map((t) => ({ ...t }));
    if (demo && saved.custom) copies.push(practiceSet(saved.custom));
    if (!Number.isInteger(saved.current) || !copies[saved.current]) return start(tracks);
    if (!Array.isArray(saved.records) || saved.records.length !== copies.length)
      return start(tracks);
    for (const [i, t] of copies.entries()) {
      const record = saved.records[i];
      if (!record || !validRecord(record, t, demo)) return start(tracks);
    }
    tracks.splice(0, tracks.length, ...copies);
    return saved;
  } catch {
    return start(tracks);
  }
}

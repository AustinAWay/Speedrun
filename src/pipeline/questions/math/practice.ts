import { category, compile, variants } from "./compiler.ts";
import { followup, type Problem } from "./diagnosis.ts";
import { generate, type Track } from "./generate.ts";
import { blank, type Paper } from "./tutor.ts";

export type Section = Pick<Track, "title" | "skill" | "problems"> & { custom?: boolean };
interface Prompts {
  tracks: {
    title: string;
    skill: Track["skill"];
    problems: Pick<Problem, "expression" | "probeSources">[];
  }[];
  key: string;
  demo: boolean;
}

export function loadPrompts(raw: string) {
  const { tracks: prompts, key, demo }: Prompts = JSON.parse(raw);
  const tracks: Section[] = prompts.map((t) => ({
    ...t,
    problems: t.problems.map((p) => ({ ...compile(p.expression), ...p })),
  }));
  return { tracks, key, demo };
}

export interface RecordBook {
  queue: number[];
  results: ("solo" | "guided" | "shown")[];
  paper: Paper;
  paused: Record<number, Paper>;
  round: number;
}
export interface Book {
  current: number;
  records: RecordBook[];
  custom?: string;
}

export function practiceSet(text: string): Section {
  const first = compile(text);
  const extra = variants(first, 4, () => false);
  return {
    title: "Your problem",
    skill: category(first),
    custom: true,
    problems: [first, ...extra],
  };
}

function sequence(items: Problem[]) {
  return items.map((_, i) => i);
}
export function newRound(t: Section, round = 0): RecordBook {
  return { queue: sequence(t.problems), results: [], paper: blank(), paused: {}, round };
}

export function start(tracks: Section[]): Book {
  return { current: 0, records: tracks.map((t) => newRound(t)) };
}

export function current(book: Book, tracks: Section[]) {
  const record = book.records[book.current],
    track = tracks[book.current];
  if (!record || !track) throw new Error("Unknown skill");
  const id = record.queue[0];
  return {
    record,
    track,
    paper: record.paper,
    problem: id === undefined ? null : track.problems[id],
  };
}

function resume(r: RecordBook) {
  const id = r.queue[0];
  r.paper = (id === undefined ? undefined : r.paused[id]) ?? blank();
  if (id !== undefined) delete r.paused[id];
}

export function skip(r: RecordBook) {
  if (r.queue.length < 2 || r.paper.done) return;
  const id = r.queue.shift();
  if (id === undefined) return;
  r.paused[id] = r.paper;
  r.queue.push(id);
  resume(r);
}

export function advance(record: RecordBook, track: Section) {
  const { paper, queue } = record;
  if (!paper.done || !queue.length) return;
  record.results.push(paper.revealed ? "shown" : paper.assisted ? "guided" : "solo");
  queue.shift();
  const index = followup(
    queue.map((i) => {
      const p = track.problems[i];
      if (!p) throw new Error("Missing problem");
      return p;
    }),
    paper.code,
  );
  if (index > 0) {
    const [next] = queue.splice(index, 1);
    if (next !== undefined) queue.unshift(next);
  }
  resume(record);
}

export function count(r: RecordBook) {
  return r.results.length + Number(r.paper.done);
}

export function freshSet(track: Section, round: number) {
  const n = track.problems.length;
  const all = generate(track.skill, n * (round + 1));
  return sequence(track.problems).map((i) => {
    const q = all[(n * round + i) % all.length];
    if (!q) throw new Error("Empty generator");
    return q;
  });
}

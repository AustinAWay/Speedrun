import { custom } from "./custom.ts";
import { focusEditor, notebook } from "./notebook.ts";
import {
  advance,
  count,
  current,
  freshSet,
  loadPrompts,
  newRound,
  type RecordBook,
  type Section,
  skip,
  start,
} from "./practice.ts";
import { visual } from "./replay.ts";
import { restore } from "./restore.ts";
import { submit } from "./tutor.ts";
import { button, el, id, row } from "./ui.ts";

const { tracks, key, demo } = loadPrompts(id("data").textContent ?? "");
const initial = tracks.map((t) => ({ ...t }));
function read() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
let book = restore(tracks, read(), demo);
const drawer = document.querySelector("dialog");
if (!drawer) throw new Error("No skill menu");

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(book));
    id("saved").textContent = "Saved on this device";
  } catch {
    id("saved").textContent = "Saved for this tab only";
  }
}

function skills() {
  const body = id("body");
  body.replaceChildren();
  id("dialog-title").textContent = "Choose a skill";
  const signs = {
    linear: "x",
    both: "=",
    distribute: "( )",
    add: "+",
    subtract: "−",
    multiply: "×",
    divide: "÷",
    percent: "%",
    order: "±",
  };
  for (const [i, t] of tracks.entries()) {
    const record = book.records[i];
    if (!record) continue;
    const b = button(
      "",
      () => {
        drawer?.close();
        book.current = i;
        paint();
      },
      "skill",
    );
    b.setAttribute("aria-current", String(i === book.current));
    b.append(
      el("span", signs[t.skill]),
      el("span", t.title),
      el("small", `${count(record)}/${t.problems.length}`),
    );
    body.append(b);
  }
  drawer?.showModal();
}

function guide() {
  id("dialog-title").textContent = "How to enter math";
  id("body").replaceChildren(
    el(
      "p",
      "Try a single step, a final answer, or paste several lines. Press Enter to check and Shift + Enter for a new line.",
    ),
    el("h3", "Equations"),
    el(
      "p",
      "Keep the two sides equal. Write an equation like 5x = 15 or enter the value of x. A note under each checked equation shows one way to obtain it from the previous line.",
    ),
    el("h3", "Calculations"),
    el(
      "p",
      "Each line should have the value of the full expression. You can use 1/2, 0.5, or a mixed number like 1 1/2. For division use parentheses around each fraction.",
    ),
    el("h3", "Change your work"),
    el(
      "p",
      "Tap the pencil beside any checked line to edit it and the steps below. If you miss a problem, the tutor will keep the steps you got right.",
    ),
  );
  drawer?.showModal();
}

function resetConfirm() {
  id("dialog-title").textContent = "Clear this practice set?";
  id("body").replaceChildren(
    el("p", "This removes all your answers and progress for these skills from this browser."),
    row(
      button("Cancel", progress, "secondary"),
      button(
        "Clear progress",
        () => {
          tracks.splice(0, tracks.length, ...initial.map((t) => ({ ...t })));
          book = start(tracks);
          drawer?.close();
          paint();
        },
        "danger",
      ),
    ),
  );
}

function breakdown(record: RecordBook) {
  const entries = record.results.slice();
  if (record.paper.done)
    entries.push(record.paper.revealed ? "shown" : record.paper.assisted ? "guided" : "solo");
  const solo = entries.filter((type) => type === "solo").length;
  const shown = entries.filter((type) => type === "shown").length;
  return { solo, guided: entries.length - shown - solo, shown };
}

function progress() {
  id("dialog-title").textContent = "My progress";
  const body = id("body");
  body.replaceChildren(
    el(
      "p",
      "Independent solves count when you finish without a correction, hint or interactive aid.",
    ),
  );
  for (const [i, record] of book.records.entries()) {
    const t = tracks[i];
    if (!t || !count(record)) continue;
    const { solo, guided, shown } = breakdown(record);
    body.append(
      el("strong", t.title),
      el("p", `${solo} independent · ${guided} with help · ${shown} solutions viewed`),
    );
  }
  if (!book.records.some((r) => count(r)))
    body.append(el("p", "Finish your first problem to see your results."));
  body.append(el("hr"), button("Clear progress", resetConfirm, "danger"));
  drawer?.showModal();
}

function header(track: Section, r: RecordBook) {
  const total = book.records.reduce((sum, t) => sum + count(t), 0);
  id("total").textContent = total ? `${total} solved` : "My progress";
  id("progress-button").setAttribute("aria-label", `My progress, ${total} solved`);
  id("subject").textContent = {
    linear: "Algebra",
    distribute: "Algebra",
    both: "Algebra",
    add: "Fractions",
    subtract: "Fractions",
    multiply: "Fractions",
    divide: "Fractions",
    order: "Arithmetic",
    percent: "Percentages",
  }[track.skill];
  id("title").textContent = track.title;
  if (track.custom && r.results.length) id("title").textContent = "Similar problems";
  progressBar(track, r);
}
function progressBar(track: Section, r: RecordBook) {
  const bar = id("progress");
  bar.replaceChildren();
  id("count").textContent = r.queue.length
    ? `Problem ${r.results.length + 1} of ${track.problems.length}`
    : "Set complete";
  for (const [i] of track.problems.entries()) {
    const s = segment(r, i);
    bar.append(el("span", "", s));
  }
  const skipButton = id("skip");
  skipButton.hidden = r.queue.length < 2 || r.paper.done;
  skipButton.onclick = () => {
    skip(r);
    paint();
  };
}

function summary(track: Section, r: RecordBook) {
  const { solo, guided, shown } = breakdown(r);
  id("problem").replaceChildren(
    el("h2", "Set complete"),
    el("p", `${solo} independent · ${guided} with help · ${shown} solutions viewed`),
  );
  id("work").replaceChildren();
  id("coach").replaceChildren();
  id("editor").replaceChildren(
    button(
      demo && !track.custom ? "New problems" : "Repeat this set",
      () => {
        const round = demo && !track.custom ? r.round + 1 : 0;
        if (round) track.problems = freshSet(track, round);
        book.records[book.current] = newRound(track, round);
        paint();
      },
      "primary",
    ),
    button("Choose a skill", skills),
  );
  id("model").hidden = true;
  id("editor").querySelector("button")?.focus({ preventScroll: true });
}

function paint(focus = false) {
  const { record, track, paper, problem: p } = current(book, tracks);
  header(track, record);
  save();
  if (!p) return summary(track, record);
  const next = () => {
    advance(record, track);
    paint(true);
  };
  notebook({ p, paper, next, last: record.queue.length === 1, save, update: () => paint(true) });
  const model = id("model");
  model.hidden = false;
  visual(model, p, paper, track.custom ? "Explore the calculation" : track.title, () => {
    if (!paper.done) {
      paper.assisted = true;
      save();
    }
  });
  if (focus) focusEditor(paper);
}

if (demo) {
  id("own").hidden = false;
  id("own").onclick = () =>
    custom(drawer, (track, work) => {
      const problem = track.problems[0];
      if (!problem) return;
      book.custom = problem.expression;
      book.current = initial.length;
      tracks[book.current] = track;
      const r = newRound(track);
      book.records[book.current] = r;
      if (work.trim()) {
        r.paper.draft = work;
        submit(problem, r.paper);
      }
      paint(true);
    });
}
id("guide").onclick = guide;
id("browse").onclick = skills;
id("progress-button").onclick = progress;
id("close").onclick = () => drawer.close();
drawer.onclick = (event) => {
  if (event.target !== drawer) return;
  const b = drawer.getBoundingClientRect();
  if (
    event.clientX < b.left ||
    event.clientX > b.right ||
    event.clientY < b.top ||
    event.clientY > b.bottom
  )
    drawer.close();
};
paint();

function segment(r: RecordBook, i: number) {
  const result = r.results[i];
  const active = i === r.results.length;
  const mark = r.paper.done && active ? (r.paper.assisted ? "guided" : "solo") : result;
  return mark === "solo" ? "passed" : mark ? "assisted" : active ? "current" : "";
}

import { assist, solution } from "./coach-panel.ts";
import type { Problem } from "./diagnosis.ts";
import { equivalentMove } from "./proof.ts";
import { type Paper, revise, submit } from "./tutor.ts";
import { arrow, bulb, button, edit, el, icon, id, math, row, tick } from "./ui.ts";

interface Lesson {
  p: Problem;
  paper: Paper;
  update: () => void;
  save: () => void;
  next: () => void;
  last: boolean;
}

function checked(lesson: Lesson) {
  const { p, paper, update } = lesson;
  const work = id("work");
  work.replaceChildren();
  const written = math(p.expression);
  if (p.expression.length > 16) written.classList.add("long");
  id("problem").replaceChildren(el("h2", p.ask), written);
  for (const [i, text] of paper.lines.entries()) {
    const line = el("div", "", "checked");
    const check = icon(tick);
    check.setAttribute("aria-hidden", "false");
    check.setAttribute("aria-label", "Correct step");
    check.setAttribute("role", "img");
    const step = el("div", "", "line-detail");
    step.append(math(text));
    if (p.ask === "Solve for x") {
      const prior = paper.lines[i - 1] ?? p.expression;
      const note = equivalentMove(prior, text);
      if (note) step.append(el("small", note));
    }
    line.append(check, step);
    if (!paper.done) {
      const change = button("", () => {
        revise(paper, i);
        update();
      });
      change.append(icon(edit));
      change.title = `Edit line ${i + 1}`;
      change.setAttribute("aria-label", change.title);
      line.append(change);
    }
    work.append(line);
  }
}

function tools(area: HTMLTextAreaElement, algebra: boolean) {
  const bar = el("div", "", "tools");
  const keys = algebra ? ["x", "=", "+", "−", "/", "(", ")"] : ["+", "−", "×", "÷", "/", "(", ")"];
  for (const key of keys) {
    const insert = button(key, () => {
      area.setRangeText(key, area.selectionStart, area.selectionEnd, "end");
      area.focus();
      area.dispatchEvent(new Event("input"));
    });
    insert.setAttribute("aria-label", `Insert ${key}`);
    insert.onmousedown = (e) => e.preventDefault();
    bar.append(insert);
  }
  bar.append(el("small", "Enter to check"));
  return bar;
}

function hints({ paper, update }: Lesson) {
  const label =
    ["Get a hint", "More help", "Show solution", "Hide solution"][paper.hint] ?? "Get a hint";
  const b = button(
    label,
    () => {
      paper.assisted = true;
      paper.hint = (paper.hint + 1) % 4;
      paper.revealed ||= paper.hint === 3;
      paper.issue = null;
      update();
    },
    "hint",
  );
  b.prepend(icon(bulb));
  return b;
}

function input(lesson: Lesson) {
  const { p, paper, save } = lesson;
  const area = el("textarea");
  area.id = "answer";
  area.maxLength = 1515;
  area.rows = Math.min(8, paper.draft.split("\n").length);
  area.value = paper.draft;
  area.spellcheck = false;
  area.autocomplete = "off";
  area.autocapitalize = "off";
  area.enterKeyHint = "go";
  area.placeholder =
    p.ask === "Solve for x" ? "An equation or a value for x" : "An expression or a number";
  area.setAttribute("aria-describedby", "coach");
  if (paper.issue && !paper.issue.corrected && paper.draft)
    area.setAttribute("aria-invalid", "true");
  area.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      area.form?.requestSubmit();
    }
  };
  area.oninput = () => {
    paper.draft = area.value;
    area.removeAttribute("aria-invalid");
    area.rows = Math.min(8, area.value.split("\n").length);
    save();
  };
  return area;
}

function editForm(lesson: Lesson) {
  const { p, paper, update } = lesson;
  const form = el("form");
  const label = el(
    "label",
    paper.lines.length ? "Your next step or answer" : "Your first step or answer",
  );
  label.htmlFor = "answer";
  const area = input(lesson);
  const send = el("button", "Check", "primary");
  send.type = "submit";
  send.append(icon(arrow));
  const actions = row(hints(lesson), send);
  actions.className = "actions";
  form.append(label, area, tools(area, p.ask === "Solve for x"), actions);
  form.onsubmit = (e) => {
    e.preventDefault();
    paper.draft = area.value;
    submit(p, paper);
    update();
  };
  id("editor").replaceChildren(form);
}

function success({ p, paper, last, next }: Lesson) {
  const status = el("div", "", "feedback success");
  const congratulation = paper.revealed
    ? "Solution reviewed"
    : paper.assisted
      ? "Correct. Try the next one on your own."
      : "Correct!";
  status.append(el("h3", congratulation));
  if (p.ask === "Solve for x") status.append(el("p", `Both sides match when x = ${p.answer}.`));
  else status.append(el("p", `Your answer is equivalent to ${p.answer}.`));
  id("coach").replaceChildren(status);
  const advance = button(last ? "See results" : "Next problem", next, "primary");
  advance.append(icon(arrow));
  advance.id = "next";
  id("editor").replaceChildren(solution(p), advance);
}

export function notebook(lesson: Lesson) {
  checked(lesson);
  if (lesson.paper.done) return success(lesson);
  assist(lesson);
  editForm(lesson);
}

export function focusEditor(paper: Paper) {
  const area = document.querySelector<HTMLTextAreaElement>("#answer");
  const target =
    document.querySelector<HTMLInputElement>("#repair") ??
    area ??
    document.querySelector<HTMLButtonElement>("#next");
  target?.focus({ preventScroll: true });
  if (area && paper.issue) area.setSelectionRange(0, area.value.split("\n")[0]?.length ?? 0);
  const anchor = paper.issue || paper.hint ? id("coach") : target;
  if (
    anchor &&
    (anchor.getBoundingClientRect().top < 8 ||
      anchor.getBoundingClientRect().bottom > innerHeight - 8)
  ) {
    anchor.scrollIntoView({ block: "center" });
  }
}

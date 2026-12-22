import { practiceSet, type Section } from "./practice.ts";
import { button, el, id } from "./ui.ts";

const examples = [
  ["3(x − 2) + 5 = 2x + 9", "6"],
  ["5(2x − 3) + 1 = 3x + 7", "10x − 14 = 3x + 7\n7x − 14 = 7\n7x = −7\nx = −1"],
  ["(1/2 + 1/3) × 15", "6"],
];

function sample(input: HTMLTextAreaElement, work: HTMLTextAreaElement) {
  const samples = el("div", "", "samples");
  samples.append(el("h3", "Try an example"));
  for (const [i, example] of examples.entries()) {
    const [problem, steps] = example;
    if (!problem || !steps) continue;
    const tryThis = button("", () => {
      input.value = problem;
      work.value = steps;
      work.focus();
    });
    tryThis.append(
      el("strong", ["A wrong answer", "Four lines of work", "A fraction inside a product"][i]),
      el("span", problem),
    );
    samples.append(tryThis);
  }
  return samples;
}

function field(key: string, title: string, hint: string, lines: number) {
  const label = el("label", title),
    area = el("textarea");
  area.id = key;
  label.htmlFor = key;
  area.rows = lines;
  area.spellcheck = false;
  area.autocapitalize = "off";
  area.placeholder = hint;
  area.maxLength = lines === 1 ? 96 : 1515;
  return { label, area };
}

export function custom(dialog: HTMLDialogElement, open: (track: Section, steps: string) => void) {
  id("dialog-title").textContent = "Try your own problem";
  const form = el("form", "", "custom");
  const given = field("given", "Problem", "3(x − 2) + 5 = 2x + 9", 1);
  const steps = field(
    "attempt",
    "Your work or answer (optional)",
    "Enter an answer or paste your steps",
    3,
  );
  const problem = given.area,
    work = steps.area;
  given.area.required = true;
  const run = el("button", "Check my work", "primary");
  run.type = "submit";
  const error = el("div", "", "warning");
  error.setAttribute("role", "alert");
  const note = el(
    "p",
    "Use an equation in x or a calculation with numbers, fractions or percentages. Everything runs on this device.",
  );
  form.append(given.label, problem, steps.label, work, error, run);
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      const track = practiceSet(problem.value);
      dialog.close();
      open(track, work.value);
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : "Check the problem.";
      problem.focus();
    }
  };
  id("body").replaceChildren(note, form, sample(problem, work));
  dialog.showModal();
  problem.focus();
}

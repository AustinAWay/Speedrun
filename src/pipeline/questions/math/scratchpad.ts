import type { Problem } from "./diagnosis.ts";
import type { checkWork } from "./work.ts";

type Check = ReturnType<typeof checkWork>;
interface Ports {
  check: typeof checkWork;
  done: () => void;
  hint: () => void;
  back: () => void;
  panel: HTMLElement;
  button: (label: string, run: () => void, style?: string) => HTMLButtonElement;
}

function report(problem: Problem, feedback: HTMLElement, r: Check) {
  if (r.kind === "continue") {
    feedback.textContent =
      problem.ask === "Solve for x"
        ? "These lines preserve the solution. Now isolate x."
        : "These lines have the right value. Finish with a number or fraction.";
    return;
  }
  if (r.kind === "complete") return;
  const line = r.line === 1 ? "Line 1" : `Line ${r.line} · Everything above it checks out.`;
  const reason = document.createElement("p");
  reason.textContent = r.reason;
  feedback.replaceChildren(line, reason);
}

export function scratchpad(problem: Problem, ports: Ports) {
  const { panel, button } = ports;
  const label = document.createElement("label");
  label.htmlFor = "work";
  label.textContent =
    problem.ask === "Solve for x"
      ? "Write one equation per line. Finish with x = your answer."
      : "Write one expression per line. Use / for fractions and decimals for percentages.";
  const area = document.createElement("textarea");
  area.rows = 4;
  area.maxLength = 1515;
  area.id = "work";
  area.spellcheck = false;
  const feedback = document.createElement("div");
  feedback.className = "work-feedback";
  const check = button("Check my lines", () => {
    const r = ports.check(problem, area.value);
    if (r.kind === "complete") return ports.done();
    report(problem, feedback, r);
  });
  area.oninput = () => feedback.replaceChildren();
  panel.replaceChildren(
    label,
    area,
    feedback,
    check,
    button("Walk through the steps", ports.hint, "link"),
    button("Back to answer box", ports.back, "link"),
  );
  area.focus({ preventScroll: true });
}

export function renderExpression(target: HTMLElement, expression: string) {
  target.replaceChildren();
  for (const piece of expression.split(/(\d+\/\d+)/u)) {
    if (!piece.includes("/")) {
      target.append(piece);
      continue;
    }
    const fraction = document.createElement("span");
    fraction.className = "fraction";
    const [top, bottom] = piece.split("/");
    const n = document.createElement("span");
    const d = document.createElement("span");
    n.textContent = top ?? "";
    d.textContent = bottom ?? "";
    fraction.append(n, d);
    fraction.setAttribute("role", "math");
    fraction.setAttribute("aria-label", `${top} over ${bottom}`);
    target.append(fraction);
  }
}

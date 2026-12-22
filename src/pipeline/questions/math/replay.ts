import { finish } from "./algebra.ts";
import type { Problem, Route } from "./diagnosis.ts";
import { illustration } from "./illustration.ts";
import { equivalentMove } from "./proof.ts";
import type { Paper } from "./tutor.ts";
import { button, el, math, row } from "./ui.ts";

function part(label: string, text: string, state: string) {
  const item = el("div", "", `move ${state}`);
  item.append(el("strong", label), math(text));
  return item;
}
function trail(p: Problem, paper: Paper, r: Route) {
  const path = el("div", "", "trail");
  const start = paper.lines.at(-1) ?? p.expression;
  const confirmed = paper.issue?.match;
  path.append(part(paper.lines.length ? "Last checked line" : "Start", start, "start"));
  if (!confirmed) {
    let from = start;
    for (const line of r.before ?? []) {
      const label = p.ask === "Solve for x" ? equivalentMove(from, line) : "Equivalent step";
      path.append(part(label, line, "ok"));
      from = line;
    }
  }
  path.append(
    part(p.ask === "Solve for x" ? "Solution changes here" : "Value changes here", r.line, "fault"),
  );
  if (p.ask === "Solve for x") {
    consequence(path, r);
  } else path.append(part("Result", r.answer, "end"));
  return path;
}

function trace(root: HTMLElement, p: Problem, paper: Paper, routes: Route[]) {
  let current = 0;
  const prev = button("←", () => draw(current - 1));
  const next = button("→", () => draw(current + 1));
  prev.setAttribute("aria-label", "Previous path");
  next.setAttribute("aria-label", "Next path");
  const marker = el("strong");
  const bar = row(prev, marker, next);
  bar.classList.add("pager");
  const paths = el("div");
  paths.setAttribute("aria-live", "polite");
  function draw(n: number) {
    const r = routes[n];
    if (!r) return;
    current = n;
    prev.disabled = n === 0;
    next.disabled = n === routes.length - 1;
    marker.textContent = `Path ${current + 1} of ${routes.length}`;
    paths.replaceChildren(trail(p, paper, r));
  }
  const total = paper.issue?.search;
  const title = paper.issue?.match ? "Trace the mistake" : "A possible path";
  root.append(el("h2", title));
  if (routes.length > 1) root.append(bar);
  root.append(paths);
  if (total)
    root.append(
      el(
        "p",
        `${routes.length} of ${total} tested paths led here. Only your work can confirm the method.`,
      ),
    );
  draw(0);
}

export function visual(
  root: HTMLElement,
  p: Problem,
  paper: Paper,
  title: string,
  help: () => void,
) {
  const { issue, done } = paper;
  const routes = issue?.options ?? (issue?.match ? [issue.match] : []);
  let showPath = routes.length > 0;
  const toggle = button(
    "",
    () => {
      showPath = !showPath;
      draw();
      toggle.focus({ preventScroll: true });
    },
    "test",
  );
  function draw() {
    root.replaceChildren();
    if (showPath) trace(root, p, paper, routes);
    else illustration(root, p, title, done ? p.answer : (issue?.trial ?? null), done, help);
    if (routes.length) {
      toggle.textContent = showPath
        ? p.ask === "Solve for x"
          ? "Try the balance scale"
          : "Explore the model"
        : "Trace the answer";
      root.append(toggle);
    }
  }
  draw();
}

function consequence(path: HTMLElement, r: Route) {
  const end = `x = ${r.answer}`;
  for (const step of finish(r.line).steps.slice(0, 3)) {
    if (step.line === end || step.line === r.line) continue;
    path.append(
      part(step.why.startsWith("Expand") ? "Combine like terms" : step.why, step.line, "after"),
    );
  }
  if (r.line !== end) path.append(part("Result", end, "end"));
}

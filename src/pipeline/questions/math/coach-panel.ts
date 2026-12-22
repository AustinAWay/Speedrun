import { hint } from "./coaching.ts";
import type { Problem, Route } from "./diagnosis.ts";
import type { Feedback } from "./feedback.ts";
import { narrow, type Probe, separate } from "./probe.ts";
import { choose, type Paper, repair, routeLabel } from "./tutor.ts";
import { button, el, id, math } from "./ui.ts";

interface Card {
  p: Problem;
  paper: Paper;
  update: () => void;
}

export function solution(p: Problem, open = false) {
  const details = el("details", "", "solution");
  details.open = open;
  const list = el("ol");
  for (const s of p.steps) list.append(el("li", s.why));
  details.append(el("summary", "Worked solution"), list, el("p", p.alternative));
  return details;
}

function options(card: Card, block: HTMLElement, items: Route[]) {
  const { p, paper, update } = card;
  const more = el("details", "", "more");
  more.append(el("summary", `See ${items.length - 3} more paths`));
  for (const [i, r] of items.entries()) {
    const route = button(
      routeLabel(r),
      () => {
        choose(p, paper, i);
        update();
      },
      "route",
    );
    if (i < 3) block.append(route);
    else more.append(route);
  }
  if (items.length > 3) block.append(more);
  if (!paper.issue?.probed && !paper.lines.length && new Set(items.map((r) => r.code)).size > 1) {
    const test = separate(p, items);
    if (test)
      block.append(
        button("Unsure? Try a quick check", () => probeForm(card, block, test), "probe"),
      );
  }
  block.append(
    button(
      "I used another method",
      () => {
        paper.issue = {
          title: "Show your work",
          body: "Enter the line before your answer. I’ll check it against the problem.",
        };
        paper.draft = paper.draft.split("\n").slice(1).join("\n");
        update();
      },
      "plain",
    ),
  );
}

function probeForm(card: Card, block: HTMLElement, test: Probe) {
  const form = el("form", "", "mini"),
    label = el("label", "Your answer");
  const input = el("input");
  input.id = "probe";
  label.htmlFor = input.id;
  input.maxLength = 80;
  input.autocomplete = "off";
  const submit = el("button", "Compare", "secondary");
  submit.type = "submit";
  const status = el("p");
  status.setAttribute("role", "status");
  form.append(label, input, submit, status);
  form.onsubmit = (event) => {
    event.preventDefault();
    const issue = card.paper.issue;
    if (!issue) return;
    const result = narrow(issue, test, input.value);
    if (!result) {
      status.textContent = "Enter a number or a fraction.";
      input.select();
      return;
    }
    card.paper.issue = result;
    card.update();
  };
  block.replaceChildren(
    el("h3", "One quick check"),
    el(
      "p",
      "Use the same method on this problem. The possible mistakes now give different answers.",
    ),
    math(test.expression),
    form,
    button("Back to my work", card.update, "plain"),
  );
  input.focus();
}

function quickCheck(card: Card, block: HTMLElement, r: Route) {
  const { p, paper, update } = card;
  if (!r.focus) return;
  const form = el("form", "", "mini");
  const label = el("label", r.focus.prompt);
  label.htmlFor = "repair";
  const input = el("input");
  input.id = "repair";
  input.autocomplete = "off";
  input.maxLength = 80;
  input.placeholder = "Your answer";
  const check = el("button", "Check step", "secondary");
  check.type = "submit";
  const message = el("p");
  message.setAttribute("role", "status");
  form.append(label, input, check, message);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (repair(p, paper, input.value)) return update();
    message.textContent = "Check this calculation once more. You can keep working below.";
    input.select();
  };
  block.append(form);
}

function draw(card: Card, info: Feedback) {
  const block = el("div", "", info.corrected ? "feedback success" : "feedback");
  if (
    info.location &&
    !info.options &&
    (card.paper.lines.length || card.paper.draft.includes("\n"))
  ) {
    block.append(el("div", `Line ${info.location}`, "location"));
  }
  block.append(el("h3", info.title));
  if (info.evidence) block.append(el("p", info.evidence, "evidence"));
  block.append(el("p", info.body));
  if (info.options) options(card, block, info.options);
  if (info.match) quickCheck(card, block, info.match);
  return block;
}

export function assist(card: Card) {
  const { p, paper } = card;
  const panel = id("coach");
  panel.replaceChildren();
  if (paper.hint) {
    if (paper.hint === 3) return panel.append(solution(p, true));
    const tip = el("div", "", "feedback tip");
    tip.append(
      el("h3", paper.hint === 1 ? "A hint" : "Try this move"),
      el("p", hint(p, paper.lines, paper.hint)),
    );
    panel.append(tip);
    return;
  }
  if (paper.issue) panel.append(draw(card, paper.issue));
}

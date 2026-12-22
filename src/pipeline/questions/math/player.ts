import type { Problem, Route } from "./diagnosis.ts";
import type { Track } from "./generate.ts";

// The HTML exporter bundles this module with diagnosis.ts. Type-only bindings stay local.
declare function diagnose(
  p: Problem,
  text: string,
): ReturnType<typeof import("./diagnosis.ts").diagnose>;
declare function parseAnswer(text: string, equation?: boolean): string | null;
declare const followup: typeof import("./diagnosis.ts").followup;
declare const renderExpression: typeof import("./scratchpad.ts").renderExpression;
declare const checkWork: typeof import("./work.ts").checkWork;
declare const scratchpad: typeof import("./scratchpad.ts").scratchpad;

function element(tag: string, text = "", className = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

function byId(id: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error("Missing player element");
  return el;
}

function button(text: string, action: () => void, style = "primary") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = style;
  el.textContent = text;
  el.onclick = action;
  return el;
}

function position<T>(array: T[], index: number) {
  const item = array[index];
  if (!item) throw new Error("Missing exercise");
  return item;
}

const tracks: Track[] = JSON.parse(byId("data").textContent ?? "[]");
const sessions = tracks.map((t) => ({
  pending: [...t.problems],
  solved: 0,
  independent: 0,
  assisted: false,
  focus: "",
}));
let active = 0;
const session = () => position(sessions, active);
const track = () => position(tracks, active);
const current = () => position(session().pending, 0);
const panel = byId("panel");
const card = byId("card");

function sidebar() {
  const nav = byId("skills");
  nav.replaceChildren();
  for (const [i, t] of tracks.entries()) {
    const { solved } = position(sessions, i);
    const el = button(
      "",
      () => {
        if (i !== active) {
          active = i;
          show();
        }
      },
      "skill",
    );
    el.setAttribute("aria-current", i === active ? "true" : "false");
    el.append(
      element("span", solved === t.problems.length ? "✓" : String(i + 1).padStart(2, "0"), "index"),
      element("span", t.title),
      element("small", `${solved}/${t.problems.length}`),
    );
    nav.append(el);
  }
  const total = sessions.reduce((s, t) => s + t.solved, 0);
  byId("total").textContent = `${total} solved`;
  const select = byId("mobile") as HTMLSelectElement;
  select.replaceChildren(...tracks.map((t, i) => new Option(t.title, String(i))));
  select.selectedIndex = active;
  select.onchange = () => {
    active = select.selectedIndex;
    show();
  };
}

function explain(p: Problem) {
  const details = document.createElement("details");
  details.append(element("summary", "See the full solution"));
  const list = element("ol");
  for (const s of p.steps) list.append(element("li", s.why));
  details.append(list);
  return details;
}

function entry(label: string, submit: (value: string) => void, cta: string, eq = false) {
  const form = document.createElement("form");
  const field = element("label", label);
  field.setAttribute("for", "answer");
  const row = element("div", "", "row");
  const input = document.createElement("input");
  input.id = "answer";
  input.maxLength = 80;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = eq ? "x = ?" : "Your answer";
  input.setAttribute("aria-describedby", "format");
  const send = button(cta, () => {});
  send.type = "submit";
  const help = element("small", "Enter a number, exact decimal or fraction.", "format");
  help.id = "format";
  form.onsubmit = (e) => {
    e.preventDefault();
    if (parseAnswer(input.value, eq) === null) {
      help.textContent = "Try a number like −2, 0.5, 1/2 or 1 1/2. A denominator cannot be zero.";
      help.className = "error";
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    submit(input.value.trim());
  };
  row.append(input, send);
  form.append(field, row, help);
  panel.append(form);
  input.focus({ preventScroll: true });
}

function advance() {
  const s = session();
  const target = s.focus;
  const i = followup(s.pending, target);
  if (i > 0) {
    const next = position(s.pending, i);
    s.pending.splice(i, 1);
    s.pending.unshift(next);
  }
  s.assisted = false;
  show();
}

function success(p: Problem) {
  const s = session();
  s.solved++;
  if (!s.assisted) s.independent++;
  s.pending.shift();
  const wasAssisted = s.assisted;
  s.assisted = false;
  sidebar();
  const message = wasAssisted ? "You worked it out." : "That’s right.";
  panel.replaceChildren(
    element("h2", `${message}  ${p.answer}`),
    element("p", p.alternative),
    explain(p),
  );
  const next = button(s.pending.length ? "Next problem →" : "See results →", advance);
  panel.append(next);
  next.focus({ preventScroll: true });
}

function guided(index: number, note = "") {
  const p = current();
  const s = position(p.steps, index);
  session().assisted = true;
  const final = index === p.steps.length - 1;
  panel.replaceChildren(element("div", `Step ${index + 1} of ${p.steps.length}`, "eyebrow"));
  if (note) panel.append(element("p", note, "note"));
  for (const prev of p.steps.slice(0, index)) panel.append(element("p", prev.why, "previous"));
  entry(
    s.prompt,
    (value) => {
      if (parseAnswer(value, final && p.ask === "Solve for x") !== s.value) {
        guided(index, `Check this step. ${s.why}`);
      } else if (final) success(p);
      else guided(index + 1);
    },
    "Check step",
    final && p.ask === "Solve for x",
  );
  panel.append(button("Show this step", () => guided(index, s.why), "link"));
}

function confirmRoutes(value: string, routes: Route[]) {
  panel.replaceChildren(
    element("h2", "Which line matches your work?"),
    element(
      "p",
      routes.length > 1
        ? `Several paths lead to ${value}. Choose the one you used.`
        : `This is one way to get ${value}. Is it yours?`,
    ),
  );
  for (const r of routes) {
    panel.append(
      button(
        r.line,
        () => {
          session().focus = r.code;
          guided(r.step, r.repair);
        },
        "choice",
      ),
    );
  }
  panel.append(button("I did something else · walk me through it", () => guided(0), "link"));
  panel.querySelector("button")?.focus({ preventScroll: true });
}

function check(value: string) {
  const result = diagnose(current(), value);
  if (result.kind === "correct") return success(current());
  session().assisted = true;
  if (result.kind === "check") return confirmRoutes(value, result.candidates);
  guided(0, `I can’t tell how you got ${value}. Let’s check one step at a time.`);
}

function complete() {
  const s = session();
  card.hidden = true;
  byId("count").textContent = "Complete";
  panel.replaceChildren(
    element("h2", "Skill complete!"),
    element("p", `${s.independent} solved independently · ${s.solved - s.independent} with help`),
  );
  const next = sessions.findIndex((t) => t.pending.length > 0);
  if (next >= 0)
    panel.append(
      button("Next skill →", () => {
        active = next;
        show();
      }),
    );
  panel.append(
    button(
      "Practice again",
      () => {
        s.pending = [...track().problems];
        s.solved = 0;
        s.independent = 0;
        s.assisted = false;
        s.focus = "";
        show();
      },
      "link",
    ),
  );
}

function show() {
  sidebar();
  const s = session();
  const t = track();
  byId("title").textContent = t.title;
  const bar = byId("progress");
  bar.replaceChildren(
    ...t.problems.map((_, i) =>
      element("span", "", i < s.solved ? "done" : i === s.solved ? "now" : ""),
    ),
  );
  if (!s.pending.length) return complete();
  const p = current();
  card.hidden = false;
  byId("ask").textContent = p.ask;
  renderExpression(byId("expression"), p.expression);
  byId("count").textContent = `Problem ${s.solved + 1} / ${t.problems.length}`;
  panel.replaceChildren();
  if (s.focus && p.routes.some((r) => r.code === s.focus))
    panel.append(element("p", "Try the same step with new numbers.", "note"));
  s.focus = "";
  entry("Your answer", check, "Check answer →", p.ask === "Solve for x");
  panel.append(
    button(
      "Check my work",
      () =>
        scratchpad(p, {
          check: (q, text) => {
            const r = checkWork(q, text);
            if (r.kind === "wrong") session().assisted = true;
            return r;
          },
          done: () => success(p),
          hint: () => guided(0),
          back: show,
          panel,
          button,
        }),
      "link",
    ),
  );
  panel.append(button("Help me start", () => guided(0), "link"));
}
show();

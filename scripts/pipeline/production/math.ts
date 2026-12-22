import { hiddenQuestions, questionKey } from "../../../src/pipeline/goal/depth/holdout.ts";
import type { GoalOutput } from "../../../src/pipeline/goal/goal.ts";
import { mathTracks } from "../../../src/pipeline/questions/math/match.ts";
import { mathPage } from "../../../src/pipeline/questions/math/page.ts";
import type { QuestionDraft, QuestionTopic } from "../../../src/pipeline/questions/types.ts";

function blocked(reserved: readonly string[]) {
  const normalized = reserved.map((text) => ({ text: normalize(text) }));
  const hidden = hiddenQuestions(normalized);
  const keys = normalized.map(({ text }) => questionKey(text));
  return (expression: string) => {
    const plain = normalize(expression);
    const key = questionKey(plain);
    return hidden(plain) || keys.some((k) => k.includes(key));
  };
}

export async function publishMath(
  output: GoalOutput,
  topics: readonly QuestionTopic[],
  reserved: readonly string[],
  drafts: readonly QuestionDraft[],
) {
  const tracks = mathTracks(topics, drafts, blocked(reserved), blocked(drafts.map((d) => d.stem)));
  if (!tracks.length) return;
  output.write("lesson.math.json", { format: "math-practice-v2", tracks });
  output.writeText("lesson.math.html", await mathPage(tracks));
  const count = tracks.reduce((s, t) => s + t.problems.length, 0);
  output.log(`math: ${count} interactive problems for ${tracks.length} skills in lesson.math.html`);
}

function normalize(text: string) {
  return text.replaceAll("−", "-").replaceAll("×", "*").replaceAll("÷", "/");
}

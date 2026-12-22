import { mkdirSync, writeFileSync } from "node:fs";
import { demoTracks, skillIds, type Track } from "../../src/pipeline/questions/math/generate.ts";
import { mathPage } from "../../src/pipeline/questions/math/page.ts";
import { practiceSet } from "../../src/pipeline/questions/math/practice.ts";

function build(names: string[]): Track[] {
  if (names[0] === "--problem") {
    const { skill, title, problems } = practiceSet(names.slice(1).join(" "));
    return [{ skill, title, problems, topicId: "custom", atomIds: [] }];
  }
  const ids = skillIds.filter((id) => !names.length || names.includes(id));
  if (names.some((name) => !ids.some((id) => id === name)))
    throw new Error(
      `Select skills from ${skillIds.join(", ")} or pass --problem followed by a quoted problem.`,
    );
  return demoTracks(ids);
}

const tracks = build(process.argv.slice(2));
mkdirSync(".storage", { recursive: true });
writeFileSync(".storage/math.html", await mathPage(tracks, true));
writeFileSync(
  ".storage/math.json",
  JSON.stringify({ format: "math-practice-v2", tracks }, null, 2),
);
const count = tracks.reduce((n, track) => n + track.problems.length, 0);
console.log(
  `Open .storage/math.html for ${count} offline practice problems. Inspect their paths in .storage/math.json.`,
);

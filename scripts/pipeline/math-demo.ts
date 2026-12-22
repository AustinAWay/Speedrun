import { mkdirSync, writeFileSync } from "node:fs";
import { demoTracks, skillIds } from "../../src/pipeline/questions/math/generate.ts";
import { mathPage } from "../../src/pipeline/questions/math/page.ts";

const names = process.argv.slice(2);
const ids = skillIds.filter((id) => !names.length || names.includes(id));
if (names.some((name) => !ids.some((id) => id === name)))
  throw new Error(`Select skills from ${skillIds.join(", ")}`);
const tracks = demoTracks(ids);
mkdirSync(".storage", { recursive: true });
writeFileSync(".storage/math.html", mathPage(tracks));
console.log(`Open .storage/math.html to practice ${tracks.length} skills offline.`);

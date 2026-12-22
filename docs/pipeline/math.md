# Math practice

Build with Node.js 24. The generated practice page runs in a browser without a server, an API key or a network connection.

```sh
pnpm install --frozen-lockfile
pnpm math
```

Open `.storage/math.html`. Pick a skill or choose **Try your own**. The default set starts with 12 exercises in each of nine skills. Run `pnpm math linear add percent` for a subset. To generate practice from a new problem, run the following command.

```sh
pnpm math --problem "3(x - 2) + 5 = 2x + 9"
```

The command writes a fresh HTML page and a companion `.storage/math.json` with worked steps, exact answers and error paths. It generates up to four additional problems by changing numbers in the original, solving each variant again and rejecting invalid or repeated answers.

## Try three cases

| Given | Enter | What happens |
| --- | --- | --- |
| `3(x − 2) + 5 = 2x + 9` | `6` | The tutor proposes `3x − 2 + 5 = 2x + 9`. Confirm it and try the smaller calculation `3 × (−2)`. The corrected line goes back into your work. |
| `2x + 4 = 12` | `8` | Three paths fit. Choose **Unsure? Try a quick check**. On `2x + 4 = 14`, a sign error gives `9` and stopping before division gives `10`. These possibilities depend on repeating the same mistake. |
| `(1/2 + 1/3) × 15` | `6` | One possible path is to add the numerators and denominators inside the parentheses. The tutor asks how to cut the fractions into equal pieces. |

For `5(2x − 3) + 1 = 3x + 7`, paste these four lines into the work box.

```text
10x − 14 = 3x + 7
7x − 14 = 7
7x = −7
x = 3
```

The first two lines check out. Line 3 changes the solution. Even though the final answer happens to be correct, the tutor keeps the valid work and stops at line 3. With only `x = 3`, it would give credit.

Press Enter to check a line and Shift + Enter to add another. Use the pencil to edit a checked line. **Skip for now** preserves unfinished work. **My progress** separates independent solves, assisted solves and viewed solutions for the current sets. Hints, corrections and interacting with a visual aid count as assistance. Answers, drafts and the most recent custom set stay in browser storage when available. Otherwise they last for the tab. Clear them from **My progress**.

## What the engine can establish

- The [parser](../../src/pipeline/questions/math/syntax.ts) retains both written operands and exact rational values. It accepts signed numbers, decimals, fractions, parentheses, percentages and equations in one variable. Mixed numbers work as standalone answers. Use parentheses around fractional coefficients, as in `(1/2)x`. The input bounds are 96 characters per problem, 18 numbers with up to 9 digits per part, and 15 lines of work of up to 100 characters each. Student text never executes as JavaScript.
- The [line checker](../../src/pipeline/questions/math/work.ts) checks the value of each full calculation, or the unique solution of each affine equation. To explain an equivalent equation, the [proof routine](../../src/pipeline/questions/math/proof.ts) derives a nonzero scale from the two net x coefficients. After scaling, the same expression must have been added on each side. That gives one valid explanation even when a student skips several steps.
- The [algebra search](../../src/pipeline/questions/math/algebra.ts) explores legal intermediate states, including collecting terms in different orders and dividing early. The [expansion rules](../../src/pipeline/questions/math/expansion.ts) operate on written subexpressions. The [calculation search](../../src/pipeline/questions/math/calculator.ts) explores up to 20 evaluation states and rewrites an operation inside its enclosing expression. A candidate path has a valid prefix, one erroneous move, a resulting value and a correction. The search restarts from the latest verified line.
- A final answer only constrains possible paths. The [quick check](../../src/pipeline/questions/math/probe.ts) considers up to 16 nearby problems. It offers one only when every candidate error type survives and their predicted answer sets are disjoint. A new answer can narrow the suggestions. The student still confirms a method or enters a different line. An unrecognized answer receives a check or a request for work.
- The system cannot infer an unobserved thought process. Multiple errors can cancel, and some mistakes give the same number on every variant. The current solver excludes nonlinear equations, variable denominators, systems, inequalities, equations without a unique solution, prose problems and unit conversion. A question that merely has the same answer as another can still be mathematically equivalent in the supported domain.

## Generate alongside a course

Run the ordinary question stage. This example uses the configured paid model services and stops before speech generation.

```sh
pnpm run pipeline --goal "Solve two-step linear equations in one variable" \
  --live --questions --stop-after questions --out .storage/algebra
pnpm run pipeline --inspect .storage/algebra --verify
```

After the approved bank passes coverage checks, the [exporter](../../scripts/pipeline/production/math.ts) attaches linked exercises to matching topics. It recognizes complete, unitless mathematical stems when the independently computed answer matches the approved numeric, written or choice key exactly. Additional numeric variants are reconstructed from the bank template and checked individually. Unsupported questions stay in the ordinary bank.

English objectives can also trigger generated exercises for two-step equations, distribution, variables on both sides, the four fraction operations, percentages and order of operations. Generated exercises and potential quick checks are screened against reserved questions, in-lesson cues and existing bank prompts. The text filter cannot identify every mathematical paraphrase.

| Output | Use |
| --- | --- |
| `lesson.math.html` | Offline practice with local compilation, grading, visual models and corrections |
| `lesson.math.json` | `math-practice-v2` with topic, atom and bank links, variant numbers, steps, exact keys, paths and screened quick-check inputs |

The original bank, quiz, script, narration and video formats remain unchanged. Nonmatching runs produce no math files. Supplied-course and resumed-script modes still skip the question bank. The offline page computes its answers locally and is suitable for practice. Use a separate secure assessment for grading.

## Reproduce the checks

| Command | What it measures |
| --- | --- |
| `pnpm math:audit` | Replays every generated path, checks the first invalid line and implied wrong answer, and verifies the proposed correction. |
| `pnpm math:probes` | Tests where a second question separates every competing error type under the same-method assumption. |
| `pnpm math:benchmark 11000 731` | Tests the tutor on independent synthetic transcripts. The arguments are sample count and seed. |
| `pnpm math:browser` | Tests custom input, ambiguity, repairs, storage failures, mobile layouts, visual aids and all 108 default exercises in offline Chromium. Install with `pnpm exec playwright install chromium` or set `CHROMIUM_PATH`. |
| `pnpm check` | Runs repository type checks, lint and tests. |

The catalog audit replayed **66,262** paths across **2,966** generated problems. Among 33,427 distinct pairs of problem and wrong answer, 12,162 had multiple paths. In 5,065 cases the paths involved different error types. A second problem separated those types in 1,592 cases. In the remaining 3,473 cases the tutor asks for work or a matching step.

The [independent fixtures](../../scripts/pipeline/math-challenges.ts) build attempts with integer arithmetic and import no tutor code. Seed 731 produced 11,000 distinct problems, each with a valid transcript and one with an inserted mistake. Nine groups of 1,000 target modeled mistakes. Another 1,000 introduce an arithmetic slip outside the rules and 1,000 deliberately return to the correct answer after a wrong step.

The checker accepted all 11,000 clean transcripts and stopped at the first invalid line on all 11,000 altered transcripts. With only the final answer, 5,161 cases had multiple candidate paths and all 1,000 deliberately correct endings passed. Two unmodeled slips even matched a single unrelated path. This is why a unique candidate still requires confirmation. These engineered cases measure software behavior. They establish neither the frequency of real mistakes nor any learning gain.

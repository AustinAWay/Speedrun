# Math practice

Run `pnpm math` on Node 24 and open `.storage/math.html`. You can also run `node scripts/pipeline/math-demo.ts` directly without installing dependencies. The demo includes 12 problems per skill. To choose a subset, run `pnpm math linear add percent`.

## Try two paths to the same answer

For **2x + 4 = 12**, enter **8**. Select the line you used.

| Selected work | What to check | Next task |
| --- | --- | --- |
| 2x = 12 + 4 | Adding 4 on the right fails to cancel the constant on the left. | Find the value of 2x. |
| 2x = 8, so x = 8 | The subtraction was correct. Two copies of x have value 8. | Find the value of one copy. |

An answer only narrows down the possibilities. You can reject every suggestion and work through the problem. When available, the next exercise separates the confirmed error from other modeled errors that could produce the same answer.

Choose **Check my work** to enter your own steps. Try these lines.

```text
2x = 8
x = 8
x = 4
```

The checker flags line 2 even though the final answer is correct. It also accepts dividing first, such as `x + 2 = 6` followed by `x = 4`.

- The answer box accepts integers, exact decimals, fractions and mixed numbers. For equations you can type `x = 4` or just `4`.
- The work box accepts one linear equation or numerical expression per line. For a calculation, keep each line equal to the original value. Use parentheses around fractions in a quotient and decimals for percentages. Each of up to 15 lines can contain 100 characters.
- The checker compares the solution or value of each line. It cannot tell what happened inside a skipped step, prove the reasoning behind equal values or infer every possible mistake. A correct final answer alone receives credit.
- Progress lasts until the page reloads. Checking runs locally and sends no answers to a server. The exported practice page contains its keys, so use it for study rather than a secure exam.

## Generate alongside a course

Use the normal question stage. This live example uses the configured paid model services and stops before speech.

```sh
pnpm run pipeline --goal "Solve two-step linear equations in one variable" \
  --live --questions --stop-after questions --out .storage/algebra
pnpm run pipeline --inspect .storage/algebra --verify
```

Once the ordinary question bank passes coverage checks, the [exporter](../../scripts/pipeline/production/math.ts) looks for supported English topic names and learner objectives. It also recognizes simple unitless numerical bank questions whose checked key exactly matches the computed answer. An accepted bank problem carries its original `bankId`. Extra exercises come from deterministic templates. The exporter screens expressions against reserved questions, in-lesson cues and the bank. This text check cannot detect every mathematical paraphrase.

Supported tracks produce two extra files in the run directory.

| File | Contents |
| --- | --- |
| `lesson.math.html` | Offline student practice including local answer checking |
| `lesson.math.json` | Topic and atom links, exercises, checkpoints, candidate errors, feedback and answers |

The original quiz, lesson, narration and video formats stay unchanged. A run without matching material produces no math files. The supplied-course and resumed-script modes skip the question bank as before.

| Skill IDs | Generated problems |
| --- | --- |
| `linear`, `distribute`, `both` | Two-step linear equations, equations with parentheses, variables on both sides |
| `add`, `subtract`, `multiply`, `divide` | Arithmetic with two positive proper fractions with different denominators |
| `percent` | A percentage of a whole number |
| `order` | Addition, multiplication and subtraction in one expression |

## Verify coverage

Run `pnpm math:audit`. The [audit](../../scripts/pipeline/math-audit.ts) enumerates the generator's finite set, parses each displayed mathematical line separately from the template formulas and checks that the tutor includes its matching route. The catalog has 2,966 distinct problems and 17,955 modeled wrong paths across 38 error codes. Of the 17,174 distinct pairs of problem and wrong answer, 679 have multiple modeled paths. These counts measure generated cases. Real student diagnostic accuracy and learning gains remain unmeasured.

Run `pnpm check` for the standard suite, including the audit. For an offline browser test, install Chromium with `pnpm exec playwright install chromium` or set `CHROMIUM_PATH` to a local executable. Run `pnpm math:browser` to exercise both layouts, the work checker, corrections and all 108 demo problems.

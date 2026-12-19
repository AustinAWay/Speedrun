import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { z } from "zod";
import { env } from "../../../src/framework/env.ts";
import { runFfmpeg } from "../../../src/pipeline/audio/process.ts";
import { readJsonFile } from "../../../src/pipeline/run/json-file.ts";
import { course, simulate, workspace } from "./exchange.test-support.ts";
import { answers } from "./goal.test-support.ts";
import { inspectProduction, locateProduction } from "./inspect.ts";
import { runProduction } from "./produce.ts";

const posted = z.object({
  model: z.string(),
  instructions: z.string(),
  input: z.array(z.object({ content: z.array(z.object({ text: z.string() })) })),
  tools: z.array(z.object({ name: z.string() })).optional(),
  store: z.literal(false),
});

const key = (system: string, user: string) =>
  JSON.stringify([system, user]).replaceAll(/untrusted-[0-9a-f]{24}/gu, "untrusted");

async function courseReplies() {
  const { root, dir, requests } = await simulate();
  const responses = new Map<string, unknown>();
  for (const req of requests) {
    const reply = readJsonFile(join(dir, "exchange", req.responseFile));
    responses.set(key(req.system, req.user), z.object({ result: z.unknown() }).parse(reply).result);
  }
  return { root, responses };
}

function chatResponse(raw: unknown, responses: Map<string, unknown>) {
  const { model, instructions, input, tools } = posted.parse(raw);
  const result = responses.get(key(instructions, input[0]?.content[0]?.text ?? ""));
  if (!result) throw new Error(`Missing response for ${instructions.slice(0, 64)}`);
  const output = tools
    ? [{ type: "function_call", name: tools[0]?.name, arguments: JSON.stringify(result) }]
    : [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: typeof result === "string" ? result : JSON.stringify(result),
            },
          ],
        },
      ];
  return Response.json({
    status: "completed",
    model,
    output,
    usage: { input_tokens: 120, output_tokens: 80, cost_in_nano_usd: 1_000_000 },
  });
}

async function mockApi(responses: Map<string, unknown>) {
  const wav = await runFfmpeg([
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=220:duration=21",
    "-f",
    "wav",
    "-",
  ]);
  const paths: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer grok-test-only");
    const raw: unknown = JSON.parse(String(init.body));
    paths.push(url);
    if (url === "https://api.grok.com/v1/responses") return chatResponse(raw, responses);
    expect(url).toBe("https://api.grok.com/v1/tts");
    const { text } = z.object({ text: z.string(), voice_id: z.literal("eve") }).parse(raw);
    const chars = [...text];
    const dt = 21 / chars.length;
    return Response.json({
      audio: wav.toString("base64"),
      audio_timestamps: {
        graph_chars: chars,
        graph_times: chars.map((_, i) => [i * dt, (i + 1) * dt]),
      },
    });
  });
  return paths;
}

function selectGrok() {
  const saved = { ...env };
  onTestFinished(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    Object.assign(env, saved);
  });
  vi.stubEnv("XAI_API_KEY", "grok-test-only");
  vi.stubEnv("XAI_VOICE", undefined);
  Object.assign(env, { MODEL_DRIVER: "grok", XAI_API_KEY: process.env.XAI_API_KEY });
}

it("charges once for the web search when starting from a learning goal", async () => {
  selectGrok();
  const root = workspace();
  const functions = new Map([
    ["classify_goal", answers.get("classifier")],
    ["course_brief", answers.get("scoper")],
    ["draft_outline", answers.get("outliner")],
    ["prerequisites", answers.get("prerequisite planning")],
  ]);
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toBe("https://api.grok.com/v1/responses");
    const { model, tools } = z
      .object({
        model: z.literal("grok-4.7"),
        tools: z.tuple([z.object({ type: z.string(), name: z.string().optional() })]),
      })
      .parse(JSON.parse(String(init.body)));
    const { type, name } = tools[0];
    calls.push(name ?? type);
    const search = type === "web_search";
    const hits = [{ title: "Reading maps", url: "https://example.org/maps" }];
    const result = search
      ? { type: "message", content: [{ type: "output_text", text: JSON.stringify({ hits }) }] }
      : { type: "function_call", name, arguments: JSON.stringify(functions.get(name ?? "")) };
    return Response.json({
      model,
      status: "completed",
      output: [result],
      usage: { input_tokens: 20, output_tokens: 10, num_server_side_tools_used: search ? 1 : 0 },
    });
  });
  const args = ["--produce", "--goal", "How do I read maps?", "--stop-after", "prerequisites"];
  expect(await runProduction([...args, "--live", "--out", "goal"], root, () => {})).toBe(0);
  expect(calls).toEqual([
    "classify_goal",
    "web_search",
    "course_brief",
    "draft_outline",
    "prerequisites",
  ]);
  const report = await inspectProduction(["--inspect", "goal", "--verify"], root);
  expect(report).toMatchObject({
    accounting: { calls: 5, unpriced: 0, usd: expect.closeTo(0.0055, 8) },
  });
  expect(
    await runProduction(["--produce", "--replay", "goal", "--out", "copy"], root, () => {}),
  ).toBe(0);
  expect(calls).toHaveLength(5);
});

it("produces screened, timed Grok narration with one key and replays offline", async () => {
  const { root, responses } = await courseReplies();
  selectGrok();
  const paths = await mockApi(responses);
  const create = [
    "--produce",
    "--course",
    course,
    "--live",
    "--out",
    "lesson",
    "--stop-after",
    "voice",
  ];
  const logs: string[] = [];
  const code = await runProduction(create, root, (line) => logs.push(line));
  expect(code, logs.join("\n")).toBe(0);
  const lesson = locateProduction(join(root, "lesson")).dir;
  expect(paths.filter((url) => url.endsWith("/tts"))).toHaveLength(3);
  expect(readJsonFile(join(lesson, "07-voice.json"))).toMatchObject({ provider: "grok" });
  const cells = readJsonFile(join(lesson, "cells.json"));
  expect(cells).toEqual(
    Array.from({ length: 3 }, () =>
      expect.objectContaining({
        madeBy: "xai/grok-4.7",
        checkedBy: "xai/grok-4.6",
        converged: true,
      }),
    ),
  );
  const verified = await inspectProduction(["--inspect", "lesson", "--verify"], root);
  expect(verified).toMatchObject({ accounting: { calls: paths.length, unpriced: 0 } });
  const costs = readFileSync(join(lesson, "stage-costs.json"), "utf8");
  expect(costs).not.toContain("grok-test-only");
  expect(costs).not.toMatch(/openai|anthropic|elevenlabs|cartesia/iu);
  const before = paths.length;
  vi.stubEnv("XAI_API_KEY", undefined);
  Object.assign(env, { MODEL_DRIVER: "recorded", XAI_API_KEY: undefined });
  const replay = ["--produce", "--replay", "lesson", "--out", "copy"];
  expect(await runProduction(replay, root, () => {})).toBe(0);
  expect(paths).toHaveLength(before);
  const copy = locateProduction(join(root, "copy")).dir;
  expect(readJsonFile(join(copy, "08-brief.json"))).toEqual(
    readJsonFile(join(lesson, "08-brief.json")),
  );
});

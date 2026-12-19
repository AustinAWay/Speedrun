import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { expect, it, onTestFinished, vi } from "vitest";
import { grokApi } from "../../framework/grok-api.ts";
import { checkerCompany, writerCompany } from "../../pipeline/atoms/deps.ts";
import { type CostEvent, costEventFor } from "../../pipeline/cost/cost-event.ts";
import { routeGatewayRequest } from "../../pipeline/model/routing.ts";
import { scriptRepairRunner } from "../../pipeline/model/script-pairing.ts";
import { provenanceFor } from "../../pipeline/model/stand-ins/checker.ts";
import type { ModelRequest, ToolRequest } from "../../pipeline/model/types.ts";
import { GROK_CHOICE, MODEL_CHOICE, modelChoiceFrom } from "../../pipeline/models.ts";
import { gatewaySearchRequest, gatewayWebSearch } from "../../pipeline/research/gateway-search.ts";
import { createToolLayer } from "../../pipeline/tools/layer.ts";
import { pickSpeech } from "../../pipeline/tools/pick.ts";
import { imageTool, PRICED_IMAGE, searchTool, speechTool } from "../../pipeline/tools/services.ts";
import { grokRunner } from "./grok.ts";
import { grokImageMaker } from "./grok-services.ts";

const select = modelChoiceFrom(GROK_CHOICE);
const draft: ModelRequest = {
  agent: "scriptWriter",
  model: select("scriptWriter"),
  system: "Write a lesson.",
  user: "Distance",
  label: "draft",
  maxTokens: 600,
  thinking: { effort: "high" },
};
const tool: ToolRequest = {
  ...draft,
  agent: "scriptAccuracyJudge",
  model: select("scriptAccuracyJudge"),
  tool: { name: "check", description: "Check claims", input_schema: { type: "object" } },
};
const usage = {
  input_tokens: 120,
  input_tokens_details: { cached_tokens: 20 },
  output_tokens: 8,
  output_tokens_details: { reasoning_tokens: 32 },
  total_tokens: 160,
};
const message = (text: string) => ({ type: "message", content: [{ type: "output_text", text }] });
const completion = {
  model: "grok-4.7",
  status: "completed",
  usage,
  output: [message("An example")],
};
const check = { type: "function_call", name: "check", arguments: '{"pass":true}' };
const judge = { ...completion, model: "grok-4.6", output: [check] };

it("uses separate xAI model identities without relaxing the gateway policy", async () => {
  expect(writerCompany(draft.model)).toBe("xai/grok-4.7");
  expect(checkerCompany({ driver: "grok", choice: GROK_CHOICE }, tool.agent, tool.model)).toBe(
    "xai/grok-4.6",
  );
  expect(() =>
    checkerCompany({ driver: "grok", choice: GROK_CHOICE }, tool.agent, draft.model),
  ).toThrow();
  expect(() => provenanceFor("grok", draft.model, draft.model)).toThrow();
  expect(() => provenanceFor("gateway", draft.model, tool.model)).toThrow();
  expect(() =>
    provenanceFor("grok", draft.model, MODEL_CHOICE.scriptAccuracyJudge.model),
  ).toThrow();
  expect(() => routeGatewayRequest(draft, { choice: GROK_CHOICE })).toThrow();
  expect(() => modelChoiceFrom({ ...GROK_CHOICE })).toThrow();
  expect(modelChoiceFrom(MODEL_CHOICE)("scriptWriter")).toMatch(/^anthropic\//);
  const run = grokRunner(async () => judge);
  await expect(run({ ...draft, model: tool.model })).rejects.toThrow(/Unexpected Grok model/);
  const repair = scriptRepairRunner(
    grokRunner(async () => ({ ...completion, model: "grok-4.6" })),
    select,
  );
  expect((await repair({ ...draft, model: tool.model })).model).toBe(tool.model);
});

it("sends stateless text and image input, accounts for cache and reasoning only once", async () => {
  const send = vi.fn(async () => ({
    ...completion,
    output: [{ type: "reasoning" }, ...completion.output],
  }));
  const signal = new AbortController().signal;
  const answer = await grokRunner(send)({
    ...draft,
    signal,
    images: [{ mediaType: "image/png", data: Uint8Array.of(1) }],
  });
  expect(send).toHaveBeenCalledWith(
    "/v1/responses",
    {
      model: "grok-4.7",
      store: false,
      instructions: draft.system,
      max_output_tokens: 600,
      reasoning: { effort: "high" },
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "Distance" },
            { type: "input_image", image_url: "data:image/png;base64,AQ==" },
          ],
        },
      ],
    },
    signal,
  );
  expect(answer.text).toBe("An example");
  expect(answer.usage).toEqual({
    inputTokens: 100,
    cacheReadTokens: 20,
    cacheWriteTokens: 0,
    outputTokens: 40,
  });
  expect(costEventFor(draft, answer, "grok", new Date()).usd).toBeCloseTo(0.00045, 9);
});

it("requires one correctly named structured answer and rejects a different model", async () => {
  const send = vi.fn(async () => judge);
  const answer = await grokRunner(send)(tool);
  expect(answer).toMatchObject({ text: check.arguments, stopReason: "tool_use" });
  expect(send).toHaveBeenCalledWith(
    "/v1/responses",
    expect.objectContaining({
      tools: [
        {
          type: "function",
          name: "check",
          description: "Check claims",
          parameters: { type: "object" },
        },
      ],
      tool_choice: { type: "function", name: "check" },
      parallel_tool_calls: false,
    }),
    undefined,
  );
  for (const output of [[check, check], [{ ...check, name: "wrong" }], []])
    await expect(grokRunner(async () => ({ ...judge, output }))(tool)).rejects.toThrow(
      /function call/,
    );
  await expect(grokRunner(async () => completion)(tool)).rejects.toThrow(/requested/);
  expect(
    (await grokRunner(async () => ({ ...judge, status: "incomplete", output: [] }))(tool))
      .stopReason,
  ).toBe("max_tokens");
  const refusal = { type: "message", content: [{ type: "refusal" }] };
  expect((await grokRunner(async () => ({ ...judge, output: [refusal] }))(tool)).stopReason).toBe(
    "refusal",
  );
});

it("checks for actual web search, filters unsafe links and bills once even for multiple searches", async () => {
  const hits = [
    { title: "Page", url: "https://example.org/article" },
    { title: "Private", url: "https://127.0.0.1/" },
  ];
  const searched = {
    ...completion,
    output: [message(JSON.stringify({ hits }))],
    usage: { ...usage, server_side_tool_usage_details: { web_search_calls: 2 } },
  };
  const send = vi.fn(async () => searched);
  const layer = createToolLayer({ driver: "grok", unknownPrice: "throw" });
  const events: CostEvent[] = [];
  const search = gatewayWebSearch(layer, grokRunner(send), select("searcher"));
  const ask = searchTool(layer, search, (e) => events.push(e), { agent: "searcher", stage: "1" });
  expect(await ask("Maps")).toEqual([{ ...hits[0], text: "" }]);
  expect(send).toHaveBeenCalledWith(
    "/v1/responses",
    expect.objectContaining({
      tools: [{ type: "web_search" }],
      tool_choice: "required",
      store: false,
    }),
    undefined,
  );
  expect(events).toHaveLength(1);
  expect(events[0]?.usd).toBeCloseTo(0.01045, 9);
  expect(events[0]?.vendor).toBe("xai");
  const req = gatewaySearchRequest("Maps", select("searcher"));
  await expect(grokRunner(async () => completion)(req)).rejects.toThrow(/without performing/);
  const billed = await grokRunner(async () => ({
    ...searched,
    usage: { ...searched.usage, cost_in_nano_usd: 17_000_000 },
  }))(req);
  expect(costEventFor(req, billed, "grok", new Date()).usd).toBe(0.017);
  expect(costEventFor(req, billed, "recorded", new Date()).usd).toBe(0);
});

it("fails before sending without a key, prevents redirects and keeps provider bodies out of errors", async () => {
  const send = vi.fn(
    async () =>
      new Response("private transcript", { status: 429, headers: { "retry-after": "3" } }),
  );
  vi.stubGlobal("fetch", send);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  expect(() => grokApi("  ")).toThrow(/XAI_API_KEY/);
  expect(send).not.toHaveBeenCalled();
  const pending = grokApi("test")("/v1/responses", {});
  await expect(pending).rejects.toMatchObject({ status: 429, retryAfterMs: 3000 });
  await expect(pending).rejects.not.toThrow(/private transcript/);
  expect(send).toHaveBeenCalledWith(
    "https://api.grok.com/v1/responses",
    expect.objectContaining({
      method: "POST",
      redirect: "error",
      headers: expect.objectContaining({ authorization: "Bearer test" }),
    }),
  );
});

it("keeps optional image and transcription requests on xAI with their own rates", async () => {
  const root = mkdtempSync(join(tmpdir(), "grok-tools-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true });
    vi.unstubAllGlobals();
  });
  const layer = createToolLayer({ driver: "grok", unknownPrice: "throw" });
  const events: CostEvent[] = [];
  const record = (event: CostEvent) => events.push(event);
  const caller = { agent: null, stage: "5" } as const;
  const file = join(root, "test.mp3");
  writeFileSync(file, "test audio");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-key");
    if (url === "https://api.grok.com/v1/stt") {
      const form = init.body;
      if (!(form instanceof FormData)) throw new Error("Expected multipart audio");
      expect([...form.keys()]).toEqual(["model", "language", "file"]);
      expect(form.get("model")).toBe("grok-voice-transcribe-2.0");
      expect(form.get("file")).toBeInstanceOf(Blob);
      expect(new Headers(init.headers).has("content-type")).toBe(false);
      return Response.json({ duration: 3, words: [{ text: "Train", start: 1, end: 1.4 }] });
    }
    expect(url).toBe("https://api.grok.com/v1/images/generations");
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: "grok-imagine-image",
      prompt: "A train",
      response_format: "b64_json",
    });
    const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: "blue" } })
      .png()
      .toBuffer();
    return Response.json({ data: [{ b64_json: png.toString("base64") }] });
  });
  const hear = speechTool(layer, pickSpeech("grok", "test-key"), record, caller);
  expect(await hear(file)).toEqual({
    durationSec: 3,
    words: [{ word: "Train", start: 1, end: 1.4 }],
  });
  const draw = imageTool(layer, grokImageMaker(grokApi("test-key")), record, caller);
  const result = await draw({ ...PRICED_IMAGE, prompt: "A train" });
  expect(await sharp(result.bytes).metadata()).toMatchObject({ ...PRICED_IMAGE, format: "png" });
  expect(events).toMatchObject([
    { vendor: "xai", service: "speech", usd: expect.closeTo((0.1 * 3) / 3600, 10) },
    { vendor: "xai", service: "images", usd: 0.02 },
  ]);
});

import { z } from "zod";
import { isGrokModel } from "../../../contracts/course/kinds.ts";
import type { GrokApi } from "../../framework/grok-api.ts";
import { otherScriptCompany } from "../../pipeline/model/script-pairing.ts";
import {
  isToolRequest,
  type ModelRequest,
  type ModelResponse,
  type ModelRunner,
} from "../../pipeline/model/types.ts";
import { GROK_CHOICE } from "../../pipeline/models.ts";

function toolsFor(request: ModelRequest) {
  if (request.webSearch) {
    if (request.agent !== "searcher" || isToolRequest(request))
      throw new Error("Grok web search requires a search request");
    return {
      tools: [{ type: "web_search" }],
      tool_choice: "required",
      max_turns: 3,
      text: { format: { type: "json_object" } },
    };
  }
  if (!isToolRequest(request)) return {};
  const { name, description, input_schema: parameters } = request.tool;
  return {
    tools: [{ type: "function", name, description, parameters }],
    tool_choice: { type: "function", name },
    parallel_tool_calls: false,
  };
}

function payload(request: ModelRequest) {
  const selected = otherScriptCompany(request, GROK_CHOICE)?.selected ?? GROK_CHOICE[request.agent];
  if (!isGrokModel(request.model) || request.model !== selected.model)
    throw new Error(`Unexpected Grok model for ${request.agent}`);
  const content = [
    { type: "input_text", text: request.user },
    ...(request.images ?? []).map(({ mediaType, data }) => ({
      type: "input_image",
      image_url: `data:${mediaType};base64,${Buffer.from(data).toString("base64")}`,
    })),
  ];
  return {
    model: request.model.slice("xai/".length),
    store: false,
    instructions: request.system,
    input: [{ role: "user", content }],
    max_output_tokens: request.maxTokens,
    ...(request.thinking && { reasoning: request.thinking }),
    ...toolsFor(request),
  };
}

const count = z.int().nonnegative();
const item = z.object({
  type: z.string(),
  name: z.string().optional(),
  arguments: z.string().optional(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })).nullish(),
});
const envelope = z.object({
  model: z.string(),
  status: z.enum(["completed", "incomplete"]),
  output: z.array(item),
  usage: z.object({
    input_tokens: count,
    input_tokens_details: z.object({ cached_tokens: count }).nullish(),
    output_tokens: count,
    output_tokens_details: z.object({ reasoning_tokens: count }).nullish(),
    total_tokens: count.optional(),
    cost_in_nano_usd: count.nullish(),
    cost_in_usd_ticks: count.nullish(),
    server_side_tool_usage_details: z.object({ web_search_calls: count.optional() }).nullish(),
    num_server_side_tools_used: count.optional(),
  }),
});
type Reply = z.infer<typeof envelope>;

function accounting({ usage, output }: Reply) {
  const cached = usage.input_tokens_details?.cached_tokens ?? 0;
  if (cached > usage.input_tokens) throw new Error("Invalid Grok cache usage");
  // Some responses include reasoning in output_tokens. The total counts it exactly once.
  const generated =
    usage.total_tokens === undefined
      ? usage.output_tokens + (usage.output_tokens_details?.reasoning_tokens ?? 0)
      : usage.total_tokens - usage.input_tokens;
  if (generated < usage.output_tokens) throw new Error("Invalid Grok token usage");
  const calls = output.filter((entry) => entry.type === "web_search_call").length;
  const webSearchCalls =
    usage.server_side_tool_usage_details?.web_search_calls ??
    usage.num_server_side_tools_used ??
    calls;
  const nanos = usage.cost_in_nano_usd;
  const ticks = usage.cost_in_usd_ticks;
  const cost = nanos != null ? nanos / 1e9 : ticks != null ? ticks / 1e10 : undefined;
  return {
    usage: {
      inputTokens: usage.input_tokens - cached,
      outputTokens: generated,
      cacheReadTokens: cached,
      cacheWriteTokens: 0,
    },
    webSearchCalls,
    ...(cost === undefined ? {} : { costUsd: cost }),
  };
}

function answer(request: ModelRequest, reply: Reply): Pick<ModelResponse, "text" | "stopReason"> {
  const messages = reply.output.flatMap((part) =>
    part.type === "message" ? (part.content ?? []) : [],
  );
  if (messages.some((part) => part.type === "refusal")) return { text: "", stopReason: "refusal" };
  if (reply.status === "incomplete") return { text: "", stopReason: "max_tokens" };
  const calls = reply.output.filter((part) => part.type === "function_call");
  if (isToolRequest(request)) {
    const [call] = calls;
    if (calls.length !== 1 || call?.name !== request.tool.name || !call.arguments)
      throw new Error(`Expected one Grok function call for ${request.tool.name}`);
    return { text: call.arguments, stopReason: "tool_use" };
  }
  if (calls.length) throw new Error("Unexpected Grok function call");
  const text = messages
    .filter((part) => part.type === "output_text")
    .map((part) => part.text)
    .join("");
  if (!text.trim()) throw new Error("Grok returned no assistant text");
  return { text, stopReason: "end_turn" };
}

export function grokRunner(send: GrokApi): ModelRunner {
  return async (request) => {
    const body = payload(request);
    const parsed = envelope.safeParse(await send("/v1/responses", body, request.signal));
    if (!parsed.success) throw new Error("Invalid Grok Responses API reply");
    const reply = parsed.data;
    if (reply.model !== body.model && !reply.model.startsWith(`${body.model}-`))
      throw new Error(`Grok did not return the requested ${body.model} model`);
    const bill = accounting(reply);
    const result = answer(request, reply);
    if (request.webSearch && result.stopReason === "end_turn" && !bill.webSearchCalls)
      throw new Error("Grok returned links without performing a web search");
    return { ...result, ...bill, model: request.model };
  };
}

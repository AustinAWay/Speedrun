import { providerUrl } from "../../legal/hosts.ts";
import { ProviderError, retryAfterMs } from "../pipeline/tools/provider-error.ts";

type GrokPath = "/v1/responses" | "/v1/tts" | "/v1/stt" | "/v1/images/generations";

export function requireGrokKey(key?: string) {
  if (!key?.trim()) throw new Error("Set XAI_API_KEY in .env to use Grok.");
  return key.trim();
}

export function grokApi(key?: string) {
  const apiKey = requireGrokKey(key);
  return async (path: GrokPath, body: unknown, cancel?: AbortSignal): Promise<unknown> => {
    const timeout = AbortSignal.timeout(240_000);
    const signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
    signal.throwIfAborted();
    const response = await fetch(providerUrl("xai", path), {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        authorization: `Bearer ${apiKey}`,
        ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
    if (!response.ok) {
      // Never echo upstream bodies into the course log. They can include prompts or credentials.
      await response.body?.cancel();
      const detail =
        response.status === 401 || response.status === 403
          ? "Check XAI_API_KEY, API credits and model access."
          : `Request to ${path} failed.`;
      throw new ProviderError("Grok", response.status, detail, {
        retryAfterMs: retryAfterMs(response.headers.get("retry-after"), Date.now()),
      });
    }
    return response.json();
  };
}

export type GrokApi = ReturnType<typeof grokApi>;

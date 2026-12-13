import { readResponsesOutput, usesRayinResponsesStream } from "./responses-output.js";
import { ModelProviderError, parseModelJson } from "./model-json.js";

export const LUNA_MODEL = "gpt-5.6-luna";

export function lunaConfig(env) {
  const apiKey = String(env.LUNA_API_KEY || env.OPENAI_API_KEY || "").trim();
  const origin = String(env.OPENAI_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!apiKey || !usesRayinResponsesStream(origin)) return null;
  const url = new URL(origin);
  if (url.origin !== origin || url.port) return null;
  return { endpoint: `${origin}/v1/responses`, apiKey };
}

export async function requestLunaJson(config, {
  request, instructions, content, schema, name, maxTokens, timeoutMs, reasoningEffort,
}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(config.endpoint, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json", Accept: "text/event-stream" },
      signal: AbortSignal.any([request.signal, timeout]),
      body: JSON.stringify({
        model: LUNA_MODEL,
        store: false,
        stream: true,
        max_output_tokens: maxTokens,
        ...(reasoningEffort && { reasoning: { effort: reasoningEffort } }),
        instructions,
        input: [{ role: "user", content }],
        text: { format: { type: "json_schema", name, strict: true, schema } },
      }),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      const reason = response.status === 429 ? "busy"
        : [408, 504, 524].includes(response.status) ? "timeout"
        : [401, 403, 404, 503].includes(response.status) ? "unavailable"
        : [400, 413, 415, 422].includes(response.status) ? "unsupported-input" : "upstream";
      throw new ModelProviderError(reason, response.status);
    }
    const output = await readResponsesOutput(response);
    if (output?.model && (typeof output.model !== "string"
      || (output.model !== LUNA_MODEL && !output.model.startsWith(`${LUNA_MODEL}-`)))) {
      throw new ModelProviderError("unavailable");
    }
    return parseModelJson(output?.output_text);
  } catch (error) {
    if (timeout.aborted) throw new ModelProviderError("timeout");
    if (error instanceof ModelProviderError || request.signal.aborted) throw error;
    throw new ModelProviderError("upstream");
  }
}

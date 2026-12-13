import { ModelProviderError, parseModelJson } from "./model-json.js";

const MODEL = "@cf/google/gemma-4-26b-a4b-it";

export async function requestWorkersAiJson(env, {
  request, instructions, context, messages, schema, name, maxTokens = 3000, timeoutMs = 25000,
}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([request.signal, timeout]);
  signal.throwIfAborted();
  if (typeof env.BYOD_AI?.run !== "function") throw new ModelProviderError("unavailable");
  let rejectAbort;
  const aborted = new Promise((_resolve, reject) => {
    rejectAbort = () => reject(signal.reason);
    signal.addEventListener("abort", rejectAbort, { once: true });
  });
  try {
    const result = await Promise.race([env.BYOD_AI.run(MODEL, {
      messages: messages || [
        { role: "system", content: instructions },
        { role: "user", content: JSON.stringify(context) },
      ],
      chat_template_kwargs: { enable_thinking: false },
      max_completion_tokens: maxTokens,
      store: false,
      response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
    }, { signal }), aborted]);
    const choice = result?.choices?.[0];
    if (choice?.message?.refusal || (choice?.finish_reason && choice.finish_reason !== "stop")) {
      throw new ModelProviderError("invalid-output");
    }
    return parseModelJson(choice?.message?.content ?? result?.response);
  } catch (error) {
    if (timeout.aborted) throw new ModelProviderError("timeout");
    if (error instanceof ModelProviderError || request.signal.aborted) throw error;
    const status = Number(error?.status ?? error?.statusCode);
    const code = Number(error?.code || /^\s*(\d+)\s*:/.exec(error?.message || "")?.[1]);
    if ([3007, 3008].includes(code) || [408, 504].includes(status)) throw new ModelProviderError("timeout");
    if ([3036, 3040].includes(code) || status === 429) throw new ModelProviderError("busy");
    if ([3023, 3041, 3042, 5007, 5016, 5018, 5028, 5035].includes(code) || [401, 403, 404, 410, 503].includes(status)) {
      throw new ModelProviderError("unavailable");
    }
    throw new ModelProviderError("upstream");
  } finally {
    signal.removeEventListener("abort", rejectAbort);
  }
}

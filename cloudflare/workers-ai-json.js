const MODEL = "@cf/google/gemma-4-26b-a4b-it";

export async function requestWorkersAiJson(env, {
  request, instructions, context, schema, name, maxTokens = 3000, timeoutMs = 25000,
}) {
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
  signal.throwIfAborted();
  if (typeof env.BYOD_AI?.run !== "function") throw new Error("Missing Workers AI binding");
  let rejectAbort;
  const aborted = new Promise((_resolve, reject) => {
    rejectAbort = () => reject(signal.reason);
    signal.addEventListener("abort", rejectAbort, { once: true });
  });
  try {
    const result = await Promise.race([env.BYOD_AI.run(MODEL, {
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: JSON.stringify(context) },
      ],
      chat_template_kwargs: { enable_thinking: false },
      max_completion_tokens: maxTokens,
      store: false,
      response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
    }, { signal }), aborted]);
    const choice = result?.choices?.[0];
    if (choice?.finish_reason && choice.finish_reason !== "stop") throw new Error("Incomplete Workers AI result");
    const content = choice?.message?.content;
    if (typeof content !== "string") throw new Error("Missing Workers AI output");
    return JSON.parse(content);
  } finally {
    signal.removeEventListener("abort", rejectAbort);
  }
}

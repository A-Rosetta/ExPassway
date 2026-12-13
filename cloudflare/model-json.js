export class ModelProviderError extends Error {
  constructor(reason, status) {
    super("Model request failed.");
    this.reason = reason;
    this.status = status;
  }
}

export function parseModelJson(output) {
  if (output && typeof output === "object" && !Array.isArray(output)) return output;
  if (typeof output === "string" && output.length <= 65_536) {
    const trimmed = output.trim();
    const fenced = /^```(?:json)?\s*([\s\S]+?)\s*```$/i.exec(trimmed);
    try {
      const result = JSON.parse(fenced ? fenced[1] : trimmed);
      if (result && typeof result === "object" && !Array.isArray(result)) return result;
    } catch {
      // The caller only receives a safe reason code.
    }
  }
  throw new ModelProviderError("invalid-output");
}

export function providerFailureStatus(error) {
  if (error instanceof ModelProviderError) {
    if (error.reason === "timeout") return 504;
    if (["busy", "unavailable"].includes(error.reason)) return 503;
  }
  return 502;
}
